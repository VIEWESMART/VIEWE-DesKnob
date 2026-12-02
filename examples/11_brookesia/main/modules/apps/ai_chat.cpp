/*
 * SPDX-FileCopyrightText: 2026 Espressif Systems (Shanghai) CO LTD
 *
 * SPDX-License-Identifier: CC0-1.0
 */
#include <mutex>
#include <string>
#include <vector>
#include "boost/json.hpp"
#include "brookesia/service_helper/agent/manager.hpp"
#include "brookesia/service_helper/agent/xiaozhi.hpp"
#include "brookesia/service_helper/media/audio.hpp"
#include "brookesia/service_manager/event/registry.hpp"
#include "brookesia/service_manager/service/base.hpp"
#include "brookesia/service_manager/service/manager.hpp"
#include "private/utils.hpp"
#include "modules/watch_services.hpp"
#include "apps.hpp"

using namespace esp_brookesia;
using AgentHelper = service::helper::AgentManager;
using XiaoZhiHelper = service::helper::XiaoZhi;
using AudioPlaybackHelper = service::helper::AudioPlayback;

namespace watch::apps {

namespace {

constexpr uint32_t AGENT_TIMEOUT_MS = 3000;
constexpr uint32_t CHAT_REFRESH_MS = 200;
constexpr size_t SUBTITLE_MAX_BYTES = 150;
constexpr int32_t ORB_SIZE = 148;
constexpr int32_t RING_SIZE = 170;
constexpr const char *XIAOZHI_AUDIO_DIR = "/littlefs/watch/xiaozhi";

enum class Phase {
    Offline,
    Connecting,
    Ready,
    Listening,
    Speaking,
    Sleeping,
};

std::string tail_utf8(const std::string &text, size_t max_bytes)
{
    if (text.size() <= max_bytes) {
        return text;
    }
    size_t start = text.size() - max_bytes;
    while (start < text.size() && (static_cast<unsigned char>(text[start]) & 0xC0U) == 0x80U) {
        ++start;
    }
    return "…" + text.substr(start);
}

const service::EventItem *find_item(const service::EventItemMap &items, const char *name)
{
    auto it = items.find(name);
    return it == items.end() ? nullptr : &it->second;
}

std::string item_string(const service::EventItemMap &items, const char *name)
{
    const auto *value = std::get_if<std::string>(find_item(items, name));
    return value == nullptr ? std::string() : *value;
}

bool item_bool(const service::EventItemMap &items, const char *name)
{
    const auto *value = std::get_if<bool>(find_item(items, name));
    return value != nullptr && *value;
}

service::ServiceBase::FunctionResultHandler log_failure(const char *what)
{
    return [what](service::FunctionResult && result) {
        if (!result.success) {
            BROOKESIA_LOGW("Agent %1% failed: %2%", what, result.error_message);
        }
    };
}

std::string file_url(const std::string &path)
{
    return "file:/" + path;
}

/** Same sequence as the Brookesia AI Chat app: activation.mp3 + per-digit clips. */
void play_activation_code(const std::string &code)
{
    if (code.empty() || !AudioPlaybackHelper::is_available()) {
        return;
    }
    boost::json::array urls;
    urls.emplace_back(file_url(std::string(XIAOZHI_AUDIO_DIR) + "/activation.mp3"));
    for (char ch : code) {
        if (ch >= '0' && ch <= '9') {
            urls.emplace_back(file_url(std::string(XIAOZHI_AUDIO_DIR) + "/" + ch + ".mp3"));
        }
    }
    service::helper::AudioPlayUrlConfig config;
    config.interrupt = true;
    AudioPlaybackHelper::call_function_async(
        AudioPlaybackHelper::FunctionId::PlayUrls, urls, BROOKESIA_DESCRIBE_TO_JSON(config).as_object(),
        log_failure("PlayUrls activation")
    );
}

/** XiaoZhi agent session shared across chat page visits; the agent is suspended while the page is closed. */
class AgentModel {
public:
    struct Snapshot {
        Phase phase = Phase::Offline;
        std::string status = "轻触圆球开始对话";
        std::string activation_code;
        std::string user_text;
        std::string agent_text;
        uint32_t generation = 0;
    };

    static AgentModel &get()
    {
        static AgentModel instance;
        return instance;
    }

    Snapshot snapshot() const
    {
        std::lock_guard lock(mutex_);
        return snap_;
    }

    /** Blocking: binds services, then resumes or starts the agent. Run on the worker thread. */
    void open()
    {
        if (!ensure_bound()) {
            update([](Snapshot & s) {
                s.phase = Phase::Offline;
                s.status = "AI 服务不可用";
            });
            return;
        }
        bool started = false;
        bool suspended = false;
        {
            std::lock_guard lock(mutex_);
            started = started_;
            suspended = suspended_by_app_;
        }
        if (started) {
            if (suspended) {
                AgentHelper::call_function_async(AgentHelper::FunctionId::Resume, log_failure("Resume"));
                std::lock_guard lock(mutex_);
                suspended_by_app_ = false;
            }
            return;
        }
        start_agent();
    }

    void close()
    {
        Phase phase = Phase::Offline;
        bool should_suspend = false;
        {
            std::lock_guard lock(mutex_);
            if (closing_ || suspended_by_app_ || !started_) {
                return;
            }
            phase = snap_.phase;
            suspended_by_app_ = true;
            last_spoken_code_.clear();
            // Server "goodbye" / Sleep already tore the AFE down. Suspend again races with
            // music playback and has been observed to freeze/reboot the board.
            if (audio_released_ || phase == Phase::Sleeping || phase == Phase::Offline) {
                audio_released_ = true;
                return;
            }
            closing_ = true;
            should_suspend = true;
        }
        if (!should_suspend) {
            return;
        }
        if (AudioPlaybackHelper::is_available()) {
            AudioPlaybackHelper::call_function_async(AudioPlaybackHelper::FunctionId::Stop, log_failure("Stop"));
        }
        AgentHelper::call_function_async(AgentHelper::FunctionId::InterruptSpeaking, log_failure("Interrupt"));
        AgentHelper::call_function_async(
            AgentHelper::FunctionId::Suspend,
        [this](service::FunctionResult && result) {
            if (!result.success) {
                BROOKESIA_LOGW("Agent Suspend failed: %1%", result.error_message);
            }
            std::lock_guard lock(mutex_);
            closing_ = false;
            audio_released_ = true;
        }
        );
    }

    /** Blocking (may start the agent). Run on the worker thread. */
    void tap()
    {
        const auto snap = snapshot();
        switch (snap.phase) {
        case Phase::Speaking:
            AgentHelper::call_function_async(AgentHelper::FunctionId::InterruptSpeaking, log_failure("Interrupt"));
            break;
        case Phase::Sleeping:
            AgentHelper::call_function_async(
                AgentHelper::FunctionId::TriggerGeneralAction,
                std::string(BROOKESIA_DESCRIBE_TO_STR(AgentHelper::GeneralAction::WakeUp)), log_failure("WakeUp")
            );
            break;
        case Phase::Ready:
            AgentHelper::call_function_async(
                AgentHelper::FunctionId::ManualStartListening, log_failure("ManualStartListening")
            );
            break;
        case Phase::Offline:
            open();
            break;
        default:
            break;
        }
    }

private:
    template <typename Fn>
    void update(Fn &&fn)
    {
        std::lock_guard lock(mutex_);
        fn(snap_);
        ++snap_.generation;
    }

    bool ensure_bound()
    {
        auto &manager = service::ServiceManager::get_instance();
        if (!agent_binding_.is_valid()) {
            if (!AgentHelper::is_available()) {
                return false;
            }
            agent_binding_ = manager.bind(AgentHelper::get_name().data());
            if (!agent_binding_.is_valid()) {
                return false;
            }
            subscribe_agent_events();
        }
        if (!xiaozhi_subscribed_ && XiaoZhiHelper::is_available()) {
            const service::EventRegistry::SignalSlot slot =
            [this](const std::string &, const service::EventItemMap &items) {
                const auto code = item_string(items, "Code");
                bool speak = false;
                {
                    std::lock_guard lock(mutex_);
                    snap_.activation_code = code;
                    snap_.status = code.empty() ? "等待激活码…" : ("激活码 " + code);
                    ++snap_.generation;
                    if (!code.empty() && code != last_spoken_code_) {
                        last_spoken_code_ = code;
                        speak = true;
                    }
                }
                if (speak) {
                    play_activation_code(code);
                }
            };
            connections_.push_back(XiaoZhiHelper::subscribe_event(XiaoZhiHelper::EventId::ActivationCodeReceived, slot));
            xiaozhi_subscribed_ = true;
        }
        return true;
    }

    void subscribe_agent_events()
    {
        auto subscribe = [this](AgentHelper::EventId id, service::EventRegistry::SignalSlot slot) {
            connections_.push_back(AgentHelper::subscribe_event(id, std::move(slot)));
        };

        subscribe(AgentHelper::EventId::GeneralActionTriggered,
        [this](const std::string &, const service::EventItemMap & items) {
            const auto action = item_string(items, "Action");
            update([&action](Snapshot & s) {
                if (action == "Activate" || action == "TimeSync") {
                    s.phase = Phase::Connecting;
                    s.status = "正在连接…";
                } else if (action == "Start") {
                    s.phase = Phase::Connecting;
                    s.status = "正在启动…";
                } else if (action == "WakeUp") {
                    s.status = "正在唤醒…";
                }
            });
        });

        subscribe(AgentHelper::EventId::GeneralEventHappened,
        [this](const std::string &, const service::EventItemMap & items) {
            const auto event = item_string(items, "Event");
            {
                std::lock_guard lock(mutex_);
                if (event == "Started" || event == "Awake") {
                    started_ = true;
                    starting_ = false;
                    audio_released_ = false;
                    closing_ = false;
                } else if (event == "Slept") {
                    // Channel already closed by the server / agent sleep path.
                    audio_released_ = true;
                    closing_ = false;
                } else if (event == "Stopped") {
                    started_ = false;
                    starting_ = false;
                    suspended_by_app_ = false;
                    audio_released_ = true;
                    closing_ = false;
                }
            }
            update([&event](Snapshot & s) {
                if (event == "Activated") {
                    s.activation_code.clear();
                    s.status = "已激活";
                } else if (event == "Started" || event == "Awake") {
                    s.activation_code.clear();
                    s.phase = Phase::Ready;
                    s.status = "说出唤醒词，或轻触圆球";
                } else if (event == "Slept") {
                    s.phase = Phase::Sleeping;
                    s.status = "已休眠，轻触唤醒";
                } else if (event == "Stopped") {
                    s.phase = Phase::Offline;
                    s.status = "已断开，轻触重新连接";
                }
            });
        });

        subscribe(AgentHelper::EventId::SpeakingStatusChanged,
        [this](const std::string &, const service::EventItemMap & items) {
            const bool speaking = item_bool(items, "IsSpeaking");
            update([speaking](Snapshot & s) {
                if (speaking) {
                    s.phase = Phase::Speaking;
                    s.status = "轻触打断";
                } else if (s.phase == Phase::Speaking) {
                    s.phase = Phase::Ready;
                    s.status = "说出唤醒词，或轻触圆球";
                }
            });
        });

        subscribe(AgentHelper::EventId::ListeningStatusChanged,
        [this](const std::string &, const service::EventItemMap & items) {
            const bool listening = item_bool(items, "IsListening");
            update([listening](Snapshot & s) {
                if (listening && s.phase != Phase::Speaking) {
                    s.phase = Phase::Listening;
                    s.status = "正在聆听…";
                } else if (!listening && s.phase == Phase::Listening) {
                    s.phase = Phase::Ready;
                    s.status = "思考中…";
                }
            });
        });

        subscribe(AgentHelper::EventId::UserSpeakingTextGot,
        [this](const std::string &, const service::EventItemMap & items) {
            const auto text = item_string(items, "Text");
            update([&text](Snapshot & s) {
                s.user_text = text;
                s.agent_text.clear();
            });
        });

        subscribe(AgentHelper::EventId::AgentSpeakingTextGot,
        [this](const std::string &, const service::EventItemMap & items) {
            const auto text = item_string(items, "Text");
            update([&text](Snapshot & s) {
                s.agent_text = text;
            });
        });

        subscribe(AgentHelper::EventId::SuspendStatusChanged,
        [this](const std::string &, const service::EventItemMap & items) {
            if (!item_bool(items, "IsSuspended")) {
                update([](Snapshot & s) {
                    if (s.phase == Phase::Offline || s.phase == Phase::Connecting) {
                        return;
                    }
                    s.phase = Phase::Ready;
                    s.status = "说出唤醒词，或轻触圆球";
                });
            }
        });
    }

    void start_agent()
    {
        {
            std::lock_guard lock(mutex_);
            if (starting_ || started_) {
                return;
            }
            starting_ = true;
        }
        if (WatchServices::get_instance().wifi_snapshot().state != "Connected") {
            {
                std::lock_guard lock(mutex_);
                starting_ = false;
            }
            update([](Snapshot & s) {
                s.phase = Phase::Offline;
                s.status = "请先连接 Wi-Fi";
            });
            return;
        }
        update([](Snapshot & s) {
            s.phase = Phase::Connecting;
            s.status = "正在连接…";
        });

        std::string target;
        auto names = AgentHelper::call_function_sync<boost::json::array>(
                         AgentHelper::FunctionId::GetAgentNames, service::helper::Timeout(AGENT_TIMEOUT_MS)
                     );
        if (names) {
            for (const auto &value : *names) {
                if (!value.is_string()) {
                    continue;
                }
                std::string name(value.as_string().c_str());
                if (target.empty() || contains(name, "iao") || contains(name, "IAO")) {
                    target = name;
                }
            }
        }
        if (target.empty()) {
            fail("没有可用的 AI 智能体");
            return;
        }
        auto set_target = AgentHelper::call_function_sync(
                              AgentHelper::FunctionId::SetTargetAgent, target, service::helper::Timeout(AGENT_TIMEOUT_MS)
                          );
        if (!set_target) {
            BROOKESIA_LOGW("SetTargetAgent %1% failed: %2%", target, set_target.error());
            fail("设置智能体失败");
            return;
        }
        auto trigger = [this](AgentHelper::GeneralAction action) {
            AgentHelper::call_function_async(
                AgentHelper::FunctionId::TriggerGeneralAction, std::string(BROOKESIA_DESCRIBE_TO_STR(action)),
            [this](service::FunctionResult && result) {
                if (!result.success) {
                    BROOKESIA_LOGW("Agent action failed: %1%", result.error_message);
                    fail("连接失败，轻触重试");
                }
            }
            );
        };
        trigger(AgentHelper::GeneralAction::Activate);
        trigger(AgentHelper::GeneralAction::Start);
    }

    void fail(const char *message)
    {
        {
            std::lock_guard lock(mutex_);
            starting_ = false;
        }
        update([message](Snapshot & s) {
            s.phase = Phase::Offline;
            s.status = message;
        });
    }

    mutable std::mutex mutex_;
    Snapshot snap_;
    bool started_ = false;
    bool starting_ = false;
    bool suspended_by_app_ = false;
    bool closing_ = false;
    bool audio_released_ = false;
    bool xiaozhi_subscribed_ = false;
    std::string last_spoken_code_;
    service::ServiceBinding agent_binding_;
    std::vector<service::EventRegistry::SignalConnection> connections_;
};

uint32_t phase_color(Phase phase)
{
    switch (phase) {
    case Phase::Connecting:
        return COLOR_WARN;
    case Phase::Ready:
        return 0x0891B2;
    case Phase::Listening:
        return COLOR_ACCENT;
    case Phase::Speaking:
        return COLOR_VOLUME;
    case Phase::Sleeping:
        return 0x334155;
    default:
        return COLOR_PRESSED;
    }
}

const char *phase_symbol(Phase phase)
{
    switch (phase) {
    case Phase::Connecting:
        return LV_SYMBOL_REFRESH;
    case Phase::Listening:
        return LV_SYMBOL_AUDIO;
    case Phase::Speaking:
        return LV_SYMBOL_VOLUME_MAX;
    case Phase::Sleeping:
        return LV_SYMBOL_EYE_CLOSE;
    case Phase::Ready:
        return LV_SYMBOL_AUDIO;
    default:
        return LV_SYMBOL_POWER;
    }
}

class ChatPage: public PageController {
public:
    ChatPage(WatchHost &host, lv_obj_t *page)
        : host_(host)
    {
        const auto &fonts = host.fonts();

        auto *title = create_label(page, fonts.small, COLOR_MUTED, "AI 助手");
        lv_obj_align(title, LV_ALIGN_TOP_MID, 0, 30);

        // Static ring only — resizing the ring every frame snows the QSPI panel under AFE load.
        ring_ = create_circle(page, RING_SIZE, COLOR_BG);
        lv_obj_set_style_bg_opa(ring_, LV_OPA_TRANSP, 0);
        lv_obj_set_style_border_width(ring_, 3, 0);
        lv_obj_set_style_border_opa(ring_, LV_OPA_60, 0);
        lv_obj_align(ring_, LV_ALIGN_CENTER, 0, -34);

        orb_ = create_round_button(page, ORB_SIZE, COLOR_PRESSED, fonts.symbol_large, LV_SYMBOL_POWER);
        lv_obj_align(orb_, LV_ALIGN_CENTER, 0, -34);
        orb_icon_ = lv_obj_get_child(orb_, 0);
        on_click(orb_, [&host]() {
            host.run_in_background([]() {
                AgentModel::get().tap();
            });
        });

        code_ = create_label(page, fonts.large, COLOR_TEXT, "");
        lv_obj_align(code_, LV_ALIGN_CENTER, 0, -34);
        lv_obj_add_flag(code_, LV_OBJ_FLAG_HIDDEN);

        status_ = create_label(page, fonts.body, COLOR_TEXT, "");
        lv_obj_set_width(status_, 240);
        lv_obj_set_style_text_align(status_, LV_TEXT_ALIGN_CENTER, 0);
        lv_label_set_long_mode(status_, LV_LABEL_LONG_MODE_DOTS);
        lv_obj_align(status_, LV_ALIGN_CENTER, 0, 60);

        subtitle_ = create_label(page, fonts.small, COLOR_MUTED, "");
        lv_obj_set_size(subtitle_, 224, 64);
        lv_obj_set_style_text_align(subtitle_, LV_TEXT_ALIGN_CENTER, 0);
        lv_label_set_long_mode(subtitle_, LV_LABEL_LONG_MODE_DOTS);
        lv_obj_align(subtitle_, LV_ALIGN_TOP_MID, 0, 270);

        host.add_back_button(page);
        refresh(AgentModel::get().snapshot());
        host.run_in_background([]() {
            AgentModel::get().open();
        });
    }

    ~ChatPage() override
    {
        // go_home() already posts release_ai_audio(); this covers the single-page back path.
        host_.run_in_background([]() {
            AgentModel::get().close();
        });
    }

    void on_knob(int32_t steps) override
    {
        host_.adjust_volume(steps);
    }

    void on_tick(uint32_t now_ms) override
    {
        if (now_ms - last_refresh_ms_ < CHAT_REFRESH_MS) {
            return;
        }
        last_refresh_ms_ = now_ms;
        const auto snap = AgentModel::get().snapshot();
        if (snap.generation != shown_generation_) {
            refresh(snap);
        } else if (snap.phase == Phase::Listening || snap.phase == Phase::Speaking ||
                   snap.phase == Phase::Connecting) {
            // Soft opacity blink instead of geometry animation.
            pulse_on_ = !pulse_on_;
            lv_obj_set_style_border_opa(ring_, pulse_on_ ? LV_OPA_COVER : LV_OPA_40, 0);
        }
    }

private:
    void refresh(const AgentModel::Snapshot &snap)
    {
        shown_generation_ = snap.generation;
        const bool show_code = !snap.activation_code.empty();
        const uint32_t color = phase_color(snap.phase);

        lv_obj_set_style_bg_color(orb_, lv_color_hex(show_code ? COLOR_SURFACE : color), 0);
        lv_label_set_text(orb_icon_, show_code ? "" : phase_symbol(snap.phase));
        lv_obj_set_style_border_color(ring_, lv_color_hex(color), 0);
        if (show_code) {
            lv_label_set_text(code_, snap.activation_code.c_str());
            lv_obj_remove_flag(code_, LV_OBJ_FLAG_HIDDEN);
        } else {
            lv_obj_add_flag(code_, LV_OBJ_FLAG_HIDDEN);
        }
        lv_label_set_text(status_, snap.status.c_str());

        std::string subtitle;
        if (show_code) {
            subtitle = "上滑返回 · 在 xiaozhi.me 绑定";
        } else if (!snap.agent_text.empty()) {
            subtitle = tail_utf8(snap.agent_text, SUBTITLE_MAX_BYTES);
        } else if (!snap.user_text.empty()) {
            subtitle = "你：" + tail_utf8(snap.user_text, SUBTITLE_MAX_BYTES);
        } else {
            subtitle = "上滑返回表盘";
        }
        lv_label_set_text(subtitle_, subtitle.c_str());
        lv_obj_set_style_text_color(subtitle_, lv_color_hex(snap.agent_text.empty() ? COLOR_MUTED : COLOR_TEXT), 0);
    }

    WatchHost &host_;
    lv_obj_t *ring_ = nullptr;
    lv_obj_t *orb_ = nullptr;
    lv_obj_t *orb_icon_ = nullptr;
    lv_obj_t *code_ = nullptr;
    lv_obj_t *status_ = nullptr;
    lv_obj_t *subtitle_ = nullptr;
    uint32_t shown_generation_ = UINT32_MAX;
    uint32_t last_refresh_ms_ = 0;
    bool pulse_on_ = false;
};

} // namespace

void open_ai_chat(WatchHost &host)
{
    auto *page = host.create_page();
    host.push(page, std::make_unique<ChatPage>(host, page));
}

void release_ai_audio()
{
    AgentModel::get().close();
}

} // namespace watch::apps
