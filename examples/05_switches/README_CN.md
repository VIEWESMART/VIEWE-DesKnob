# 05_switches — 侧键 + LED

| [English](README.md) | [返回示例总览](../README_CN.md) |
| --- | --- |

## 这个例子做什么

注册左右侧键（CCW=GPIO3，CW=GPIO2）：

- 拨 **CCW** → RGB 灯变红
- 拨 **CW** → RGB 灯变绿

## 准备工作

- DeskNob + USB（侧键为板上自带）
- ESP-IDF ≥ 6.1（推荐 6.2），见 [总览](../README_CN.md)

## 如何编译与烧录

打开本文件夹 → `esp32s31` → 选串口 → Build / Flash / Monitor。

## 如何判断成功

1. 串口：

```text
I (...) switches: toggle either side switch. CCW lights red, CW lights green
I (...) switches: N switches ready
```

2. 拨动侧键时日志出现 `switch CCW GPIO3` / `switch CW GPIO2`，灯环颜色对应变化。

**通过标准：** 两侧键都能触发日志，且红/绿灯可见。

## 失败时先看

| 现象 | 可能原因 |
| --- | --- |
| 无按键日志 | 未正确初始化；确认烧录本示例 |
| 有日志但灯不亮 | LED 供电/灯珠问题；先跑 `06_rgb_led` |
