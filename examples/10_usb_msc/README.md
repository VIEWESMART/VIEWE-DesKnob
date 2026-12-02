# 10_usb_msc — SD card as USB disk

| [中文](README_CN.md) | [Back to examples](../README.md) |
| --- | --- |

## What it does

Exposes the on-board SD card to the PC as a USB Mass Storage device.  
The UI asks you to **flip the USB plug** when needed for data transfer.

## Prerequisites

- DeskNob + USB
- **SD card inserted** (this example does not format it)
- PC that supports USB MSC
- ESP-IDF ≥ 6.1 (recommended 6.2) — see [guide](../README.md)

## Build & flash

Open this folder → `esp32s31` → select port → Build / Flash.  
Follow the on-screen USB tip if the same connector is shared with the console.

## Success criteria

- Screen shows **Ready** and SD size
- Log: `SD card ready for the PC: ...`
- PC mounts a readable/writable volume

**PASS:** PC can copy files to/from the card.

## Troubleshooting

| Symptom | Likely cause |
| --- | --- |
| **Failed** / No SD | Card missing or poor contact |
| No drive letter | Wrong USB orientation / host driver |
| Only serial after flash | Normal sharing with USB-Serial/JTAG — flip/reconnect as prompted |
