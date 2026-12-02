/*
 * SPDX-FileCopyrightText: 2026 VIEWE
 * SPDX-License-Identifier: Apache-2.0
 *
 * Classic Bluetooth speaker with the round-display player UI:
 * cover art, song, artist and the current lyric line.
 * Side switches change the volume.
 */

#include "app_bt.h"
#include "audio_sink_codec.h"
#include "bsp/esp-bsp.h"
#include "esp_log.h"
#include "ui_speaker.h"

static const char *TAG = "bt_audio";

static void on_switch(void *button, void *usr_data)
{
    (void)button;
    const char *name = (const char *)usr_data;
    int volume = audio_sink_codec_get_volume() + (name[1] == 'C' ? -5 : 5);
    audio_sink_codec_set_volume(volume);
    ESP_LOGI(TAG, "volume %d", audio_sink_codec_get_volume());
}

void app_main(void)
{
    ESP_ERROR_CHECK(ui_speaker_start(CONFIG_EXAMPLE_LOCAL_DEVICE_NAME));
    ESP_ERROR_CHECK(audio_sink_codec_init());
    audio_sink_codec_set_volume(CONFIG_EXAMPLE_SPEAKER_DEFAULT_VOLUME);

    button_handle_t buttons[BSP_BUTTON_NUM] = { 0 };
    ESP_ERROR_CHECK(bsp_iot_button_create(buttons, NULL, BSP_BUTTON_NUM));
    iot_button_register_cb(buttons[BSP_BUTTON_CCW], BUTTON_PRESS_DOWN, NULL, on_switch, "CCW");
    iot_button_register_cb(buttons[BSP_BUTTON_CW], BUTTON_PRESS_DOWN, NULL, on_switch, "CW");

    ESP_ERROR_CHECK(app_bt_start());
    ESP_LOGI(TAG, "Pair phone to '%s' and play music.", CONFIG_EXAMPLE_LOCAL_DEVICE_NAME);
}
