/*
 * SPDX-FileCopyrightText: 2026 VIEWE
 * SPDX-License-Identifier: Apache-2.0
 */

#include <dirent.h>
#include <stdio.h>
#include <string.h>
#include <unistd.h>

#include "bsp/esp-bsp.h"
#include "esp_log.h"

static const char *TAG = "sd";
static const char *PATH = BSP_SD_MOUNT_POINT "/viewe_test.txt";

void app_main(void)
{
    esp_err_t err = bsp_sdcard_mount();
    if (err != ESP_OK) {
        ESP_LOGE(TAG, "mount failed: %s", esp_err_to_name(err));
        ESP_LOGE(TAG, "insert a FAT card and reset");
        return;
    }
    ESP_LOGI(TAG, "mounted at %s", BSP_SD_MOUNT_POINT);

    DIR *dir = opendir(BSP_SD_MOUNT_POINT);
    if (dir) {
        struct dirent *entry;
        while ((entry = readdir(dir)) != NULL) {
            ESP_LOGI(TAG, "  %s", entry->d_name);
        }
        closedir(dir);
    }

    FILE *file = fopen(PATH, "w");
    if (!file) {
        ESP_LOGE(TAG, "write open failed");
        bsp_sdcard_unmount();
        return;
    }
    fputs("DeskNob SD ok\n", file);
    fclose(file);

    char buf[32] = { 0 };
    file = fopen(PATH, "r");
    if (!file || !fgets(buf, sizeof(buf), file)) {
        ESP_LOGE(TAG, "read back failed");
        if (file) {
            fclose(file);
        }
        bsp_sdcard_unmount();
        return;
    }
    fclose(file);
    unlink(PATH);
    ESP_LOGI(TAG, "read back: %s", buf);
    ESP_ERROR_CHECK(bsp_sdcard_unmount());
    ESP_LOGI(TAG, "SD read/write passed");
}
