# 04_sd — SD card read/write

| [中文](README_CN.md) | [Back to examples](../README.md) |
| --- | --- |

## What it does

Mounts the SDMMC card, lists files, writes and reads back a test file, then unmounts.

## Prerequisites

- DeskNob + USB
- **FAT-formatted microSD inserted** (required)
- ESP-IDF ≥ 6.1 (recommended 6.2) — see [guide](../README.md)

## Build & flash

Open this folder → `esp32s31` → select port → Build / Flash / Monitor.

## Success criteria

```text
I (...) sd: mounted at /sdcard
I (...) sd: read back: DeskNob SD ok
I (...) sd: SD read/write passed
```

**PASS:** `SD read/write passed`.

## Troubleshooting

| Symptom | Likely cause |
| --- | --- |
| `mount failed` | No card / not FAT / poor contact |
| Write/read failed | Read-only card or corrupted FS |
