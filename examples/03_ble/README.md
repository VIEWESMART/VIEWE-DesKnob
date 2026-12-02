# 03_ble — BLE advertising

| [中文](README_CN.md) | [Back to examples](../README.md) |
| --- | --- |

## What it does

Starts BLE advertising as **`VIEWE-DeskNob`** so a phone scanner can discover the board.

## Prerequisites

- DeskNob + USB
- Phone BLE scanner (system Bluetooth or nRF Connect, etc.)
- ESP-IDF ≥ 6.1 (recommended 6.2) — see [guide](../README.md)

## Build & flash

Open this folder → `esp32s31` → select port → Build / Flash / Monitor.

## Success criteria

Serial:

```text
I (...) ble: BLE advertising as VIEWE-DeskNob
I (...) ble: still advertising
```

Phone BLE scan finds **`VIEWE-DeskNob`**.

**PASS:** both serial keep-alive logs and phone discovery.

## Troubleshooting

| Symptom | Likely cause |
| --- | --- |
| Not visible | Phone BT off / too far / app not advertising |
| Wrong name | Different firmware flashed |
