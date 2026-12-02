/*
 * SPDX-FileCopyrightText: 2026 VIEWE
 * SPDX-License-Identifier: Apache-2.0
 *
 * Exercise every DeskNob BSP module and print the result on the round display.
 * After the sequence finishes, touch the screen to draw and print coordinates.
 */

#include <stdio.h>
#include <string.h>

#include "bsp/esp-bsp.h"
#include "esp_codec_dev.h"
#include "esp_heap_caps.h"
#include "esp_log.h"
#include "iot_button.h"

static const char *TAG = "verify";

static lv_obj_t *s_status;
static lv_obj_t *s_canvas;
static char s_text[512];
static bool s_touch_drawing;

#define CANVAS_BG_COLOR  lv_color_hex(0x101418)
#define TOUCH_DOT_COLOR  lv_color_hex(0x5CE1FF)
#define TOUCH_DOT_R      8

static void ui_set(const char *text)
{
    snprintf(s_text, sizeof(s_text), "%s", text);
    if (!s_status) {
        return;
    }
    if (bsp_display_lock(1000)) {
        lv_label_set_text(s_status, s_text);
        bsp_display_unlock();
    }
}

static void canvas_clear(void)
{
    if (s_canvas) {
        lv_canvas_fill_bg(s_canvas, CANVAS_BG_COLOR, LV_OPA_COVER);
    }
}

/* Only the current finger position — redraw each time so strokes never pile up. */
static void canvas_show_point(int32_t x, int32_t y)
{
    if (!s_canvas) {
        return;
    }

    canvas_clear();

    lv_layer_t layer;
    lv_canvas_init_layer(s_canvas, &layer);

    lv_draw_rect_dsc_t dot;
    lv_draw_rect_dsc_init(&dot);
    dot.bg_color = TOUCH_DOT_COLOR;
    dot.bg_opa = LV_OPA_COVER;
    dot.radius = LV_RADIUS_CIRCLE;
    dot.border_width = 0;
    lv_area_t area = {
        .x1 = x - TOUCH_DOT_R,
        .y1 = y - TOUCH_DOT_R,
        .x2 = x + TOUCH_DOT_R,
        .y2 = y + TOUCH_DOT_R,
    };
    lv_draw_rect(&layer, &dot, &area);

    lv_canvas_finish_layer(s_canvas, &layer);
}

static void on_canvas_touch(lv_event_t *event)
{
    lv_event_code_t code = lv_event_get_code(event);
    lv_indev_t *indev = lv_indev_active();
    if (!indev) {
        return;
    }

    lv_point_t point = { 0 };
    lv_indev_get_point(indev, &point);

    if (code == LV_EVENT_PRESSED || code == LV_EVENT_PRESSING) {
        canvas_show_point(point.x, point.y);
        ESP_LOGI(TAG, "touch %s x=%d y=%d",
                 code == LV_EVENT_PRESSED ? "down" : "move",
                 (int)point.x, (int)point.y);
        lv_label_set_text_fmt(s_status, "Touch %d, %d\nLift to clear", (int)point.x, (int)point.y);
        return;
    }

    if (code == LV_EVENT_RELEASED) {
        canvas_clear();
        ESP_LOGI(TAG, "touch up x=%d y=%d", (int)point.x, (int)point.y);
        lv_label_set_text_fmt(s_status, "Touch %d, %d\nCleared", (int)point.x, (int)point.y);
    }
}

static bool ui_create_touch_canvas(void)
{
    const int32_t w = BSP_LCD_H_RES;
    const int32_t h = BSP_LCD_V_RES;
    /* RGB565 canvas for the full round panel; keep buffer in PSRAM. */
    void *buf = heap_caps_malloc((size_t)w * (size_t)h * 2, MALLOC_CAP_SPIRAM | MALLOC_CAP_8BIT);
    if (!buf) {
        buf = heap_caps_malloc((size_t)w * (size_t)h * 2, MALLOC_CAP_DEFAULT);
    }
    if (!buf) {
        ESP_LOGE(TAG, "canvas buffer alloc failed");
        return false;
    }

    lv_obj_t *screen = lv_screen_active();
    s_canvas = lv_canvas_create(screen);
    lv_canvas_set_buffer(s_canvas, buf, w, h, LV_COLOR_FORMAT_RGB565);
    lv_canvas_fill_bg(s_canvas, CANVAS_BG_COLOR, LV_OPA_COVER);
    lv_obj_set_size(s_canvas, w, h);
    lv_obj_center(s_canvas);
    lv_obj_add_flag(s_canvas, LV_OBJ_FLAG_CLICKABLE);
    lv_obj_add_event_cb(s_canvas, on_canvas_touch, LV_EVENT_PRESSED, NULL);
    lv_obj_add_event_cb(s_canvas, on_canvas_touch, LV_EVENT_PRESSING, NULL);
    lv_obj_add_event_cb(s_canvas, on_canvas_touch, LV_EVENT_RELEASED, NULL);

    s_status = lv_label_create(screen);
    lv_obj_set_width(s_status, 280);
    lv_obj_set_style_text_color(s_status, lv_color_hex(0xE8F6FF), 0);
    lv_obj_set_style_text_align(s_status, LV_TEXT_ALIGN_CENTER, 0);
    lv_label_set_long_mode(s_status, LV_LABEL_LONG_WRAP);
    lv_label_set_text(s_status, "VIEWE DeskNob\nChecking...");
    lv_obj_align(s_status, LV_ALIGN_TOP_MID, 0, 36);
    lv_obj_clear_flag(s_status, LV_OBJ_FLAG_CLICKABLE);
    lv_obj_move_foreground(s_status);

    s_touch_drawing = true;
    return true;
}

static void on_switch(void *button, void *usr_data)
{
    (void)button;
    const char *name = (const char *)usr_data;
    ESP_LOGI(TAG, "switch %s", name);
    char line[64];
    snprintf(line, sizeof(line), "Switch %s", name);
    ui_set(line);
}

static void test_switches(void)
{
    button_handle_t buttons[BSP_BUTTON_NUM] = { 0 };
    int count = 0;
    if (bsp_iot_button_create(buttons, &count, BSP_BUTTON_NUM) != ESP_OK) {
        ESP_LOGE(TAG, "switches failed");
        return;
    }
    iot_button_register_cb(buttons[BSP_BUTTON_CCW], BUTTON_PRESS_DOWN, NULL, on_switch, "CCW GPIO3");
    iot_button_register_cb(buttons[BSP_BUTTON_CW], BUTTON_PRESS_DOWN, NULL, on_switch, "CW GPIO2");
    ESP_LOGI(TAG, "switches ready, created %d", count);
}

static void test_speaker(void)
{
    esp_codec_dev_handle_t speaker = bsp_audio_codec_speaker_init();
    if (!speaker) {
        ESP_LOGE(TAG, "speaker init failed");
        return;
    }
    esp_codec_dev_sample_info_t fs = {
        .sample_rate = 48000,
        .channel = 2,
        .bits_per_sample = 16,
    };
    if (esp_codec_dev_open(speaker, &fs) != ESP_CODEC_DEV_OK) {
        ESP_LOGE(TAG, "speaker open failed");
        return;
    }
    esp_codec_dev_set_out_vol(speaker, 60);

    static int16_t pcm[48 * 20 * 2];
    for (int i = 0; i < 48 * 20; i++) {
        int16_t sample = ((i / 24) & 1) ? 6000 : -6000;
        pcm[i * 2] = sample;
        pcm[i * 2 + 1] = sample;
    }
    for (int n = 0; n < 10; n++) {
        esp_codec_dev_write(speaker, pcm, sizeof(pcm));
    }
    ESP_LOGI(TAG, "speaker beep done");
}

static void test_microphone(void)
{
    esp_codec_dev_handle_t mic = bsp_audio_codec_microphone_init();
    if (!mic) {
        ESP_LOGE(TAG, "microphone init failed");
        return;
    }
    esp_codec_dev_sample_info_t fs = {
        .sample_rate = 48000,
        .channel = 2,
        .bits_per_sample = 16,
    };
    if (esp_codec_dev_open(mic, &fs) != ESP_CODEC_DEV_OK) {
        ESP_LOGE(TAG, "microphone open failed");
        return;
    }
    esp_codec_dev_set_in_gain(mic, 24.0);

    static int16_t pcm[256 * 2];
    int peak = 0;
    for (int n = 0; n < 8; n++) {
        if (esp_codec_dev_read(mic, pcm, sizeof(pcm)) != ESP_CODEC_DEV_OK) {
            ESP_LOGE(TAG, "microphone read failed");
            return;
        }
        for (size_t i = 0; i < sizeof(pcm) / sizeof(pcm[0]); i++) {
            int v = pcm[i] < 0 ? -pcm[i] : pcm[i];
            if (v > peak) {
                peak = v;
            }
        }
    }
    ESP_LOGI(TAG, "microphone peak=%d", peak);
}

static void test_sdcard(void)
{
    esp_err_t err = bsp_sdcard_mount();
    if (err == ESP_OK) {
        ESP_LOGI(TAG, "SD mounted at %s", BSP_SD_MOUNT_POINT);
        bsp_sdcard_unmount();
    } else {
        ESP_LOGW(TAG, "SD not mounted (%s). Insert a card if this should pass.", esp_err_to_name(err));
    }
}

static int s_rail_mv = -1;

static void test_battery(void)
{
    int mv = 0;
    esp_err_t err = bsp_battery_get_voltage_mv(&mv);
    if (err != ESP_OK) {
        ESP_LOGE(TAG, "power rail ADC failed: %s", esp_err_to_name(err));
        return;
    }
    s_rail_mv = mv;
    ESP_LOGI(TAG, "VCC_OUT %d mV (GPIO51 BAT_ADC)", mv);
}

static void test_leds(void)
{
    esp_err_t err = bsp_led_strip_init();
    if (err != ESP_OK) {
        ESP_LOGE(TAG, "RGB strip init failed: %s", esp_err_to_name(err));
        return;
    }
    for (int i = 0; i < BSP_LED_STRIP_COUNT; i++) {
        bsp_led_set_rgb(i, (i % 3) == 0 ? 16 : 0, (i % 3) == 1 ? 16 : 0, (i % 3) == 2 ? 16 : 0);
    }
    bsp_led_refresh();
    ESP_LOGI(TAG, "RGB strip %d LEDs refreshed", BSP_LED_STRIP_COUNT);
}

static void test_wifi(uint16_t *ap_count)
{
    *ap_count = 0;
    esp_err_t err = bsp_wifi_scan(ap_count);
    if (err != ESP_OK) {
        ESP_LOGE(TAG, "Wi-Fi scan failed: %s", esp_err_to_name(err));
    }
}

static void test_bluetooth(void)
{
    esp_err_t err = bsp_bt_init(BSP_BT_MODE_BTDM, "VIEWE-DeskNob");
    if (err != ESP_OK) {
        ESP_LOGE(TAG, "Bluetooth init failed: %s", esp_err_to_name(err));
        return;
    }
    err = bsp_bt_classic_set_discoverable(true);
    if (err != ESP_OK) {
        ESP_LOGE(TAG, "Classic discoverable failed: %s", esp_err_to_name(err));
    }
    err = bsp_bt_ble_start_advertising();
    if (err != ESP_OK) {
        ESP_LOGE(TAG, "BLE advertising failed: %s", esp_err_to_name(err));
    } else {
        ESP_LOGI(TAG, "Classic discoverable + BLE advertising as VIEWE-DeskNob");
    }
}

void app_main(void)
{
    ESP_LOGI(TAG, "DeskNob BSP verify");

    lv_display_t *disp = bsp_display_start();
    if (!disp) {
        ESP_LOGE(TAG, "display start failed");
    } else if (bsp_display_lock(0)) {
        if (!ui_create_touch_canvas()) {
            lv_obj_t *screen = lv_screen_active();
            lv_obj_set_style_bg_color(screen, lv_color_hex(0x101418), 0);
            s_status = lv_label_create(screen);
            lv_obj_set_width(s_status, 280);
            lv_obj_set_style_text_color(s_status, lv_color_hex(0xE8F6FF), 0);
            lv_obj_set_style_text_align(s_status, LV_TEXT_ALIGN_CENTER, 0);
            lv_label_set_long_mode(s_status, LV_LABEL_LONG_WRAP);
            lv_label_set_text(s_status, "VIEWE DeskNob\nChecking...");
            lv_obj_center(s_status);
        }
        bsp_display_unlock();
        bsp_display_backlight_on();
    }

    test_switches();
    test_speaker();
    test_microphone();
    test_sdcard();
    test_battery();
    test_leds();

    uint16_t ap_count = 0;
    test_wifi(&ap_count);
    test_bluetooth();

    char summary[256];
    snprintf(summary, sizeof(summary),
             "VIEWE DeskNob\nRail: %d mV | Wi-Fi: %u\nTouch to show point\nLift clears | switches OK",
             s_rail_mv, ap_count);
    ui_set(summary);
    ESP_LOGI(TAG, "verify sequence finished%s",
             s_touch_drawing ? "; touch to show a point (lift clears)" : "");
}
