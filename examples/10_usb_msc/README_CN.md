# 10_usb_msc — SD 卡当 USB 磁盘

| [English](README.md) | [返回示例总览](../README_CN.md) |
| --- | --- |

## 这个例子做什么

把板内 SD 卡通过 USB 枚举成电脑上的 U 盘（MSC）。  
屏上提示：**翻转 USB 进行数据传输**（DeskNob 数据线方向相关时需按提示操作）。

## 准备工作

- DeskNob + USB
- **已插入 SD 卡**（不会在本示例中格式化）
- 电脑能识别 Mass Storage
- ESP-IDF ≥ 6.1（推荐 6.2），见 [总览](../README_CN.md)

## 如何编译与烧录

打开本文件夹 → `esp32s31` → 选串口 → Build / Flash。  
若当前 USB 口同时用于烧录与 MSC，按屏上提示切换/翻转连接后再在电脑查看盘符。

## 如何判断成功

1. 屏幕显示 **Ready** 和 SD 容量（如 `SD  x.x GB`）。
2. 串口：`SD card ready for the PC: ...`
3. 电脑出现可读写的磁盘，拷贝文件成功。

**通过标准：** 屏 Ready + 电脑能访问卡内文件。

## 失败时先看

| 现象 | 可能原因 |
| --- | --- |
| 屏 **Failed** / `No SD card` | 未插卡或卡接触不良 |
| 电脑无盘符 | USB 模式/线序未切到数据口；驱动问题 |
| 烧录后又像串口设备 | 正常：JTAG/串口与 MSC 可能分时，按提示切换 |
