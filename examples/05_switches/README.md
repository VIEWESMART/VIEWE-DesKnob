# 05_switches — side switches + LED

| [中文](README_CN.md) | [Back to examples](../README.md) |
| --- | --- |

## What it does

Registers the side switches (CCW=GPIO3, CW=GPIO2):

- **CCW** → RGB LED red
- **CW** → RGB LED green

## Prerequisites

- DeskNob + USB
- ESP-IDF ≥ 6.1 (recommended 6.2) — see [guide](../README.md)

## Build & flash

Open this folder → `esp32s31` → select port → Build / Flash / Monitor.

## Success criteria

Serial shows switches ready; toggling prints `switch CCW GPIO3` / `switch CW GPIO2` and the ring lights red / green.

**PASS:** both switches change the LED color as described.

## Troubleshooting

| Symptom | Likely cause |
| --- | --- |
| No key logs | Wrong firmware |
| Logs but no light | LED path issue; try `06_rgb_led` |
