# 02_wifi — Wi-Fi 扫描

| [English](README.md) | [返回示例总览](../README_CN.md) |
| --- | --- |

## 这个例子做什么

初始化 Wi-Fi STA，扫描附近 2.4 GHz AP，并在串口打印 SSID / 信道 / RSSI。

## 准备工作

- DeskNob + USB
- 周围最好有至少一个可被扫描到的 Wi-Fi（不必连接密码）
- ESP-IDF ≥ 6.1（推荐 6.2），EIM + VS Code 环境，见 [总览](../README_CN.md)

## 如何编译与烧录

打开本文件夹 → 目标 `esp32s31` → 选串口 → Build / Flash / Monitor。

## 如何判断成功

串口出现类似：

```text
I (...) wifi:mode : sta (...)
I (...) wifi: found N AP(s), listing ...
I (...) wifi:  1  ch ...  ... dBm  <SSID>
I (...) wifi: scan done
```

**通过标准：** 打印 `found ... AP(s)` 且最终有 `scan done`（`N` 可以为 0，但说明扫描流程跑通；有真实 AP 时 `N≥1` 更理想）。

## 失败时先看

| 现象 | 可能原因 |
| --- | --- |
| 卡住很久无 `scan done` | 射频异常 / 天线问题 / 固件未正常启动 |
| `found 0 AP(s)` | 环境无 2.4G 热点，或板子 RF 问题；换环境再试 |
