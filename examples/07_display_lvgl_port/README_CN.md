# 07_display_lvgl_port — 圆屏 LVGL + 触摸 + 侧键

| [English](README.md) | [返回示例总览](../README_CN.md) |
| --- | --- |

## 这个例子做什么

启动 GC9B72 圆屏与 CST826 触摸，显示 LVGL 圆弧 UI：

- 手指拖动圆弧可改数值
- 侧键 CCW / CW 减小 / 增大数值
- 触摸时底部显示坐标

## 准备工作

- DeskNob + USB（屏、触摸、侧键均为板载）
- ESP-IDF ≥ 6.1（推荐 6.2），见 [总览](../README_CN.md)

## 如何编译与烧录

打开本文件夹 → `esp32s31` → 选串口 → Build / Flash / Monitor。

## 如何判断成功

1. 屏幕亮起，标题 **LVGL port**，中间有圆弧控件。
2. 手指滑动圆弧，数值 / 方向文字变化；触摸坐标更新。
3. 拨侧键，数值 Left/Right 变化。
4. 串口有 `switches as encoder` 一类日志。

**通过标准：** 显示正常，触摸与两侧键都能改 UI。

## 失败时先看

| 现象 | 可能原因 |
| --- | --- |
| 黑屏 | 背光/显示初始化失败；先跑 `verify` 或查串口 |
| 有图无触摸 | 触摸 I2C；先跑 `01_i2c_scan` 确认 `0x15` |
| 侧键无效 | 确认本固件；对照 `05_switches` |
