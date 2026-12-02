/*
 * SPDX-FileCopyrightText: 2026 VIEWE
 * SPDX-License-Identifier: Apache-2.0
 *
 * Board-specific LCD / touch factories for VIEWE DeskNob (GC9B72 + CST826).
 */

#include <string.h>

#include "esp_err.h"
#include "esp_lcd_gc9b72.h"
#include "esp_lcd_touch_cst826.h"
#include "esp_log.h"

static const char *TAG = "VIEWE_DESKNOB_SETUP_DEVICE";

static const gc9b72_vendor_config_t s_gc9b72_vendor = {
    .init_cmds = NULL,
    .init_cmds_size = 0,
    .flags = {
        .use_qspi_interface = 1,
    },
};

esp_err_t lcd_panel_factory_entry_t(esp_lcd_panel_io_handle_t io,
                                    const esp_lcd_panel_dev_config_t *panel_dev_config,
                                    esp_lcd_panel_handle_t *ret_panel)
{
    esp_lcd_panel_dev_config_t panel_dev_cfg = {0};
    memcpy(&panel_dev_cfg, panel_dev_config, sizeof(esp_lcd_panel_dev_config_t));
    panel_dev_cfg.vendor_config = (void *)&s_gc9b72_vendor;

    esp_err_t ret = esp_lcd_new_panel_gc9b72(io, &panel_dev_cfg, ret_panel);
    if (ret != ESP_OK) {
        ESP_LOGE(TAG, "New GC9B72 panel failed: %s", esp_err_to_name(ret));
        return ret;
    }
    return ESP_OK;
}

esp_err_t lcd_touch_factory_entry_t(esp_lcd_panel_io_handle_t io,
                                    const esp_lcd_touch_config_t *touch_dev_config,
                                    esp_lcd_touch_handle_t *ret_touch)
{
    esp_lcd_touch_config_t touch_cfg = {0};
    memcpy(&touch_cfg, touch_dev_config, sizeof(esp_lcd_touch_config_t));

    esp_err_t ret = esp_lcd_touch_new_i2c_cst826(io, &touch_cfg, ret_touch);
    if (ret != ESP_OK) {
        ESP_LOGE(TAG, "Failed to create CST826 touch driver: %s", esp_err_to_name(ret));
        return ret;
    }
    return ESP_OK;
}
