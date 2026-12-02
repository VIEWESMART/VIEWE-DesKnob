/*
 * SPDX-FileCopyrightText: 2026 Espressif Systems (Shanghai) CO LTD
 *
 * SPDX-License-Identifier: CC0-1.0
 */
#pragma once

#include <atomic>
#include <cstdint>
#include <mutex>
#include <optional>
#include <string>
#include <vector>
#include "brookesia/service_manager/service/manager.hpp"
#include "brookesia/service_manager/event/registry.hpp"

/**
 * Thin asynchronous wrappers around the Brookesia Wi-Fi / Display / Audio services used by the
 * watch UI. Every call returns immediately; results land in a mutex-protected snapshot that the
 * UI polls from its own timers, so service callbacks never touch LVGL.
 */
class WatchServices {
public:
    struct WifiAp {
        std::string ssid;
        bool locked = false;
        int signal_level = 0;
    };

    struct WifiSnapshot {
        std::string state;
        std::string connected_ssid;
        std::vector<WifiAp> aps;
        bool scanning = false;
        uint32_t scan_generation = 0;
        std::string last_error;
    };

    static WatchServices &get_instance()
    {
        static WatchServices instance;
        return instance;
    }

    /** Must be called from a non-LVGL thread: performs a few synchronous service queries. */
    bool init();

    int brightness() const
    {
        return brightness_.load();
    }
    int volume() const
    {
        return volume_.load();
    }
    void set_brightness(int percent);
    void set_volume(int percent);

    WifiSnapshot wifi_snapshot() const;
    void wifi_refresh_state();
    void wifi_start_scan();
    void wifi_connect(const std::string &ssid, const std::string &password);
    void wifi_disconnect();
    /** Starts Wi-Fi and reconnects to the last saved AP if the service is idle after boot. */
    void wifi_auto_connect();

private:
    WatchServices() = default;

    void subscribe_wifi_events();
    void wifi_request_scan();
    void wifi_query_connected_ssid();
    void wifi_set_error(std::string error);

    mutable std::mutex wifi_mutex_;
    WifiSnapshot wifi_;
    std::atomic<int> brightness_{80};
    std::atomic<int> volume_{60};
    std::optional<uint32_t> backlight_output_id_;

    esp_brookesia::service::ServiceBinding wifi_binding_;
    esp_brookesia::service::ServiceBinding display_binding_;
    esp_brookesia::service::ServiceBinding audio_binding_;
    std::vector<esp_brookesia::service::EventRegistry::SignalConnection> connections_;
};
