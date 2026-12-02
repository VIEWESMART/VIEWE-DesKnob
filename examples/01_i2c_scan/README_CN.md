# 01_i2c_scan — I2C 设备扫描

| [English](README.md) | [返回示例总览](../README_CN.md) |
| --- | --- |

## 这个例子做什么

扫描两条 I2C 总线，确认板上关键器件在线：

- **Codec 总线** SCL=35 / SDA=40 → 期望 `0x18` **ES8311**
- **触摸总线** SCL=9 / SDA=10 → 期望 `0x15` **CST826**

适合作为上电后的第一个硬件连通性检查。

## 准备工作

- DeskNob 板 + USB
- 已按 [总览 README](../README_CN.md) 用 **EIM** 装好 **ESP-IDF ≥ 6.1（推荐 6.2）**，并在 VS Code 选中该版本

## 如何编译与烧录（VS Code）

1. **文件 → 打开文件夹** → 选中本目录 `01_i2c_scan`
2. 设置目标芯片：`esp32s31`
3. 选择串口（如 `COM85`）
4. 点击 **Build / Flash / Monitor**（或 `Build, Flash and Monitor`）

详细图文步骤见 [总览 README §3](../README_CN.md)。

## 如何判断成功

打开串口监视（115200），复位后应看到类似日志：

```text
I (...) i2c_scan: Scanning codec SCL=35 SDA=40
I (...) i2c_scan:   0x18  ES8311
I (...) i2c_scan: Scanning touch SCL=9 SDA=10
I (...) i2c_scan:   0x15  CST826
I (...) i2c_scan: done, codec bus 1 device(s), touch bus 1 device(s)
```

**通过标准：** 两条总线各至少发现上述地址；出现 `done` 且无反复崩溃。

## 失败时先看

| 现象 | 可能原因 |
| --- | --- |
| `no device` | 焊接/排线、供电异常；确认是 DeskNob 板 |
| 只有一边有设备 | 对应总线开路或器件未贴装 |
| 编译找不到组件 | 网络拉取 `viewesmart/viewe_desknob` 失败，重试或检查代理 |
