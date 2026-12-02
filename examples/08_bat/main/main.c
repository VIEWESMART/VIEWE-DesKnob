/*
 * SPDX-FileCopyrightText: 2026 VIEWE
 * SPDX-License-Identifier: Apache-2.0
 *
 * Shows the BSP battery estimate and the ESP32-S31 ADC calibration limit.
 */

#include "bsp/esp-bsp.h"

static lv_obj_t *s_mv;
static lv_obj_t *s_pct;
static lv_obj_t *s_state;
static lv_obj_t *s_bar;
static lv_obj_t *s_hint;

static void bat_timer(lv_timer_t *timer)
{
    (void)timer;
    int mv = 0;
    int pct = -1;
    bool usb = false;

    if (bsp_battery_get_voltage_mv(&mv) != ESP_OK ||
            bsp_battery_get_level(&pct, &usb) != ESP_OK) {
        lv_label_set_text(s_mv, "ADC failed");
        return;
    }

    if (pct < 0) {
        lv_label_set_text(s_pct, "Est. --%");
        lv_bar_set_value(s_bar, 0, LV_ANIM_OFF);
    } else if (usb) {
        lv_label_set_text_fmt(s_pct, "Chg ~%d%%", pct);
        lv_bar_set_value(s_bar, pct, LV_ANIM_OFF);
    } else {
        lv_label_set_text_fmt(s_pct, "Est. %d%%", pct);
        lv_bar_set_value(s_bar, pct, LV_ANIM_OFF);
    }

    if (usb) {
        lv_label_set_text(s_state, "USB / charging");
        lv_label_set_text_fmt(s_mv, "Rail %d mV", mv);
    } else {
        lv_label_set_text(s_state, "On battery");
        lv_label_set_text_fmt(s_mv, "Rail %d mV", mv);
    }

    if (!bsp_battery_adc_calibrated()) {
        if (usb) {
            lv_label_set_text(s_hint,
                              "Estimate only, not real SoC\n"
                              "Charge ~+1% / 2 min\n"
                              "ESP32-S31: no ADC cal");
        } else {
            lv_label_set_text(s_hint,
                              "Estimate only, not real SoC\n"
                              "ESP32-S31: no ADC cal\n"
                              "Senses VCC_OUT, not cell");
        }
    } else {
        lv_label_set_text(s_hint, "ADC calibrated");
    }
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
    lv_label_set_text(title, "Battery");
    lv_obj_set_style_text_color(title, lv_color_hex(0xE8F6FF), 0);
    lv_obj_align(title, LV_ALIGN_TOP_MID, 0, 48);

    s_pct = lv_label_create(screen);
    lv_obj_set_style_text_color(s_pct, lv_color_hex(0xFFFFFF), 0);
    lv_label_set_text(s_pct, "Est. --%");
    lv_obj_align(s_pct, LV_ALIGN_CENTER, 0, -56);

    s_state = lv_label_create(screen);
    lv_obj_set_style_text_color(s_state, lv_color_hex(0x9AD7FF), 0);
    lv_label_set_text(s_state, "Reading");
    lv_obj_align(s_state, LV_ALIGN_CENTER, 0, -28);

    s_mv = lv_label_create(screen);
    lv_obj_set_style_text_color(s_mv, lv_color_hex(0x88A0B0), 0);
    lv_label_set_text(s_mv, "Rail -- mV");
    lv_obj_align(s_mv, LV_ALIGN_CENTER, 0, -4);

    s_bar = lv_bar_create(screen);
    lv_obj_set_size(s_bar, 200, 14);
    lv_bar_set_range(s_bar, 0, 100);
    lv_obj_align(s_bar, LV_ALIGN_CENTER, 0, 28);

    s_hint = lv_label_create(screen);
    lv_obj_set_width(s_hint, 280);
    lv_obj_set_style_text_align(s_hint, LV_TEXT_ALIGN_CENTER, 0);
    lv_obj_set_style_text_color(s_hint, lv_color_hex(0xFFB74D), 0);
    lv_label_set_long_mode(s_hint, LV_LABEL_LONG_WRAP);
    lv_label_set_text(s_hint, "Checking ADC...");
    lv_obj_align(s_hint, LV_ALIGN_BOTTOM_MID, 0, -40);

    lv_timer_create(bat_timer, 1000, NULL);
    bat_timer(NULL);
    bsp_display_unlock();
    bsp_display_backlight_on();
}
