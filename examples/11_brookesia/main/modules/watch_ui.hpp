/*
 * SPDX-FileCopyrightText: 2026 Espressif Systems (Shanghai) CO LTD
 *
 * SPDX-License-Identifier: CC0-1.0
 */
#pragma once

#include <memory>
#include "watch_system.hpp"

/**
 * Round watch-style shell for the 360x360 DeskNob panel.
 *
 * It lives on the LVGL system layer above the Brookesia shell and is hidden while a Brookesia
 * app is in the foreground. Native pages: watch face, curved app menu, settings, brightness /
 * volume arcs, Wi-Fi list and password keyboard. Store / game / AI apps are launched through
 * the Brookesia system.
 */
class WatchUi {
public:
    static WatchUi &get_instance()
    {
        static WatchUi instance;
        return instance;
    }

    /**
     * Puts an opaque black cover on the LVGL system layer and hides Brookesia's screens.
     * Call as early as possible after the display is up so the rectangular launcher never flashes.
     */
    void install_early_cover();

    /** Call from a non-LVGL thread after the system has started. */
    bool start(WatchSystem &system);

    /** Thread-safe; wired to WatchSystem app hooks. */
    void on_app_started(const WatchSystem::AppInfo &app);
    void on_app_stopped(const WatchSystem::AppInfo &app);

private:
    WatchUi();
    ~WatchUi();

    class Impl;
    std::unique_ptr<Impl> impl_;
};
