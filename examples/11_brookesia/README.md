# 11_brookesia — Brookesia round watch UI

| [中文](README_CN.md) | [Back to examples](../README.md) |
| --- | --- |

This project is a **Brookesia-based port** of Espressif **ESP-Brookesia (System Super)** for DeskNob. It boots a **native round watch shell** (watch face + app list), not the default rectangular Brookesia desktop.

**Still under active development:** round layouts, app adaptation, assets, and stability keep improving. Feedback is welcome. Treat the current repo and this README as the source of truth—behavior may change in later updates.

| Item | DeskNob |
| --- | --- |
| MCU | ESP32-S31, 16 MB flash, Octal PSRAM 200 MHz |
| Display | GC9B72 QSPI **360×360** RGB565, backlight GPIO7 |
| Touch | CST826 (SCL=9 SDA=10, RST=8 INT=11) |
| Audio | ES8311 + PA GPIO47, **no MCLK** |
| SD | SDMMC 4-bit |

> This project does **not** depend on the `viewesmart/viewe_desknob` BSP package, but pins match the BSP.  
> Board files live under `components/brookesia_hal_boards/boards/viewesmart/viewe_desknob/`.  
> LCD/touch come from the Registry: `viewesmart/esp_lcd_gc9b72`, `viewesmart/esp_lcd_touch_cst826`.

For simple hardware bring-up, use `01`–`10` or `verify` first.

---

## Requirements

- **ESP-IDF ≥ 6.1, recommended 6.2.x**, target **`esp32s31` (preview)**
- Install IDF with **EIM**, build with the **VS Code ESP-IDF extension** — see the [examples guide](../README.md)
- Component Registry access

---

## Build in VS Code (beginner path)

1. Install IDF via EIM and run **Select Current ESP-IDF Version** ([guide](../README.md)).
2. **Open Folder** on this `11_brookesia` directory.
3. Set target: `esp32s31`.
4. **Generate board code first** in an ESP-IDF terminal:

```bat
idf.py --preview gen-bmgr-config -b viewe_desknob
```

5. Build → Flash → Monitor.
6. If you changed littlefs / round layouts, also flash the **`littlefs_data`** partition.

---

## CLI / scripts (optional)

```bat
copy idf_env.local.bat.example idf_env.local.bat
REM set IDF_PATH and IDF_TOOLS_PATH

full_rebuild.bat
full_rebuild.bat COMx
```

Or:

```bat
idf_run.bat --preview set-target esp32s31
idf_run.bat --preview gen-bmgr-config -b viewe_desknob
idf_run.bat --preview build
flash.bat COMx
```

---

## Success criteria

1. After reset, the round **watch face** appears (not a black reboot loop).
2. Tap / swipe / side switches open the **app list**.
3. Settings / Wi-Fi and back navigation work.
4. Serial does not show a continuous crash loop.

**PASS:** stable watch face + app list navigation with touch and switches.

---

## Important notes

1. Always run `gen-bmgr-config -b viewe_desknob` first.
2. Keep `CONFIG_LV_COLOR_DEPTH_16=y` for GC9B72 RGB565.
3. Re-flash **`littlefs_data`** after layout/font/asset changes.
4. littlefs is small (~5 MB); too many preinstalled apps can cause white-screen / no-space errors.
5. Rectangular layouts are clipped by the round bezel; use `round360` variants.

### Apps

- **Preinstalled**: see `littlefs/apps` (Settings / Files / App Store / AI Chat / Music / Calculator, …)
- **Optional BPKs**: Camera / AVI / games / Clock / Weather via App Store → Local

See `project_patches/` for round-layout details.
