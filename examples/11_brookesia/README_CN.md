# 11_brookesia — Brookesia 圆屏桌面

| [English](README.md) | [返回示例总览](../README_CN.md) |
| --- | --- |

本程序是基于乐鑫 **ESP-Brookesia（System Super）** 的改造工程：把 Brookesia 适配到 DeskNob，开机为圆形手表外壳（表盘 + 应用列表），不是矩形 Brookesia 默认桌面。

**仍在努力更新中**：圆屏布局、应用适配、资源分区与稳定性会持续改进，欢迎试用反馈；请以当前仓库与 README 为准，部分行为可能随后续提交变化。

| 项目 | DeskNob |
| --- | --- |
| 主控 | ESP32-S31，Flash 16 MB，Octal PSRAM 200 MHz |
| 屏 | GC9B72 QSPI **360×360** RGB565，背光 GPIO7 |
| 触摸 | CST826（SCL=9 SDA=10，RST=8 INT=11） |
| 音频 | ES8311 + PA GPIO47，**无 MCLK** |
| SD | SDMMC 4-bit |

> 本工程**不依赖** `viewesmart/viewe_desknob` BSP 包，但引脚与 BSP 对齐。板级在  
> `components/brookesia_hal_boards/boards/viewesmart/viewe_desknob/`。  
> LCD/触摸驱动从 Registry 拉取：`viewesmart/esp_lcd_gc9b72`、`viewesmart/esp_lcd_touch_cst826`。

新手若只想验证硬件，请先跑 `01`~`10` 或 `verify`；本示例步骤更多。

---

## 环境要求

- **ESP-IDF ≥ 6.1，推荐 6.2.x**，目标 **`esp32s31`（preview）**
- 推荐用 **EIM** 安装 IDF，再用 **VS Code ESP-IDF 扩展** 编译（见 [示例总览](../README_CN.md)）
- 能访问 Component Registry

---

## 用 VS Code 编译（推荐新手）

1. 按 [总览](../README_CN.md) 用 EIM 装好 IDF，并 `Select Current ESP-IDF Version`。
2. **打开文件夹**：本目录 `11_brookesia`（不要只打开上级）。
3. 设置目标：`esp32s31`。
4. **必须先生成板级代码**（命令面板打开 ESP-IDF 终端后执行）：

```bat
idf.py --preview gen-bmgr-config -b viewe_desknob
```

5. Build → Flash（串口）→ Monitor。
6. 若改过 `littlefs` / 圆屏布局资源，还需烧录 **`littlefs_data`** 分区（仅烧 app 不会更新资源）。

---

## 命令行 / 脚本（可选）

```bat
copy idf_env.local.bat.example idf_env.local.bat
REM 编辑：填写 IDF_PATH、IDF_TOOLS_PATH

full_rebuild.bat
full_rebuild.bat COMx
```

或：

```bat
idf_run.bat --preview set-target esp32s31
idf_run.bat --preview gen-bmgr-config -b viewe_desknob
idf_run.bat --preview build
flash.bat COMx
```

---

## 如何判断成功

1. 烧录复位后，圆屏出现**表盘**（时间/日期等），不是持续黑屏或反复重启。
2. 轻触 / 上滑 / 左滑 / 侧键可进入**应用列表**。
3. 能打开设置、Wi-Fi 扫描等基础应用；右滑或「返回」可回到上一级。
4. 串口无持续 Guru Meditation / 堆损坏循环（偶发警告需结合现象判断）。

**通过标准：** 稳定进入表盘与应用列表，触摸与侧键可导航。

---

## 重要注意

1. **必须先** `gen-bmgr-config -b viewe_desknob`。
2. 色深 16：`CONFIG_LV_COLOR_DEPTH_16=y`（与 GC9B72 RGB565 一致）。
3. 改布局 / 字体 / littlefs 后务必重烧 **`littlefs_data`**。
4. littlefs 空间有限（约 5MB），预装过多会导致 `No space left on device` 白屏。
5. 圆屏裁切：官方矩形布局边角会被切掉；工程已带 `round360` 变体。

### 预装与可选应用

- **预装**：Settings / Files / App Store / AI Chat / Music / Calculator 等（以当前 `littlefs/apps` 为准）
- **可选 BPK**：Camera / AVI / 游戏 / Clock / Weather 等，经 App Store → Local 安装

---

## 圆屏操作提示

| 现象 | 处理 |
| --- | --- |
| 顶栏看不见 | 已用 round360 下移状态栏 |
| 键盘两侧被挡 | 已缩小键盘并加大边距 |
| 某 App 底部点不到 | 检查该 App 的 `round360.json` 并重烧 littlefs |

更多细节见同目录脚本与 `project_patches/`。
