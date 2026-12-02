# VIEWE DeskNob Examples (Beginner Guide)

| [中文](README_CN.md) |
| --- |

Official examples for **VIEWE DeskNob** (ESP32-S31 + 2.1" 360×360 round display).  
Start with `01` → `10`, then run `verify` for a full BSP self-check. `11_brookesia` is a full desktop system and needs extra steps.

The DeskNob **BSP is still under active improvement**. Suggestions and contributions are very welcome.  
`11_brookesia` is a **Brookesia-based port** that is **still being updated**; APIs and UX may change between releases.

---

## 1. What you need

| Item | Notes |
| --- | --- |
| Hardware | VIEWE DeskNob board + USB cable |
| PC | Windows / macOS / Linux |
| Software | Visual Studio Code + Espressif **ESP-IDF** extension |
| IDF version | **ESP-IDF ≥ 6.1**, recommended **6.2.x** (must support target `esp32s31`) |
| Network | First build downloads `viewesmart/viewe_desknob` from the [ESP Component Registry](https://components.espressif.com) |

> `esp32s31` is still a **preview** target. Use `--preview` on the CLI; in VS Code just select `esp32s31`.

---

## 2. Install the toolchain (recommended: EIM + VS Code)

### 2.1 Install VS Code and the ESP-IDF extension

1. Install [Visual Studio Code](https://code.visualstudio.com/).
2. Open Extensions (`Ctrl+Shift+X`), search for **Espressif IDF**, install it.
3. Open the Command Palette with `F1` / `Ctrl+Shift+P`.

### 2.2 Install ESP-IDF with EIM (GUI)

1. Run: **`ESP-IDF: Open ESP-IDF Installation Manager`**
2. The extension downloads and launches **EIM** (Espressif Installation Manager).
3. In EIM:
   - Choose **ESP-IDF 6.2.x** (or any ≥ 6.1 build that includes `esp32s31`)
   - In mainland China, prefer the **Espressif download server**
4. Wait for the install to finish (large download).

You can also install EIM from the [EIM download page](https://dl.espressif.com/dl/eim/) and let VS Code discover it.

Docs:

- [Get Started with ESP-IDF](https://docs.espressif.com/projects/esp-idf/en/latest/esp32/get-started/index.html)
- [VS Code extension installation](https://docs.espressif.com/projects/vscode-esp-idf-extension/en/latest/installation.html)

### 2.3 Select the installed IDF in VS Code

1. Run **`ESP-IDF: Select Current ESP-IDF Version`**
2. Pick the EIM-installed version.
3. Optionally run **`ESP-IDF: Doctor Command`** and fix any red errors.

---

## 3. Build / flash / monitor in the VS Code UI

Example below uses `01_i2c_scan`. Other folders work the same way.

### 3.1 Open the project

1. **File → Open Folder**
2. Open one example folder, e.g.  
   `...\examples\viewe_desknob\examples\01_i2c_scan`  
   (Open the **example folder itself**, not only a parent directory.)

### 3.2 Set the chip target

1. Status bar / Command Palette: **`ESP-IDF: Set Espressif Device Target`**
2. Choose **`esp32s31`**
3. The first run creates `sdkconfig` and fetches components (can take a while).

### 3.3 Select the serial port

1. Plug in DeskNob over USB.
2. Status bar or **`ESP-IDF: Select Port to Use`**

### 3.4 Build, flash, monitor

| Action | Command / UI |
| --- | --- |
| Build | `ESP-IDF: Build your project` |
| Flash | `ESP-IDF: Flash your project` |
| Monitor | `ESP-IDF: Monitor your device` |
| All-in-one | `ESP-IDF: Build, Flash and Monitor` |

Monitor baud rate is usually **115200**. Quit monitor with `Ctrl+]`.

### 3.5 Optional CLI

```bat
cd 01_i2c_scan
idf.py --preview set-target esp32s31
idf.py --preview build
idf.py --preview -p COMx flash monitor
```

---

## 4. How to tell it worked

Each example has its own `README.md` with:

- What it does
- Extra hardware / phone requirements
- Exact log / screen / behavior for **PASS**

Quick checklist:

1. Build ends with `Project build complete`
2. Flash verifies hashes / shows `Done`
3. Serial shows app logs without reboot loops
4. Match the example’s success criteria

---

## 5. Example index

| Folder | Purpose | PASS when |
| --- | --- | --- |
| [01_i2c_scan](01_i2c_scan/README.md) | I2C scan | Finds `0x18 ES8311` and `0x15 CST826` |
| [02_wifi](02_wifi/README.md) | Wi-Fi scan | Lists APs, prints `scan done` |
| [03_ble](03_ble/README.md) | BLE advertising | Phone sees `VIEWE-DeskNob` |
| [04_sd](04_sd/README.md) | SD card R/W | Log `SD read/write passed` |
| [05_switches](05_switches/README.md) | Side switches | LEDs turn red / green |
| [06_rgb_led](06_rgb_led/README.md) | RGB ring | 12 LEDs chase colors |
| [07_display_lvgl_port](07_display_lvgl_port/README.md) | Display + touch + keys | Round UI reacts to touch / switches |
| [08_bat](08_bat/README.md) | Battery estimate | Screen shows mV / % |
| [09_bt_audio](09_bt_audio/README.md) | Classic BT speaker | Phone pairs and plays audio |
| [10_usb_msc](10_usb_msc/README.md) | SD as USB disk | PC mounts the drive; screen shows Ready |
| [verify](verify/README.md) | Full BSP check | Self-tests pass; touch draws a dot |
| [11_brookesia](11_brookesia/README.md) | Brookesia port (WIP / actively updated) | Watch face / app list boots |

BSP docs: [`../README.md`](../README.md).

---

## 6. FAQ

**No `esp32s31` in the target list?**  
Install IDF ≥ 6.1 (prefer 6.2) with EIM and select that version in the extension.

**Component download fails?**  
Check network / registry access. Dependency is `viewesmart/viewe_desknob` in `main/idf_component.yml`.

**Flash fails / no COM port?**  
Try another cable/port; close other monitors; check USB-Serial/JTAG drivers.

**Garbled monitor text?**  
Use 115200 baud and reset the board.

**Why is `11_brookesia` different?**  
It does not use the BSP package path; it needs `gen-bmgr-config` and often a `littlefs_data` flash. See its README.

---

## 7. License

See SPDX headers in each source file (typically Apache-2.0).
