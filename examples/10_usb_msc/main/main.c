/*
 * SPDX-FileCopyrightText: 2026 VIEWE
 * SPDX-License-Identifier: Apache-2.0
 *
 * USB 2.0 mass storage for the SD card. The card stays in the enclosure.
 * Dragging a file from the PC writes it onto the card. The card is not formatted.
 */

#include <stdio.h>

#include "bsp/esp-bsp.h"
#include "esp_err.h"
#include "esp_log.h"

static const char *TAG = "usb_msc";

LV_FONT_DECLARE(ui_font_usb_hint);

static lv_obj_t *s_state;
static lv_obj_t *s_detail;

static void show_status(const char *state, const char *detail, uint32_t color)
{
    if (!s_state || !bsp_display_lock(1000)) {
        return;
    }
    lv_label_set_text(s_state, state);
    lv_obj_set_style_text_color(s_state, lv_color_hex(color), 0);
    lv_label_set_text(s_detail, detail);
    bsp_display_unlock();
}

static void format_size(char *buf, size_t len, uint64_t bytes)
{
    const uint64_t gb = 1024ULL * 1024ULL * 1024ULL;
    if (bytes >= gb) {
        unsigned tenths = (unsigned)((bytes * 10ULL) / gb);
        snprintf(buf, len, "SD  %u.%u GB", tenths / 10, tenths % 10);
        return;
    }
    snprintf(buf, len, "SD  %u MB", (unsigned)(bytes / (1024ULL * 1024ULL)));
}

void app_main(void)
{
    lv_display_t *disp = bsp_display_start();
    if (disp && bsp_display_lock(0)) {
        lv_obj_t *screen = lv_screen_active();
        lv_obj_set_style_bg_color(screen, lv_color_hex(0x101418), 0);

        lv_obj_t *title = lv_label_create(screen);
        lv_label_set_text(title, "SD card");
        lv_obj_set_style_text_color(title, lv_color_hex(0xE8F6FF), 0);
        lv_obj_align(title, LV_ALIGN_TOP_MID, 0, 52);

        s_state = lv_label_create(screen);
        lv_obj_set_style_text_color(s_state, lv_color_hex(0xFFFFFF), 0);
        lv_label_set_text(s_state, "Starting");
        lv_obj_align(s_state, LV_ALIGN_CENTER, 0, -78);

        s_detail = lv_label_create(screen);
        lv_obj_set_width(s_detail, 260);
        lv_obj_set_style_text_align(s_detail, LV_TEXT_ALIGN_CENTER, 0);
        lv_obj_set_style_text_color(s_detail, lv_color_hex(0x9AD7FF), 0);
        lv_label_set_text(s_detail, "SD card");
        lv_obj_align(s_detail, LV_ALIGN_CENTER, 0, -48);

        lv_obj_t *cn = lv_label_create(screen);
        lv_obj_set_style_text_font(cn, &ui_font_usb_hint, 0);
        lv_obj_set_width(cn, 300);
        lv_obj_set_style_text_align(cn, LV_TEXT_ALIGN_CENTER, 0);
        lv_obj_set_style_text_color(cn, lv_color_hex(0xE8F6FF), 0);
        lv_label_set_text(cn, "翻转 USB 进行数据传输");
        lv_obj_align(cn, LV_ALIGN_CENTER, 0, 4);

        lv_obj_t *en = lv_label_create(screen);
        lv_obj_set_width(en, 240);
        lv_label_set_long_mode(en, LV_LABEL_LONG_WRAP);
        lv_obj_set_style_text_align(en, LV_TEXT_ALIGN_CENTER, 0);
        lv_obj_set_style_text_color(en, lv_color_hex(0x9AD7FF), 0);
        lv_label_set_text(en, "Flip the USB plug to transfer data");
        lv_obj_align(en, LV_ALIGN_CENTER, 0, 42);

        bsp_display_unlock();
        bsp_display_backlight_on();
    }

    uint64_t bytes = 0;
    esp_err_t err = bsp_usb_msc_sdcard_init(&bytes);
    if (err != ESP_OK) {
        ESP_LOGE(TAG, "SD USB disk init failed: %s", esp_err_to_name(err));
        const char *detail = esp_err_to_name(err);
        if (err == ESP_ERR_TIMEOUT || err == ESP_ERR_NOT_FOUND) {
            detail = "No SD card";
        }
        show_status("Failed", detail, 0xFF6B6B);
        return;
    }

    char size[32];
    format_size(size, sizeof(size), bytes);
    ESP_LOGI(TAG, "SD card ready for the PC: %s", size);
    show_status("Ready", size, 0x7DFFB3);
}
