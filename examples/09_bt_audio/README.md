# 09_bt_audio — Classic Bluetooth speaker

| [中文](README_CN.md) | [Back to examples](../README.md) |
| --- | --- |

## What it does

Turns DeskNob into a classic Bluetooth speaker with a round player UI and ES8311 output. Pair a phone, play music; side switches change volume.

## Prerequisites

- DeskNob + USB
- Phone with classic Bluetooth A2DP
- ESP-IDF ≥ 6.1 (recommended 6.2) — see [guide](../README.md)

## Build & flash

Open this folder → `esp32s31` → select port → Build / Flash / Monitor.

Device name comes from `CONFIG_EXAMPLE_LOCAL_DEVICE_NAME` (printed in the log).

## Success criteria

```text
I (...) bt_audio: Pair phone to '<name>' and play music.
```

Phone pairs, music plays from the speaker, UI updates, volume keys work.

**PASS:** paired audio playback works.

## Troubleshooting

| Symptom | Likely cause |
| --- | --- |
| Not discoverable | BT not started / wrong firmware |
| Paired but silent | Volume 0 / PA / speaker; check ES8311 via `01_i2c_scan` |
| BLE only | Phone filtering non-audio devices |
