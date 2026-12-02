# 06_rgb_led — RGB LED chase

| [中文](README_CN.md) | [Back to examples](../README.md) |
| --- | --- |

## What it does

Drives 12× WS2812 on GPIO61 with a red → green → blue chase pattern.

## Prerequisites

- DeskNob + USB
- ESP-IDF ≥ 6.1 (recommended 6.2) — see [guide](../README.md)

## Build & flash

Open this folder → `esp32s31` → select port → Build / Flash / Monitor.

## Success criteria

```text
I (...) rgb: chase on 12 LEDs, GPIO61 (shared with BOOT)
```

You should see a moving colored LED on the ring.

**PASS:** continuous chase without reboot.

## Troubleshooting

| Symptom | Likely cause |
| --- | --- |
| All off | Power / LED wiring |
| Stops after a flash | Crash — check serial backtrace |
