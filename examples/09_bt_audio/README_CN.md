# 09_bt_audio — 经典蓝牙音箱

| [English](README.md) | [返回示例总览](../README_CN.md) |
| --- | --- |

## 这个例子做什么

把 DeskNob 变成经典蓝牙扬声器：圆屏播放器界面 + ES8311 喇叭输出。  
手机配对后播放音乐；侧键调节音量。

## 准备工作

- DeskNob + USB（建议接好喇叭通路/确认 PA）
- 支持经典蓝牙 A2DP 的手机
- ESP-IDF ≥ 6.1（推荐 6.2），见 [总览](../README_CN.md)

## 如何编译与烧录

打开本文件夹 → `esp32s31` → 选串口 → Build / Flash / Monitor。

默认蓝牙名由 `sdkconfig` / Kconfig 中的 `CONFIG_EXAMPLE_LOCAL_DEVICE_NAME` 决定（串口日志会打印）。

## 如何判断成功

1. 串口类似：

```text
I (...) bt_audio: Pair phone to '<name>' and play music.
```

2. 手机蓝牙列表能发现并配对该名称。
3. 播放音乐时喇叭有声音，屏上 UI 更新；侧键可改音量（串口有 `volume`）。

**通过标准：** 配对成功且能连续出声。

## 失败时先看

| 现象 | 可能原因 |
| --- | --- |
| 搜不到设备 | 经典蓝牙未开；确认本固件已启动 BT |
| 已配对无声 | 音量为 0；PA/喇叭；先确认 `01` 中 ES8311 在线 |
| 只有 BLE 无经典蓝牙 | 手机过滤了音频设备类型 |
