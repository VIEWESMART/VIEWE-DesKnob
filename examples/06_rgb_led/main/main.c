/*
 * SPDX-FileCopyrightText: 2026 VIEWE
 * SPDX-License-Identifier: Apache-2.0
 */

#include "bsp/esp-bsp.h"
#include "esp_log.h"
#include "freertos/FreeRTOS.h"
#include "freertos/task.h"

static const char *TAG = "rgb";

void app_main(void)
{
    ESP_ERROR_CHECK(bsp_led_strip_init());
    ESP_LOGI(TAG, "chase on %d LEDs, GPIO%d (shared with BOOT)", BSP_LED_STRIP_COUNT, BSP_LED_STRIP_IO);

    const uint8_t colors[][3] = {
        { 32, 0, 0 },
        { 0, 32, 0 },
        { 0, 0, 32 },
    };
    int step = 0;
    while (true) {
        const uint8_t *color = colors[(step / BSP_LED_STRIP_COUNT) % 3];
        int index = step % BSP_LED_STRIP_COUNT;
        ESP_ERROR_CHECK(bsp_led_clear());
        ESP_ERROR_CHECK(bsp_led_set_rgb(index, color[0], color[1], color[2]));
        ESP_ERROR_CHECK(bsp_led_refresh());
        step++;
        vTaskDelay(pdMS_TO_TICKS(120));
    }
}
