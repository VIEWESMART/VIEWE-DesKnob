/*
 * SPDX-FileCopyrightText: 2026 Espressif Systems (Shanghai) CO LTD
 *
 * SPDX-License-Identifier: CC0-1.0
 */
#pragma once

#include <functional>
#include <utility>
#include "brookesia/system_super.hpp"

/**
 * Super system that reports app lifecycle changes to the round watch UI, which replaces
 * the rectangular Brookesia launcher while no app is in the foreground.
 */
class WatchSystem: public esp_brookesia::system::super::System {
public:
    using AppInfo = esp_brookesia::system::core::AppInfo;
    using AppHook = std::function<void(const AppInfo &)>;

    void set_app_hooks(AppHook on_started, AppHook on_stopped)
    {
        on_app_started_hook_ = std::move(on_started);
        on_app_stopped_hook_ = std::move(on_stopped);
    }

protected:
    std::expected<void, std::string> on_app_started(const AppInfo &app) override
    {
        auto result = System::on_app_started(app);
        if (on_app_started_hook_ && app.manifest.visible) {
            on_app_started_hook_(app);
        }
        return result;
    }

    void on_app_start_failed(const AppInfo &app, std::string_view reason) override
    {
        System::on_app_start_failed(app, reason);
        if (on_app_stopped_hook_ && app.manifest.visible) {
            on_app_stopped_hook_(app);
        }
    }

    void on_app_stopped(const AppInfo &app) override
    {
        System::on_app_stopped(app);
        if (on_app_stopped_hook_ && app.manifest.visible) {
            on_app_stopped_hook_(app);
        }
    }

private:
    AppHook on_app_started_hook_;
    AppHook on_app_stopped_hook_;
};
