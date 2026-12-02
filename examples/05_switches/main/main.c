/*
 * SPDX-FileCopyrightText: 2026 VIEWE
 * SPDX-License-Identifier: Apache-2.0
 */

#include "bsp/esp-bsp.h"
#include "esp_log.h"

static const char *TAG = "switches";

static void on_switch(void *button, void *usr_data)
{
    (void)button;
    const char *name = (const char *)usr_data;
    bool ccw = name[0] == 'C' && name[1] == 'C';
    ESP_LOGI(TAG, "switch %s", name);
    if (ccw) {
        bsp_led_set_rgb(0, 32, 0, 0);
    } else {
        bsp_led_set_rgb(0, 0, 32, 0);
    }
    bsp_led_refresh();
}

void app_main(void)
{
    ESP_ERROR_CHECK(bsp_led_strip_init());
    button_handle_t buttons[BSP_BUTTON_NUM] = { 0 };
    int count = 0;
    ESP_ERROR_CHECK(bsp_iot_button_create(buttons, &count, BSP_BUTTON_NUM));
    ESP_ERROR_CHECK(iot_button_register_cb(buttons[BSP_BUTTON_CCW], BUTTON_PRESS_DOWN, NULL, on_switch, "CCW GPIO3"));
    ESP_ERROR_CHECK(iot_button_register_cb(buttons[BSP_BUTTON_CW], BUTTON_PRESS_DOWN, NULL, on_switch, "CW GPIO2"));
    ESP_LOGI(TAG, "toggle either side switch. CCW lights red, CW lights green");
    ESP_LOGI(TAG, "%d switches ready", count);
}
