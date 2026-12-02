# VIEWE DeskNob 示例（新手指南）

| [English](README.md) |
| --- |

本目录包含 **VIEWE DeskNob**（ESP32-S31 + 2.1 寸 360×360 圆屏）的官方验证示例。  
新手建议按编号从 `01` 做到 `10`，再用 `verify` 做整机自检；`11_brookesia` 是完整桌面系统，步骤更多。

DeskNob **BSP 仍在持续优化中**。欢迎各位伙伴提出建议、反馈问题，也欢迎一起改进、为 BSP 做贡献。  
`11_brookesia` 为基于乐鑫 **ESP-Brookesia** 的改造工程，**仍在努力更新中**，接口与体验可能随版本变化。

---

## 1. 你需要准备什么

| 项目 | 说明 |
| --- | --- |
| 硬件 | VIEWE DeskNob 开发板 + USB 数据线 |
| 电脑 | Windows / macOS / Linux |
| 软件 | Visual Studio Code + 乐鑫 **ESP-IDF** 扩展 |
| IDF 版本 | **ESP-IDF ≥ 6.1**，推荐 **6.2.x**（需支持目标芯片 `esp32s31`） |
| 网络 | 首次编译会从 [ESP 组件注册表](https://components.espressif.com) 下载 `viewesmart/viewe_desknob` 等依赖 |

> `esp32s31` 目前仍是 **preview** 目标。命令行需加 `--preview`；在 VS Code 里选好 `esp32s31` 即可。

---

## 2. 安装环境（推荐：EIM + VS Code）

### 2.1 安装 VS Code 与 ESP-IDF 扩展

1. 安装 [Visual Studio Code](https://code.visualstudio.com/)。
2. 打开扩展市场（`Ctrl+Shift+X`），搜索并安装 **Espressif IDF**（发布者 Espressif Systems）。
3. 安装完成后，按 `F1`（或 `Ctrl+Shift+P`）打开命令面板。

### 2.2 用 EIM 安装 ESP-IDF（图形化）

1. 命令面板输入并执行：  
   **`ESP-IDF: Open ESP-IDF Installation Manager`**
2. 扩展会下载并启动 **EIM**（Espressif Installation Manager）。
3. 在 EIM 窗口中：
   - 选择 **ESP-IDF 6.2.x**（或你环境中可用的 ≥ 6.1 且含 `esp32s31` 的版本）
   - 中国大陆建议选择 **Espressif 下载服务器**，速度通常更快
4. 等待安装完成（体积较大，请保持网络畅通）。

也可单独从 [EIM 下载页](https://dl.espressif.com/dl/eim/) 安装，再用 VS Code 识别。

官方说明：

- [通过 EIM 安装 ESP-IDF（中文）](https://documentation.espressif.com/projects/esp-idf/zh_CN/latest/esp32/get-started/index.html)
- [VS Code 扩展安装文档（中文）](https://docs.espressif.com/projects/vscode-esp-idf-extension/zh_CN/latest/installation.html)

### 2.3 在 VS Code 中选中刚装好的 IDF

1. 命令面板执行：**`ESP-IDF: Select Current ESP-IDF Version`**
2. 选中 EIM 刚安装的那个版本。
3. （可选）执行 **`ESP-IDF: Doctor Command`**，确认环境无红色错误。

---

## 3. 用 VS Code 可视化界面编译 / 烧录 / 监视

下面以 `01_i2c_scan` 为例，其它示例步骤相同。

### 3.1 打开工程

1. VS Code：**文件 → 打开文件夹**
2. 选择本仓库中的示例目录，例如：  
   `...\examples\viewe_desknob\examples\01_i2c_scan`  
   （请打开**单个示例文件夹**，不要只打开上级大目录，以免扩展找不到工程。）

### 3.2 设置芯片目标

1. 点击 VS Code 底部状态栏的 **ESP-IDF: Set Espressif Device Target**  
   （或命令面板：`ESP-IDF: Set Espressif Device Target`）
2. 选择 **`esp32s31`**
3. 第一次会生成 `sdkconfig`，并自动拉取组件（可能较久）。

### 3.3 选择串口

1. 用 USB 连接 DeskNob，确认电脑出现串口（Windows 设备管理器里常见为 `COMx`）。
2. 状态栏选择串口，或命令面板：`ESP-IDF: Select Port to Use`

### 3.4 一键编译、烧录、监视

使用状态栏图标，或命令面板：

| 操作 | 常用命令 / 按钮 |
| --- | --- |
| 编译 | `ESP-IDF: Build your project`（锤子图标） |
| 烧录 | `ESP-IDF: Flash your project` |
| 监视串口 | `ESP-IDF: Monitor your device` |
| 编译+烧录+监视 | `ESP-IDF: Build, Flash and Monitor` |

串口监视波特率一般为 **115200**。退出监视：在监视终端按 `Ctrl+]`。

### 3.5 命令行等价操作（可选）

若已在终端里 `export` / 激活 IDF 环境：

```bat
cd 01_i2c_scan
idf.py --preview set-target esp32s31
idf.py --preview build
idf.py --preview -p COMx flash monitor
```

把 `COMx` 换成你的实际串口。

---

## 4. 如何判断「成功」

每个示例目录内都有独立的 `README_CN.md`，写明：

- 这个例子做什么
- 需要什么配件（SD 卡、手机蓝牙等）
- **串口日志 / 屏幕 / 现象** 怎样算通过

通用检查清单：

1. 编译结束出现 `Project build complete`
2. 烧录结束出现 `Hash of data verified` / `Done`
3. 串口能看到 `app_main` 相关日志，且无反复崩溃复位
4. 对照该示例 README 中的「成功标准」

---

## 5. 示例一览

| 目录 | 功能 | 成功时你会看到 |
| --- | --- | --- |
| [01_i2c_scan](01_i2c_scan/README_CN.md) | I2C 扫描 | 找到 `0x18 ES8311`、`0x15 CST826` |
| [02_wifi](02_wifi/README_CN.md) | Wi-Fi 扫描 | 列出附近 AP，出现 `scan done` |
| [03_ble](03_ble/README_CN.md) | BLE 广播 | 手机能搜到 `VIEWE-DeskNob` |
| [04_sd](04_sd/README_CN.md) | SD 卡读写 | 日志 `SD read/write passed` |
| [05_switches](05_switches/README_CN.md) | 侧键 | 拨动侧键，灯变红/绿 |
| [06_rgb_led](06_rgb_led/README_CN.md) | RGB 灯环 | 12 颗灯追逐变色 |
| [07_display_lvgl_port](07_display_lvgl_port/README_CN.md) | 屏 + 触摸 + 侧键 | 圆屏显示圆弧 UI，触摸/侧键可调 |
| [08_bat](08_bat/README_CN.md) | 电池估算 | 屏上显示电压/估算电量 |
| [09_bt_audio](09_bt_audio/README_CN.md) | 经典蓝牙音箱 | 手机配对放歌，喇叭出声 |
| [10_usb_msc](10_usb_msc/README_CN.md) | SD 当 U 盘 | 电脑识别盘符，屏显示 Ready |
| [verify](verify/README_CN.md) | BSP 综合自检 | 各项自检通过，触摸可画点 |
| [11_brookesia](11_brookesia/README_CN.md) | Brookesia 改造桌面（持续更新中） | 进入表盘/应用列表 |

BSP 组件说明见上级：[`../README_CN.md`](../README_CN.md)。

---

## 6. 常见问题（新手）

**Q：找不到 `esp32s31`？**  
A：IDF 版本过旧或不含 preview 芯片支持。请用 EIM 安装 **≥ 6.1**（推荐 6.2），并确认扩展选中了该版本。

**Q：编译时报组件下载失败？**  
A：检查网络；可配置组件镜像，或稍后重试。依赖在 `main/idf_component.yml` 中写为 `viewesmart/viewe_desknob`。

**Q：烧录失败 / 找不到串口？**  
A：换线、换口；关掉其它占用串口的监视器；Windows 确认驱动正常。DeskNob 常用 USB-Serial/JTAG。

**Q：监视器乱码？**  
A：波特率设为 115200；先复位板子再看完整启动日志。

**Q：`11_brookesia` 和其它示例不一样？**  
A：对。它不走 BSP 组件包，需要额外 `gen-bmgr-config`，并可能烧录 `littlefs_data`。请看该目录 README。

---

## 7. 许可证

示例代码遵循各文件 SPDX 声明，一般为 Apache-2.0。
