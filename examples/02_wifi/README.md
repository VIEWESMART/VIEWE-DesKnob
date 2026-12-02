# 02_wifi — Wi-Fi scan

| [中文](README_CN.md) | [Back to examples](../README.md) |
| --- | --- |

## What it does

Starts Wi-Fi STA, scans nearby 2.4 GHz APs, prints SSID / channel / RSSI on the serial console.

## Prerequisites

- DeskNob + USB
- At least one nearby Wi-Fi AP preferred (password not required)
- ESP-IDF ≥ 6.1 (recommended 6.2) via EIM + VS Code — see [guide](../README.md)

## Build & flash

Open this folder → target `esp32s31` → select port → Build / Flash / Monitor.

## Success criteria

```text
I (...) wifi: found N AP(s), listing ...
I (...) wifi:  1  ch ...  ... dBm  <SSID>
I (...) wifi: scan done
```

**PASS:** `scan done` appears. `N` may be 0 (scan still works); nearby APs make `N≥1` a stronger check.

## Troubleshooting

| Symptom | Likely cause |
| --- | --- |
| Never reaches `scan done` | RF / boot issue |
| `found 0 AP(s)` | No 2.4 GHz APs nearby, or RF problem |
