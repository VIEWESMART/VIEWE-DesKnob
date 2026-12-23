# 08_bat — 电池电压 / 电量估算

| [English](README.md) | [返回示例总览](../README_CN.md) |
| --- | --- |

## 这个例子做什么

在圆屏上显示电池相关估算：轨道电压（mV）、估算百分比、USB/电池状态。  
说明：若使用电池 ADC 采样，需使用已包含 ESP32-S31 线性校准与通道校准 API 的 ESP-IDF 版本。界面上的百分比是**估算**，不是精确 SoC。

## 准备工作

- DeskNob + USB（USB 供电时会显示 charging / USB 状态）
- ESP-IDF ≥ 6.1（推荐 6.2），见 [总览](../README_CN.md)

## 如何编译与烧录

打开本文件夹 → `esp32s31` → 选串口 → Build / Flash / Monitor。

## 如何判断成功

屏幕标题 **Battery**，并周期性更新：

- `Rail xxxx mV`
- `Est. xx%` 或 `Chg ~xx%`
- `USB / charging` 或 `On battery`

**通过标准：** 电压数字合理变化（插拔 USB 时状态切换），无 `ADC failed` 常驻。

## 失败时先看

| 现象 | 可能原因 |
| --- | --- |
| `ADC failed` | ADC 引脚/供电异常 |
| 百分比不动 | 估算算法较粗；以 mV 与 USB 状态为主判断 |
