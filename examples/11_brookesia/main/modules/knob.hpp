/*
 * SPDX-FileCopyrightText: 2026 Espressif Systems (Shanghai) CO LTD
 *
 * SPDX-License-Identifier: CC0-1.0
 */
#pragma once

#include <atomic>
#include <cstdint>

/**
 * DeskNob rotation input: two active-low detection switches (CW = GPIO2, CCW = GPIO3)
 * that each pulse once per detent. Steps are accumulated from the button timer task and
 * drained by the UI thread, so no LVGL call happens in the switch callback.
 */
class Knob {
public:
    static Knob &get_instance()
    {
        static Knob instance;
        return instance;
    }

    bool start();

    /** @return Accumulated steps since the last call (positive = clockwise). */
    int32_t take_steps()
    {
        return pending_steps_.exchange(0);
    }

private:
    Knob() = default;

    static void on_switch(void *button_handle, void *user_data);

    std::atomic<int32_t> pending_steps_{0};
    bool started_ = false;
};
