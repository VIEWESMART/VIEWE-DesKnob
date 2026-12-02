# 01_i2c_scan — I2C bus scan

| [中文](README_CN.md) | [Back to examples](../README.md) |
| --- | --- |

## What it does

Scans two I2C buses to confirm on-board devices:

- **Codec bus** SCL=35 / SDA=40 → expect `0x18` **ES8311**
- **Touch bus** SCL=9 / SDA=10 → expect `0x15` **CST826**

Good first power-on connectivity check.

## Prerequisites

- DeskNob + USB
- **ESP-IDF ≥ 6.1 (recommended 6.2)** installed via **EIM**, selected in VS Code  
  See the [examples guide](../README.md).

## Build & flash (VS Code)

1. **File → Open Folder** → this `01_i2c_scan` folder
2. Set target: `esp32s31`
3. Select the serial port
4. **Build / Flash / Monitor**

Details: [examples README §3](../README.md).

## Success criteria

Serial monitor @ 115200 after reset should show:

```text
I (...) i2c_scan:   0x18  ES8311
I (...) i2c_scan:   0x15  CST826
I (...) i2c_scan: done, codec bus 1 device(s), touch bus 1 device(s)
```

**PASS:** both addresses found; `done` printed; no reboot loop.

## Troubleshooting

| Symptom | Likely cause |
| --- | --- |
| `no device` | Hardware / power / wrong board |
| Only one bus answers | Open line or missing part on that bus |
| Component fetch fails | Registry / network; retry `viewesmart/viewe_desknob` |
