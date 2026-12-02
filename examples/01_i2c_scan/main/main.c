/*
 * SPDX-FileCopyrightText: 2026 VIEWE
 * SPDX-License-Identifier: Apache-2.0
 */

#include "bsp/esp-bsp.h"
#include "esp_log.h"

static const char *TAG = "i2c_scan";

static const char *device_name(uint16_t addr)
{
    if (addr == 0x15) {
        return "CST826";
    }
    if (addr == 0x18) {
        return "ES8311";
    }
    return "unknown";
}

static int scan_bus(const char *name, i2c_master_bus_handle_t bus)
{
    int found = 0;
    ESP_LOGI(TAG, "Scanning %s", name);
    for (uint16_t addr = 0x08; addr < 0x78; addr++) {
        if (i2c_master_probe(bus, addr, 20) == ESP_OK) {
            ESP_LOGI(TAG, "  0x%02X  %s", addr, device_name(addr));
            found++;
        }
    }
    if (found == 0) {
        ESP_LOGW(TAG, "  no device");
    }
    return found;
}

void app_main(void)
{
    ESP_ERROR_CHECK(bsp_i2c_init());
    int codec = scan_bus("codec SCL=35 SDA=40", bsp_i2c_get_handle());

    const i2c_master_bus_config_t touch_cfg = {
        .clk_source = I2C_CLK_SRC_DEFAULT,
        .i2c_port = BSP_TOUCH_I2C_NUM,
        .scl_io_num = BSP_TOUCH_I2C_SCL,
        .sda_io_num = BSP_TOUCH_I2C_SDA,
        .glitch_ignore_cnt = 7,
        .flags.enable_internal_pullup = true,
    };
    i2c_master_bus_handle_t touch = NULL;
    ESP_ERROR_CHECK(i2c_new_master_bus(&touch_cfg, &touch));
    int touch_n = scan_bus("touch SCL=9 SDA=10", touch);
    ESP_ERROR_CHECK(i2c_del_master_bus(touch));

    ESP_LOGI(TAG, "done, codec bus %d device(s), touch bus %d device(s)", codec, touch_n);
    ESP_LOGI(TAG, "expect ES8311 at 0x18 and CST826 at 0x15");
}
