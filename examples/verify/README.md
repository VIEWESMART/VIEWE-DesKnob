# verify — full BSP self-check

| [中文](README_CN.md) | [Back to examples](../README.md) |
| --- | --- |

## What it does

Exercises DeskNob BSP modules in sequence and shows results on the round display.  
When finished, touch draws a single cyan dot with coordinates; lift clears it.

Use this after assembling a board or before shipping.

## Prerequisites

- DeskNob + USB
- Optional: SD card for storage checks
- ESP-IDF ≥ 6.1 (recommended 6.2) — see [guide](../README.md)
- Registry dependency: `viewesmart/viewe_desknob`

## Build & flash

Open this `verify` folder → target `esp32s31` → select port → Build / Flash / Monitor.

## Success criteria

- On-screen module results finish and touch mode starts
- Serial `verify` logs; touch prints coordinates
- Press shows a cyan dot; release clears it

**PASS:** critical checks OK (or acceptable skips per UI), touch drawing works, no reboot loop.

## Troubleshooting

| Symptom | Likely cause |
| --- | --- |
| One step fails | Debug with matching `01`–`10` example |
| No touch dot | Confirm CST826 via `01_i2c_scan` |
| Black screen | Display init — check serial boot log |
