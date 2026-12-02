/*
 * SPDX-FileCopyrightText: 2026 Espressif Systems (Shanghai) CO LTD
 *
 * SPDX-License-Identifier: CC0-1.0
 */
#include <algorithm>
#include <string_view>
#include <unordered_map>
#include <utility>
#include "boost/json.hpp"
#include "brookesia/lib_utils/describe_helpers.hpp"
#include "brookesia/service_helper/media/audio.hpp"
#include "brookesia/service_helper/media/display.hpp"
#include "brookesia/service_helper/network/wifi.hpp"
#include "brookesia/service_manager/service/base.hpp"
#include "private/utils.hpp"
#include "watch_services.hpp"

using namespace esp_brookesia;
using WifiHelper = service::helper::Wifi;
using DisplayHelper = service::helper::Display;
using AudioPlaybackHelper = service::helper::AudioPlayback;
using ResultHandler = service::ServiceBase::FunctionResultHandler;

namespace {

constexpr uint32_t SERVICE_TIMEOUT_MS = 1000;
constexpr uint32_t WIFI_SCAN_AP_LIMIT = 16;
constexpr uint32_t WIFI_SCAN_WINDOW_MS = 4000;

const service::EventItem *find_item(const service::EventItemMap &items, std::string_view name)
{
    auto it = items.find(std::string(name));
    return it == items.end() ? nullptr : &it->second;
}

std::string to_state_string(WifiHelper::GeneralState state)
{
    return std::string(BROOKESIA_DESCRIBE_TO_STR(state));
}

std::string to_action_string(WifiHelper::GeneralAction action)
{
    return std::string(BROOKESIA_DESCRIBE_TO_STR(action));
}

ResultHandler make_log_handler(const char *what)
{
    return [what](service::FunctionResult && result) {
        if (!result.success) {
            BROOKESIA_LOGW("%1% failed: %2%", what, result.error_message);
        }
    };
}

int clamp_percent(double value)
{
    return std::clamp(static_cast<int>(value + 0.5), 0, 100);
}

} // namespace

bool WatchServices::init()
{
    auto &manager = service::ServiceManager::get_instance();

    if (DisplayHelper::is_available()) {
        display_binding_ = manager.bind(DisplayHelper::get_name().data());
        auto outputs_json = DisplayHelper::call_function_sync<boost::json::array>(
                                DisplayHelper::FunctionId::GetOutputs, service::helper::Timeout(SERVICE_TIMEOUT_MS)
                            );
        std::vector<DisplayHelper::OutputInfo> outputs;
        if (outputs_json && BROOKESIA_DESCRIBE_FROM_JSON(boost::json::value(outputs_json.value()), outputs)) {
            for (const auto &output : outputs) {
                if (output.backlight.has_value()) {
                    backlight_output_id_ = output.id;
                    break;
                }
            }
        }
        if (backlight_output_id_) {
            auto brightness = DisplayHelper::call_function_sync<double>(
                                  DisplayHelper::FunctionId::GetBacklightBrightness,
                                  static_cast<double>(*backlight_output_id_),
                                  service::helper::Timeout(SERVICE_TIMEOUT_MS)
                              );
            if (brightness) {
                brightness_ = clamp_percent(*brightness);
            }
        }
    }

    if (AudioPlaybackHelper::is_available()) {
        audio_binding_ = manager.bind(AudioPlaybackHelper::get_name().data());
        auto volume = AudioPlaybackHelper::call_function_sync<double>(
                          AudioPlaybackHelper::FunctionId::GetVolume, service::helper::Timeout(SERVICE_TIMEOUT_MS)
                      );
        if (volume) {
            volume_ = clamp_percent(*volume);
        }
    }

    if (WifiHelper::is_available()) {
        wifi_binding_ = manager.bind(WifiHelper::get_name().data());
        subscribe_wifi_events();
        wifi_refresh_state();
    } else {
        BROOKESIA_LOGW("Wi-Fi service is not available");
    }

    BROOKESIA_LOGI(
        "Watch services ready: brightness(%1%), volume(%2%), wifi(%3%)",
        brightness_.load(), volume_.load(), wifi_binding_.is_valid()
    );
    return true;
}

void WatchServices::set_brightness(int percent)
{
    percent = std::clamp(percent, 1, 100);
    brightness_ = percent;
    if (!backlight_output_id_) {
        return;
    }
    DisplayHelper::call_function_async(
        DisplayHelper::FunctionId::SetBacklightBrightness,
        static_cast<double>(*backlight_output_id_),
        static_cast<double>(percent),
        make_log_handler("SetBacklightBrightness")
    );
}

void WatchServices::set_volume(int percent)
{
    percent = std::clamp(percent, 0, 100);
    volume_ = percent;
    if (!audio_binding_.is_valid()) {
        return;
    }
    AudioPlaybackHelper::call_function_async(
        AudioPlaybackHelper::FunctionId::SetVolume, static_cast<double>(percent), make_log_handler("SetVolume")
    );
}

WatchServices::WifiSnapshot WatchServices::wifi_snapshot() const
{
    std::lock_guard lock(wifi_mutex_);
    return wifi_;
}

void WatchServices::wifi_set_error(std::string error)
{
    std::lock_guard lock(wifi_mutex_);
    wifi_.last_error = std::move(error);
    wifi_.scanning = false;
}

void WatchServices::subscribe_wifi_events()
{
    const service::EventRegistry::SignalSlot general_callback =
    [this](const std::string &, const service::EventItemMap &) {
        wifi_refresh_state();
    };
    connections_.push_back(WifiHelper::subscribe_event(WifiHelper::EventId::GeneralEventHappened, general_callback));

    const service::EventRegistry::SignalSlot scan_state_callback =
    [this](const std::string &, const service::EventItemMap &items) {
        const auto *running = std::get_if<bool>(find_item(items, "IsRunning"));
        if (running != nullptr && !*running) {
            std::lock_guard lock(wifi_mutex_);
            wifi_.scanning = false;
        }
    };
    connections_.push_back(WifiHelper::subscribe_event(WifiHelper::EventId::ScanStateChanged, scan_state_callback));

    const service::EventRegistry::SignalSlot scan_infos_callback =
    [this](const std::string &, const service::EventItemMap &items) {
        const auto *ap_infos_json = std::get_if<boost::json::array>(find_item(items, "ApInfos"));
        if (ap_infos_json == nullptr) {
            return;
        }
        std::vector<WifiHelper::ScanApInfo> ap_infos;
        if (!BROOKESIA_DESCRIBE_FROM_JSON(*ap_infos_json, ap_infos)) {
            BROOKESIA_LOGW("Failed to parse Wi-Fi scan result");
            return;
        }

        std::unordered_map<std::string, WifiAp> best;
        for (const auto &ap : ap_infos) {
            if (ap.ssid.empty()) {
                continue;
            }
            const auto level = static_cast<int>(WifiHelper::ScanApInfo::get_signal_level(ap.rssi));
            auto it = best.find(ap.ssid);
            if (it == best.end() || it->second.signal_level < level) {
                best[ap.ssid] = WifiAp{ap.ssid, ap.is_locked, level};
            }
        }
        std::vector<WifiAp> aps;
        aps.reserve(best.size());
        for (auto &[ssid, ap] : best) {
            (void)ssid;
            aps.push_back(std::move(ap));
        }
        std::sort(aps.begin(), aps.end(), [](const WifiAp & a, const WifiAp & b) {
            return a.signal_level > b.signal_level;
        });

        {
            std::lock_guard lock(wifi_mutex_);
            wifi_.aps = std::move(aps);
            wifi_.scanning = false;
            wifi_.last_error.clear();
            ++wifi_.scan_generation;
        }
        WifiHelper::call_function_async(WifiHelper::FunctionId::TriggerScanStop, make_log_handler("TriggerScanStop"));
    };
    connections_.push_back(WifiHelper::subscribe_event(WifiHelper::EventId::ScanApInfosUpdated, scan_infos_callback));
}

void WatchServices::wifi_refresh_state()
{
    if (!wifi_binding_.is_valid()) {
        return;
    }
    const ResultHandler state_handler = [this](service::FunctionResult && result) {
        if (!result.success || !result.has_data()) {
            return;
        }
        const auto state = result.get_data<std::string>();
        bool connected = false;
        {
            std::lock_guard lock(wifi_mutex_);
            wifi_.state = state;
            connected = state == to_state_string(WifiHelper::GeneralState::Connected) ||
                        state == to_state_string(WifiHelper::GeneralState::Connecting);
            if (!connected) {
                wifi_.connected_ssid.clear();
            }
        }
        if (connected) {
            wifi_query_connected_ssid();
        }
    };
    WifiHelper::call_function_async(WifiHelper::FunctionId::GetGeneralState, state_handler);
}

void WatchServices::wifi_query_connected_ssid()
{
    const ResultHandler target_handler = [this](service::FunctionResult && result) {
        if (!result.success || !result.has_data()) {
            return;
        }
        WifiHelper::ConnectApInfo target;
        if (BROOKESIA_DESCRIBE_FROM_JSON(result.get_data<boost::json::object>(), target) && target.is_valid()) {
            std::lock_guard lock(wifi_mutex_);
            wifi_.connected_ssid = target.ssid;
        }
    };
    WifiHelper::call_function_async(WifiHelper::FunctionId::GetConnectAp, target_handler);
}

void WatchServices::wifi_start_scan()
{
    if (!wifi_binding_.is_valid()) {
        wifi_set_error("Wi-Fi 服务不可用");
        return;
    }
    {
        std::lock_guard lock(wifi_mutex_);
        if (wifi_.scanning) {
            return;
        }
        wifi_.scanning = true;
        wifi_.last_error.clear();
    }

    const ResultHandler state_handler = [this](service::FunctionResult && result) {
        const auto state = (result.success && result.has_data()) ? result.get_data<std::string>() : std::string();
        const bool started = state == to_state_string(WifiHelper::GeneralState::Started) ||
                             state == to_state_string(WifiHelper::GeneralState::Connected) ||
                             state == to_state_string(WifiHelper::GeneralState::Connecting);
        if (started) {
            wifi_request_scan();
            return;
        }
        const ResultHandler start_handler = [this](service::FunctionResult && start_result) {
            if (!start_result.success) {
                wifi_set_error("Wi-Fi 启动失败");
                return;
            }
            wifi_request_scan();
        };
        WifiHelper::call_function_async(
            WifiHelper::FunctionId::TriggerGeneralAction, to_action_string(WifiHelper::GeneralAction::Start),
            start_handler
        );
    };
    WifiHelper::call_function_async(WifiHelper::FunctionId::GetGeneralState, state_handler);
}

void WatchServices::wifi_request_scan()
{
    WifiHelper::ScanParams params;
    params.ap_count = WIFI_SCAN_AP_LIMIT;
    params.interval_ms = WIFI_SCAN_WINDOW_MS;
    params.timeout_ms = WIFI_SCAN_WINDOW_MS;

    const ResultHandler scan_start_handler = [this](service::FunctionResult && result) {
        if (!result.success) {
            wifi_set_error("扫描失败");
        }
    };
    const ResultHandler params_handler = [this, scan_start_handler](service::FunctionResult && result) {
        if (!result.success) {
            wifi_set_error("扫描失败");
            return;
        }
        WifiHelper::call_function_async(WifiHelper::FunctionId::TriggerScanStart, scan_start_handler);
    };
    WifiHelper::call_function_async(
        WifiHelper::FunctionId::SetScanParams, BROOKESIA_DESCRIBE_TO_JSON(params).as_object(), params_handler
    );
}

void WatchServices::wifi_connect(const std::string &ssid, const std::string &password)
{
    if (!wifi_binding_.is_valid() || ssid.empty()) {
        return;
    }
    {
        std::lock_guard lock(wifi_mutex_);
        wifi_.state = to_state_string(WifiHelper::GeneralState::Connecting);
        wifi_.connected_ssid = ssid;
        wifi_.last_error.clear();
    }
    const ResultHandler connect_handler = [this](service::FunctionResult && result) {
        if (!result.success) {
            wifi_set_error("连接失败");
            wifi_refresh_state();
        }
    };
    const ResultHandler target_handler = [this, connect_handler](service::FunctionResult && result) {
        if (!result.success) {
            wifi_set_error("连接失败");
            wifi_refresh_state();
            return;
        }
        WifiHelper::call_function_async(
            WifiHelper::FunctionId::TriggerGeneralAction, to_action_string(WifiHelper::GeneralAction::Connect),
            connect_handler
        );
    };
    WifiHelper::call_function_async(WifiHelper::FunctionId::SetConnectAp, ssid, password, target_handler);
}

void WatchServices::wifi_disconnect()
{
    if (!wifi_binding_.is_valid()) {
        return;
    }
    WifiHelper::call_function_async(
        WifiHelper::FunctionId::TriggerGeneralAction, to_action_string(WifiHelper::GeneralAction::Disconnect),
        make_log_handler("Wi-Fi disconnect")
    );
}

void WatchServices::wifi_auto_connect()
{
    if (!wifi_binding_.is_valid()) {
        return;
    }
    const ResultHandler state_handler = [this](service::FunctionResult && result) {
        if (!result.success || !result.has_data()) {
            return;
        }
        const auto state = result.get_data<std::string>();
        const bool idle = state == to_state_string(WifiHelper::GeneralState::Idle) ||
                          state == to_state_string(WifiHelper::GeneralState::Inited) ||
                          state == to_state_string(WifiHelper::GeneralState::Started);
        if (!idle) {
            return;
        }
        const ResultHandler target_handler = [this, state](service::FunctionResult && target_result) {
            if (!target_result.success || !target_result.has_data()) {
                return;
            }
            WifiHelper::ConnectApInfo target;
            if (!BROOKESIA_DESCRIBE_FROM_JSON(target_result.get_data<boost::json::object>(), target) ||
                    !target.is_valid()) {
                return;
            }
            BROOKESIA_LOGI("Auto connecting Wi-Fi to saved AP '%1%'", target.ssid);
            const auto connect = [this]() {
                WifiHelper::call_function_async(
                    WifiHelper::FunctionId::TriggerGeneralAction, to_action_string(WifiHelper::GeneralAction::Connect),
                    make_log_handler("Wi-Fi auto connect")
                );
            };
            if (state == to_state_string(WifiHelper::GeneralState::Started)) {
                connect();
                return;
            }
            const ResultHandler start_handler = [connect](service::FunctionResult && start_result) {
                if (start_result.success) {
                    connect();
                }
            };
            WifiHelper::call_function_async(
                WifiHelper::FunctionId::TriggerGeneralAction, to_action_string(WifiHelper::GeneralAction::Start),
                start_handler
            );
        };
        WifiHelper::call_function_async(WifiHelper::FunctionId::GetConnectAp, target_handler);
    };
    WifiHelper::call_function_async(WifiHelper::FunctionId::GetGeneralState, state_handler);
}
