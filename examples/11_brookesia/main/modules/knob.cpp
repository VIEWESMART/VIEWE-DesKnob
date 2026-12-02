/*
 * SPDX-FileCopyrightText: 2026 Espressif Systems (Shanghai) CO LTD
 *
 * SPDX-License-Identifier: CC0-1.0
 */
#include "iot_button.h"
#include "button_gpio.h"
#include "private/utils.hpp"
#include "knob.hpp"

namespace {

constexpr int32_t KNOB_CW_GPIO = 2;
constexpr int32_t KNOB_CCW_GPIO = 3;
constexpr uint8_t KNOB_ACTIVE_LEVEL = 0;

} // namespace

bool Knob::start()
{
    if (started_) {
        return true;
    }

    struct SwitchDef {
        int32_t gpio;
        intptr_t step;
    };
    constexpr SwitchDef switches[] = {
        {KNOB_CW_GPIO, 1},
        {KNOB_CCW_GPIO, -1},
    };

    for (const auto &sw : switches) {
        const button_config_t button_config = {
            .long_press_time = 0,
            .short_press_time = 0,
        };
        button_gpio_config_t gpio_config = {};
        gpio_config.gpio_num = sw.gpio;
        gpio_config.active_level = KNOB_ACTIVE_LEVEL;
        gpio_config.enable_power_save = false;
        gpio_config.disable_pull = false;

        button_handle_t handle = nullptr;
        BROOKESIA_CHECK_ESP_ERR_RETURN(
            iot_button_new_gpio_device(&button_config, &gpio_config, &handle), false,
            "Failed to create knob switch on GPIO%1%", sw.gpio
        );
        BROOKESIA_CHECK_ESP_ERR_RETURN(
            iot_button_register_cb(handle, BUTTON_PRESS_DOWN, nullptr, on_switch, reinterpret_cast<void *>(sw.step)),
            false, "Failed to register knob switch callback on GPIO%1%", sw.gpio
        );
    }

    started_ = true;
    BROOKESIA_LOGI("Knob started: CW GPIO%1%, CCW GPIO%2%", KNOB_CW_GPIO, KNOB_CCW_GPIO);
    return true;
}

void Knob::on_switch(void *button_handle, void *user_data)
{
    (void)button_handle;
    get_instance().pending_steps_.fetch_add(static_cast<int32_t>(reinterpret_cast<intptr_t>(user_data)));
}
