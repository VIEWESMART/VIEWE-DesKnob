/*
 * SPDX-FileCopyrightText: 2026 VIEWE
 * SPDX-License-Identifier: Apache-2.0
 */

#include "bsp/esp-bsp.h"
#include "esp_log.h"
#include "freertos/FreeRTOS.h"
#include "freertos/task.h"

static const char *TAG = "ble";

void app_main(void)
{
    ESP_ERROR_CHECK(bsp_bt_init(BSP_BT_MODE_BLE, "VIEWE-DeskNob"));
    ESP_ERROR_CHECK(bsp_bt_ble_start_advertising());
    ESP_LOGI(TAG, "BLE advertising as VIEWE-DeskNob");
    ESP_LOGI(TAG, "Open a phone BLE scanner and look for that name");
    while (true) {
        vTaskDelay(pdMS_TO_TICKS(5000));
        ESP_LOGI(TAG, "still advertising");
    }
}
