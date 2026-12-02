/*
 * SPDX-FileCopyrightText: 2026 VIEWE
 * SPDX-License-Identifier: Apache-2.0
 */

#include <stdlib.h>
#include <string.h>

#include "bsp/esp-bsp.h"
#include "esp_log.h"
#include "esp_wifi.h"

static const char *TAG = "wifi";

void app_main(void)
{
    ESP_ERROR_CHECK(bsp_wifi_init());

    wifi_scan_config_t scan = { 0 };
    ESP_ERROR_CHECK(esp_wifi_scan_start(&scan, true));

    uint16_t total = 0;
    ESP_ERROR_CHECK(esp_wifi_scan_get_ap_num(&total));
    uint16_t shown = total > 16 ? 16 : total;
    wifi_ap_record_t *records = calloc(shown ? shown : 1, sizeof(*records));
    ESP_ERROR_CHECK(records ? ESP_OK : ESP_ERR_NO_MEM);
    if (shown) {
        ESP_ERROR_CHECK(esp_wifi_scan_get_ap_records(&shown, records));
    }

    ESP_LOGI(TAG, "found %u AP(s), listing %u", total, shown);
    for (uint16_t i = 0; i < shown; i++) {
        char ssid[33] = { 0 };
        memcpy(ssid, records[i].ssid, sizeof(records[i].ssid));
        ESP_LOGI(TAG, "%2u  ch %-3u  %4d dBm  %s", i + 1, records[i].primary, records[i].rssi, ssid);
    }
    free(records);
    ESP_LOGI(TAG, "scan done");
}
