/*
 * SPDX-FileCopyrightText: 2026 Espressif Systems (Shanghai) CO LTD
 *
 * SPDX-License-Identifier: CC0-1.0
 */
#include <algorithm>
#include <atomic>
#include <cstdio>
#include <dirent.h>
#include <mutex>
#include <sys/stat.h>
#include "boost/json.hpp"
#include "brookesia/lib_utils/describe_helpers.hpp"
#include "brookesia/service_helper/media/audio.hpp"
#include "brookesia/service_manager/event/registry.hpp"
#include "brookesia/service_manager/service/base.hpp"
#include "brookesia/service_manager/service/manager.hpp"
#include "private/utils.hpp"
#include "apps.hpp"

using namespace esp_brookesia;
using AudioPlaybackHelper = service::helper::AudioPlayback;

namespace watch::apps {

namespace {

constexpr const char *MUSIC_ROOT = "/sdcard";
constexpr int MUSIC_SCAN_DEPTH = 3;
constexpr size_t MUSIC_MAX_TRACKS = 300;
constexpr uint32_t MUSIC_REFRESH_MS = 200;

const std::vector<std::string> MUSIC_EXTENSIONS = {"mp3", "wav"};

std::string to_url(const std::string &path)
{
    return "file:/" + path;
}

/** Playlist + playback state shared by the player pages; survives page close so music keeps playing. */
class MusicModel {
public:
    struct Snapshot {
        std::string state = "Idle";
        int32_t index = -1;
        size_t count = 0;
        std::string title;
        bool scanned = false;
        bool scanning = false;
        uint32_t generation = 0;
    };

    static MusicModel &get()
    {
        static MusicModel instance;
        return instance;
    }

    void ensure_bound()
    {
        std::lock_guard lock(mutex_);
        if (binding_.is_valid() || !AudioPlaybackHelper::is_available()) {
            return;
        }
        binding_ = service::ServiceManager::get_instance().bind(AudioPlaybackHelper::get_name().data());
        const service::EventRegistry::SignalSlot slot =
        [this](const std::string &, const service::EventItemMap &items) {
            auto it = items.find("State");
            if (it == items.end()) {
                return;
            }
            const auto *state = std::get_if<std::string>(&it->second);
            if (state != nullptr) {
                on_play_state(*state);
            }
        };
        connection_ = AudioPlaybackHelper::subscribe_event(AudioPlaybackHelper::EventId::PlayStateChanged, slot);
    }

    void scan()
    {
        {
            std::lock_guard lock(mutex_);
            if (scanning_) {
                return;
            }
            scanning_ = true;
            ++generation_;
        }
        auto files = scan_files(MUSIC_ROOT, MUSIC_EXTENSIONS, MUSIC_SCAN_DEPTH, MUSIC_MAX_TRACKS);
        std::sort(files.begin(), files.end(), [](const std::string & a, const std::string & b) {
            return file_name_of(a) < file_name_of(b);
        });
        std::lock_guard lock(mutex_);
        const std::string current = (index_ >= 0 && index_ < static_cast<int32_t>(tracks_.size())) ?
                                    tracks_[index_] : std::string();
        tracks_ = std::move(files);
        index_ = -1;
        if (!current.empty()) {
            auto it = std::find(tracks_.begin(), tracks_.end(), current);
            if (it == tracks_.end()) {
                tracks_.push_back(current);
                index_ = static_cast<int32_t>(tracks_.size()) - 1;
            } else {
                index_ = static_cast<int32_t>(it - tracks_.begin());
            }
        }
        scanning_ = false;
        scanned_ = true;
        ++generation_;
    }

    Snapshot snapshot() const
    {
        std::lock_guard lock(mutex_);
        Snapshot snap;
        snap.state = state_;
        snap.index = index_;
        snap.count = tracks_.size();
        snap.scanned = scanned_;
        snap.scanning = scanning_;
        snap.generation = generation_;
        if (index_ >= 0 && index_ < static_cast<int32_t>(tracks_.size())) {
            snap.title = file_name_of(tracks_[index_]);
        }
        return snap;
    }

    std::vector<std::string> tracks() const
    {
        std::lock_guard lock(mutex_);
        return tracks_;
    }

    void play(int32_t index)
    {
        std::string path;
        {
            std::lock_guard lock(mutex_);
            if (tracks_.empty()) {
                return;
            }
            const auto count = static_cast<int32_t>(tracks_.size());
            index_ = ((index % count) + count) % count;
            path = tracks_[index_];
            switching_ = true;
            ++generation_;
        }
        // XiaoZhi may still be tearing the shared Audio pipeline down after Sleep/Suspend.
        release_ai_audio();
        service::helper::AudioPlayUrlConfig config;
        config.interrupt = true;
        AudioPlaybackHelper::call_function_async(
            AudioPlaybackHelper::FunctionId::Play, to_url(path), BROOKESIA_DESCRIBE_TO_JSON(config).as_object(),
        [this, path](service::FunctionResult && result) {
            if (!result.success) {
                BROOKESIA_LOGW("Play %1% failed: %2%", path, result.error_message);
                std::lock_guard lock(mutex_);
                switching_ = false;
                state_ = "Idle";
                ++generation_;
            }
        }
        );
    }

    void play_path(const std::string &path)
    {
        int32_t index = -1;
        {
            std::lock_guard lock(mutex_);
            auto it = std::find(tracks_.begin(), tracks_.end(), path);
            if (it == tracks_.end()) {
                tracks_.push_back(path);
                index = static_cast<int32_t>(tracks_.size()) - 1;
            } else {
                index = static_cast<int32_t>(it - tracks_.begin());
            }
        }
        play(index);
    }

    void toggle()
    {
        const auto snap = snapshot();
        if (snap.state == "Playing") {
            AudioPlaybackHelper::call_function_async(AudioPlaybackHelper::FunctionId::Pause, log_failure("Pause"));
        } else if (snap.state == "Paused") {
            AudioPlaybackHelper::call_function_async(AudioPlaybackHelper::FunctionId::Resume, log_failure("Resume"));
        } else {
            play(std::max<int32_t>(snap.index, 0));
        }
    }

    void step(int32_t delta)
    {
        const auto snap = snapshot();
        if (snap.count == 0) {
            return;
        }
        play(snap.index < 0 ? 0 : snap.index + delta);
    }

private:
    static service::ServiceBase::FunctionResultHandler log_failure(const char *what)
    {
        return [what](service::FunctionResult && result) {
            if (!result.success) {
                BROOKESIA_LOGW("%1% failed: %2%", what, result.error_message);
            }
        };
    }

    void on_play_state(const std::string &state)
    {
        bool advance = false;
        {
            std::lock_guard lock(mutex_);
            if (state == "Playing") {
                switching_ = false;
            } else if (state == "Idle" && state_ == "Playing" && !switching_ && !tracks_.empty()) {
                advance = true;
            }
            state_ = state;
            ++generation_;
        }
        if (advance) {
            step(1);
        }
    }

    mutable std::mutex mutex_;
    std::vector<std::string> tracks_;
    int32_t index_ = -1;
    std::string state_ = "Idle";
    bool switching_ = false;
    bool scanned_ = false;
    bool scanning_ = false;
    uint32_t generation_ = 0;
    service::ServiceBinding binding_;
    service::EventRegistry::SignalConnection connection_;
};

class TrackListPage: public ListController {
public:
    using ListController::ListController;
};

void open_track_list(WatchHost &host)
{
    auto &model = MusicModel::get();
    auto *page = host.create_page();
    auto list = std::make_unique<CurvedList>(page, host.fonts(), "播放列表");
    list->add_row(LV_SYMBOL_LEFT, "", COLOR_SURFACE, "返回", "", [&host]() {
        host.pop();
    });
    const auto tracks = model.tracks();
    const auto current = model.snapshot().index;
    for (size_t i = 0; i < tracks.size(); ++i) {
        const bool playing = static_cast<int32_t>(i) == current;
        list->add_row(playing ? LV_SYMBOL_PLAY : LV_SYMBOL_AUDIO, "", playing ? 0xEC4899 : COLOR_SURFACE,
        file_name_of(tracks[i]), "", [&host, i]() {
            MusicModel::get().play(static_cast<int32_t>(i));
            host.pop();
        });
    }
    list->focus(current >= 0 ? static_cast<size_t>(current) + 1 : 0, false);
    host.push(page, std::make_unique<TrackListPage>(std::move(list)));
}

class PlayerPage: public PageController {
public:
    PlayerPage(WatchHost &host, lv_obj_t *page)
        : host_(host)
    {
        const auto &fonts = host.fonts();

        // Static accent ring — continuous rotation dirties the whole screen on SPI.
        spinner_ = lv_arc_create(page);
        lv_obj_set_size(spinner_, 332, 332);
        lv_obj_center(spinner_);
        lv_arc_set_bg_angles(spinner_, 0, 360);
        lv_arc_set_angles(spinner_, 0, 70);
        style_ring_arc(spinner_, 6, COLOR_TRACK, 0xEC4899, false);

        auto *title = create_label(page, fonts.small, COLOR_MUTED, "音乐");
        lv_obj_align(title, LV_ALIGN_TOP_MID, 0, 34);
        host.add_back_button(page);

        auto *note = create_label(page, fonts.symbol_large, 0xEC4899, LV_SYMBOL_AUDIO);
        lv_obj_align(note, LV_ALIGN_CENTER, 0, -88);

        name_ = create_label(page, fonts.body, COLOR_TEXT, "");
        lv_obj_set_width(name_, 236);
        lv_obj_set_style_text_align(name_, LV_TEXT_ALIGN_CENTER, 0);
        lv_label_set_long_mode(name_, LV_LABEL_LONG_MODE_SCROLL_CIRCULAR);
        lv_obj_align(name_, LV_ALIGN_CENTER, 0, -40);

        info_ = create_label(page, fonts.small, COLOR_MUTED, "");
        lv_obj_set_width(info_, 240);
        lv_obj_set_style_text_align(info_, LV_TEXT_ALIGN_CENTER, 0);
        lv_obj_align(info_, LV_ALIGN_CENTER, 0, -8);

        auto *prev = create_round_button(page, 56, COLOR_SURFACE, fonts.symbol, LV_SYMBOL_PREV);
        lv_obj_align(prev, LV_ALIGN_CENTER, -82, 52);
        on_click(prev, []() {
            MusicModel::get().step(-1);
        });

        play_ = create_round_button(page, 76, 0xEC4899, fonts.symbol_large, LV_SYMBOL_PLAY);
        lv_obj_align(play_, LV_ALIGN_CENTER, 0, 52);
        play_icon_ = lv_obj_get_child(play_, 0);
        on_click(play_, []() {
            MusicModel::get().toggle();
        });

        auto *next = create_round_button(page, 56, COLOR_SURFACE, fonts.symbol, LV_SYMBOL_NEXT);
        lv_obj_align(next, LV_ALIGN_CENTER, 82, 52);
        on_click(next, []() {
            MusicModel::get().step(1);
        });

        auto *list = create_round_button(page, 48, COLOR_SURFACE, fonts.symbol, LV_SYMBOL_LIST);
        lv_obj_align(list, LV_ALIGN_CENTER, 0, 128);
        on_click(list, guarded([this]() {
            if (MusicModel::get().snapshot().count == 0) {
                host_.toast("没有可播放的音乐");
                return;
            }
            open_track_list(host_);
        }));

        auto &model = MusicModel::get();
        model.ensure_bound();
        if (!model.snapshot().scanned) {
            host.run_in_background([]() {
                MusicModel::get().scan();
            });
        }
        refresh(model.snapshot());
    }

    void play_on_open(const std::string &path)
    {
        MusicModel::get().play_path(path);
    }

    void on_knob(int32_t steps) override
    {
        host_.adjust_volume(steps);
    }

    void on_tick(uint32_t now_ms) override
    {
        if (now_ms - last_refresh_ms_ < MUSIC_REFRESH_MS) {
            return;
        }
        last_refresh_ms_ = now_ms;
        const auto snap = MusicModel::get().snapshot();
        if (snap.generation != shown_generation_) {
            refresh(snap);
        }
    }

private:
    void refresh(const MusicModel::Snapshot &snap)
    {
        shown_generation_ = snap.generation;
        if (snap.scanning) {
            lv_label_set_text(name_, "正在扫描 SD 卡…");
            lv_label_set_text(info_, "");
        } else if (snap.count == 0) {
            lv_label_set_text(name_, "未找到音乐");
            lv_label_set_text(info_, "请把 MP3 放到 SD 卡");
        } else {
            lv_label_set_text(name_, snap.title.empty() ? "点击播放" : snap.title.c_str());
            char buffer[48];
            const char *state = snap.state == "Playing" ? "播放中" : (snap.state == "Paused" ? "已暂停" : "已停止");
            snprintf(buffer, sizeof(buffer), "%s  %d / %u", state, static_cast<int>(snap.index + 1),
                     static_cast<unsigned>(snap.count));
            lv_label_set_text(info_, buffer);
        }
        lv_label_set_text(play_icon_, snap.state == "Playing" ? LV_SYMBOL_PAUSE : LV_SYMBOL_PLAY);
        lv_obj_set_style_arc_color(spinner_, lv_color_hex(snap.state == "Playing" ? 0xEC4899 : COLOR_TRACK),
                                   LV_PART_INDICATOR);
    }

    WatchHost &host_;
    lv_obj_t *spinner_ = nullptr;
    lv_obj_t *name_ = nullptr;
    lv_obj_t *info_ = nullptr;
    lv_obj_t *play_ = nullptr;
    lv_obj_t *play_icon_ = nullptr;
    uint32_t shown_generation_ = UINT32_MAX;
    uint32_t last_refresh_ms_ = 0;
};

} // namespace

std::vector<std::string> scan_files(
    const std::string &root, const std::vector<std::string> &extensions, int max_depth, size_t max_count
)
{
    std::vector<std::string> result;
    std::vector<std::pair<std::string, int>> pending = {{root, 0}};
    while (!pending.empty() && result.size() < max_count) {
        auto [dir_path, depth] = pending.back();
        pending.pop_back();
        DIR *dir = opendir(dir_path.c_str());
        if (dir == nullptr) {
            continue;
        }
        while (auto *entry = readdir(dir)) {
            const std::string name = entry->d_name;
            if (name.empty() || name[0] == '.' || name == "System Volume Information") {
                continue;
            }
            const std::string path = dir_path + "/" + name;
            bool is_dir = entry->d_type == DT_DIR;
            if (entry->d_type == DT_UNKNOWN) {
                struct stat st = {};
                is_dir = (stat(path.c_str(), &st) == 0) && S_ISDIR(st.st_mode);
            }
            if (is_dir) {
                if (depth < max_depth) {
                    pending.emplace_back(path, depth + 1);
                }
                continue;
            }
            const auto ext = lower_extension(name);
            if (std::find(extensions.begin(), extensions.end(), ext) != extensions.end()) {
                result.push_back(path);
                if (result.size() >= max_count) {
                    break;
                }
            }
        }
        closedir(dir);
    }
    return result;
}

void open_music(WatchHost &host)
{
    auto *page = host.create_page();
    host.push(page, std::make_unique<PlayerPage>(host, page));
}

void open_music_file(WatchHost &host, const std::string &path)
{
    auto *page = host.create_page();
    auto controller = std::make_unique<PlayerPage>(host, page);
    controller->play_on_open(path);
    host.push(page, std::move(controller));
}

} // namespace watch::apps
