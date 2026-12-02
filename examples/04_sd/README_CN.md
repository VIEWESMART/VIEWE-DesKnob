# 04_sd — SD 卡读写

| [English](README.md) | [返回示例总览](../README_CN.md) |
| --- | --- |

## 这个例子做什么

挂载板载 SDMMC 卡，列目录，写入再读回测试文件，最后卸载。

## 准备工作

- DeskNob + USB
- **已插入 FAT 格式 TF/SD 卡**（必须）
- ESP-IDF ≥ 6.1（推荐 6.2），见 [总览](../README_CN.md)

## 如何编译与烧录

打开本文件夹 → `esp32s31` → 选串口 → Build / Flash / Monitor。

## 如何判断成功

```text
I (...) sd: mounted at /sdcard
I (...) sd:   ...
I (...) sd: read back: DeskNob SD ok
I (...) sd: SD read/write passed
```

**通过标准：** 出现 `SD read/write passed`。

## 失败时先看

| 现象 | 可能原因 |
| --- | --- |
| `mount failed` / `insert a FAT card` | 未插卡、卡未格式化 FAT、接触不良 |
| `write open failed` | 卡只读或文件系统损坏 |
