# 06_rgb_led — RGB 灯环追逐

| [English](README.md) | [返回示例总览](../README_CN.md) |
| --- | --- |

## 这个例子做什么

驱动 12 颗 WS2812（GPIO61），红→绿→蓝循环追逐点亮。

## 准备工作

- DeskNob + USB
- ESP-IDF ≥ 6.1（推荐 6.2），见 [总览](../README_CN.md)

## 如何编译与烧录

打开本文件夹 → `esp32s31` → 选串口 → Build / Flash / Monitor。

## 如何判断成功

串口：

```text
I (...) rgb: chase on 12 LEDs, GPIO61 (shared with BOOT)
```

肉眼可见灯环上有光点在移动并切换颜色。

**通过标准：** 灯环持续追逐，无死机重启。

## 失败时先看

| 现象 | 可能原因 |
| --- | --- |
| 全灭 | 供电不足 / 灯珠或数据线问题 |
| 闪一下就停 | 程序崩溃，查看串口异常栈 |
