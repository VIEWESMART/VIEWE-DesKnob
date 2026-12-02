# 08_bat — battery voltage / estimate

| [中文](README_CN.md) | [Back to examples](../README.md) |
| --- | --- |

## What it does

Shows a battery estimate UI: rail voltage (mV), estimated %, USB/battery state.  
On ESP32-S31 the percentage is an **estimate**, not a calibrated SoC.

## Prerequisites

- DeskNob + USB
- ESP-IDF ≥ 6.1 (recommended 6.2) — see [guide](../README.md)

## Build & flash

Open this folder → `esp32s31` → select port → Build / Flash / Monitor.

## Success criteria

Screen titled **Battery** updates with rail mV and USB / On battery state. No persistent `ADC failed`.

**PASS:** plausible mV readings; state changes when plugging/unplugging USB.

## Troubleshooting

| Symptom | Likely cause |
| --- | --- |
| `ADC failed` | ADC / power path issue |
| % stuck | Coarse estimate — judge by mV / USB state |
