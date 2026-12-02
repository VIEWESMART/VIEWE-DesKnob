# 03_ble — BLE 广播

| [English](README.md) | [返回示例总览](../README_CN.md) |
| --- | --- |

## 这个例子做什么

初始化 BLE，并以名称 **`VIEWE-DeskNob`** 持续广播，方便手机蓝牙扫描验证。

## 准备工作

- DeskNob + USB
- 手机蓝牙扫描 App（系统蓝牙设置或 nRF Connect 等）
- ESP-IDF ≥ 6.1（推荐 6.2），见 [总览](../README_CN.md)

## 如何编译与烧录

打开本文件夹 → `esp32s31` → 选串口 → Build / Flash / Monitor。

## 如何判断成功

1. 串口日志：

```text
I (...) ble: BLE advertising as VIEWE-DeskNob
I (...) ble: Open a phone BLE scanner and look for that name
I (...) ble: still advertising
```

2. 手机打开 BLE 扫描，能发现设备名 **`VIEWE-DeskNob`**。

**通过标准：** 串口持续打印 `still advertising`，且手机能搜到该名称。

## 失败时先看

| 现象 | 可能原因 |
| --- | --- |
| 搜不到设备 | 手机蓝牙未开；距离过远；固件未跑到广播 |
| 名称不同 | 代码被改过；确认烧录的是本示例 |
