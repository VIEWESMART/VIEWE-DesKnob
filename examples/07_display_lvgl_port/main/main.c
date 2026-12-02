/*
 * SPDX-FileCopyrightText: 2026 VIEWE
 * SPDX-License-Identifier: Apache-2.0
 */

#include <stdint.h>

#include "bsp/esp-bsp.h"
#include "esp_log.h"

static const char *TAG = "lvgl_port";

static lv_obj_t *s_arc;
static lv_obj_t *s_value;
static lv_obj_t *s_touch;
static int s_last_value = 50;

static void show_value(int value)
{
    const char *dir = "Ready";
    if (value > s_last_value) {
        dir = "Right";
    } else if (value < s_last_value) {
        dir = "Left";
    }
    s_last_value = value;
    lv_label_set_text_fmt(s_value, "%s  %d", dir, value);
}

static void on_switch(void *button, void *usr_data)
{
    (void)button;
    if (!s_arc || !bsp_display_lock(50)) {
        return;
    }
    int value = lv_arc_get_value(s_arc) + (int)(intptr_t)usr_data;
    lv_arc_set_value(s_arc, value);
    show_value(lv_arc_get_value(s_arc));
    bsp_display_unlock();
}

static void on_arc(lv_event_t *event)
{
    show_value(lv_arc_get_value(lv_event_get_target(event)));
}

static void pointer_timer(lv_timer_t *timer)
{
    (void)timer;
    lv_indev_t *indev = bsp_display_get_input_dev();
    if (!indev || !s_touch) {
        return;
    }
    lv_point_t point = { 0 };
    lv_indev_get_point(indev, &point);
    if (point.x == 0 && point.y == 0) {
        return;
    }
    lv_label_set_text_fmt(s_touch, "Touch %d, %d", (int)point.x, (int)point.y);
}

void app_main(void)
{
    lv_display_t *disp = bsp_display_start();
    if (!disp || !bsp_display_lock(0)) {
        return;
    }

    lv_obj_t *screen = lv_screen_active();
    lv_obj_set_style_bg_color(screen, lv_color_hex(0x101418), 0);

    lv_obj_t *title = lv_label_create(screen);
    lv_label_set_text(title, "LVGL port");
    lv_obj_set_style_text_color(title, lv_color_hex(0xE8F6FF), 0);
    lv_obj_align(title, LV_ALIGN_TOP_MID, 0, 48);

    s_value = lv_label_create(screen);
    lv_obj_set_style_text_color(s_value, lv_color_hex(0xFFFFFF), 0);
    lv_label_set_text(s_value, "Ready  50");
    lv_obj_align(s_value, LV_ALIGN_TOP_MID, 0, 78);

    s_arc = lv_arc_create(screen);
    lv_obj_set_size(s_arc, 160, 160);
    lv_arc_set_range(s_arc, 0, 100);
    lv_arc_set_value(s_arc, s_last_value);
    lv_obj_align(s_arc, LV_ALIGN_CENTER, 0, 16);
    lv_obj_add_event_cb(s_arc, on_arc, LV_EVENT_VALUE_CHANGED, NULL);

    s_touch = lv_label_create(screen);
    lv_obj_set_style_text_color(s_touch, lv_color_hex(0x88A0B0), 0);
    lv_label_set_text(s_touch, "CCW left, CW right");
    lv_obj_align(s_touch, LV_ALIGN_BOTTOM_MID, 0, -48);

    lv_timer_create(pointer_timer, 100, NULL);
    bsp_display_unlock();
    bsp_display_backlight_on();

    button_handle_t buttons[BSP_BUTTON_NUM] = { 0 };
    int count = 0;
    if (bsp_iot_button_create(buttons, &count, BSP_BUTTON_NUM) != ESP_OK) {
        ESP_LOGE(TAG, "switches failed");
        return;
    }
    iot_button_register_cb(buttons[BSP_BUTTON_CCW], BUTTON_PRESS_DOWN, NULL, on_switch, (void *)(intptr_t)-1);
    iot_button_register_cb(buttons[BSP_BUTTON_CW], BUTTON_PRESS_DOWN, NULL, on_switch, (void *)(intptr_t)1);
    iot_button_register_cb(buttons[BSP_BUTTON_CCW], BUTTON_LONG_PRESS_HOLD, NULL, on_switch, (void *)(intptr_t)-1);
    iot_button_register_cb(buttons[BSP_BUTTON_CW], BUTTON_LONG_PRESS_HOLD, NULL, on_switch, (void *)(intptr_t)1);
    ESP_LOGI(TAG, "%d switches as encoder: CCW left, CW right", count);
}
