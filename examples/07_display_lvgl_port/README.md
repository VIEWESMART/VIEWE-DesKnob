# 07_display_lvgl_port — LVGL + touch + switches

| [中文](README_CN.md) | [Back to examples](../README.md) |
| --- | --- |

## What it does

Starts the GC9B72 display and CST826 touch with an LVGL arc UI:

- Drag the arc to change the value
- Side switches CCW / CW decrease / increase the value
- Touch shows coordinates

## Prerequisites

- DeskNob + USB
- ESP-IDF ≥ 6.1 (recommended 6.2) — see [guide](../README.md)

## Build & flash

Open this folder → `esp32s31` → select port → Build / Flash / Monitor.

## Success criteria

- Screen shows **LVGL port** and a working arc
- Touch and both side switches update the UI
- Serial mentions switches as encoder

**PASS:** display + touch + both switches work.

## Troubleshooting

| Symptom | Likely cause |
| --- | --- |
| Black screen | Display init; check serial / run `verify` |
| No touch | Touch I2C; confirm `0x15` with `01_i2c_scan` |
| Switches dead | Wrong firmware; try `05_switches` |
