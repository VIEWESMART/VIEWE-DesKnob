# Ensure chameleon project assets before full / incremental builds.
# - Force NotoSansSC font index (avoid official Telex overwrite)
# - Patch esp-sr movemodel to use ${python} on Windows
# - Fail fast on critical sdkconfig drift
#
# Usage: powershell -ExecutionPolicy Bypass -File tools\ensure_project_assets.ps1
# Optional: -Strict  (fail if sdkconfig missing or wrong)

param(
    [switch]$Strict
)

$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $PSScriptRoot

function Write-Info($msg) { Write-Host "[ensure] $msg" }
function Write-Fail($msg) {
    Write-Host "[ensure][FAIL] $msg" -ForegroundColor Red
    exit 1
}

# ---- 1) Fonts: project littlefs + managed component resource ----
$CanonicalFont = Join-Path $Root "project_patches\fonts\index.json"
if (-not (Test-Path $CanonicalFont)) {
    Write-Fail "missing canonical font index: $CanonicalFont"
}

$FontTargets = @(
    (Join-Path $Root "littlefs\system\fonts\index.json"),
    (Join-Path $Root "managed_components\espressif__brookesia_system_super\resource\fonts\index.json")
)

foreach ($dst in $FontTargets) {
    $dir = Split-Path -Parent $dst
    if (-not (Test-Path $dir)) {
        Write-Info "skip (dir missing): $dst"
        continue
    }
    Copy-Item -Force $CanonicalFont $dst
    Write-Info "font index restored -> $dst"
}

$Noto = Join-Path $Root "littlefs\system\fonts\NotoSansSC-Regular.subset.ttf"
if (-not (Test-Path $Noto)) {
    Write-Fail "missing Chinese font file: $Noto"
}


# ---- 2b) Xiaozhi activation audio clips for the native AI chat page ----
$XiaozhiSrc = Join-Path $Root "project_patches\store_apps_src\_extract\ai_chatbot\files\xiaozhi"
$XiaozhiDst = Join-Path $Root "littlefs\watch\xiaozhi"
if (Test-Path $XiaozhiSrc) {
    New-Item -ItemType Directory -Force -Path $XiaozhiDst | Out-Null
    Copy-Item -Force (Join-Path $XiaozhiSrc "*") $XiaozhiDst
    Write-Info "xiaozhi activation audio -> littlefs/watch/xiaozhi"
} else {
    Write-Info "skip xiaozhi audio (source missing): $XiaozhiSrc"
}

# ---- 3) gui_lvgl: SPI+PSRAM display_source patch (DeskNob round panel) ----
$GuiLvglPatch = Join-Path $Root "project_patches\brookesia_gui_lvgl\display_source.cpp"
$GuiLvglDst = Join-Path $Root "managed_components\espressif__brookesia_gui_lvgl\src\port\esp\display_source.cpp"
if ((Test-Path $GuiLvglPatch) -and (Test-Path (Split-Path $GuiLvglDst -Parent))) {
    Copy-Item -Force $GuiLvglPatch $GuiLvglDst
    Write-Info "gui_lvgl display_source.cpp patched for SPI+PSRAM"
}

# ---- 3b) system_super: round-panel launcher + status bar inside the visible top cap ----
$SuperSrc = Join-Path $Root "managed_components\espressif__brookesia_system_super\src"
$LauncherPatch = Join-Path $Root "project_patches\brookesia_system_super\shell_app_launcher.cpp"
if ((Test-Path $LauncherPatch) -and (Test-Path $SuperSrc)) {
    Copy-Item -Force $LauncherPatch (Join-Path $SuperSrc "shell_app_launcher.cpp")
    Write-Info "system_super shell_app_launcher.cpp patched for round layout"
}
$SuperConstants = Join-Path $SuperSrc "private\system_constants.hpp"
if (Test-Path $SuperConstants) {
    $text = Get-Content -Raw $SuperConstants
    $pattern = 'SUPER_STATUS_BAR_EXPANDED_Y\s*=\s*-?\d+;'
    $wanted = 'SUPER_STATUS_BAR_EXPANDED_Y = 6;'
    if ($text -match $pattern -and $Matches[0] -ne $wanted) {
        Set-Content -Path $SuperConstants -Value ($text -replace $pattern, $wanted) -NoNewline
        Write-Info "system_super status bar expanded y -> 6 (round panel)"
    }
}
# ---- 2) esp-sr: COMMAND python -> ${python} ----
$EspSrCmake = Join-Path $Root "managed_components\espressif__esp-sr\CMakeLists.txt"
if (Test-Path $EspSrCmake) {
    $text = Get-Content -Raw $EspSrCmake
    if ($text -match 'COMMAND\s+python\s+\$\{MVMODEL_EXE\}') {
        $patched = $text -replace 'COMMAND\s+python\s+\$\{MVMODEL_EXE\}', 'COMMAND ${python} ${MVMODEL_EXE}'
        # Ensure python property is fetched if missing
        if ($patched -notmatch 'idf_build_get_property\(python PYTHON\)') {
            $patched = $patched -replace '(idf_build_get_property\(build_dir BUILD_DIR\))', "`$1`r`n        idf_build_get_property(python PYTHON)"
        }
        Set-Content -Path $EspSrCmake -Value $patched -NoNewline
        Write-Info "patched esp-sr CMakeLists.txt to use `${python}"
    } else {
        Write-Info "esp-sr already uses `${python} (or pattern not found)"
    }
} else {
    Write-Info "esp-sr not present yet (ok before first dependency fetch)"
}

# ---- 3) sdkconfig critical checks ----
$Sdk = Join-Path $Root "sdkconfig"
if (-not (Test-Path $Sdk)) {
    if ($Strict) {
        Write-Fail "sdkconfig missing. Run: idf.py set-target esp32s31  then gen-bmgr-config -b viewe_desknob"
    }
    Write-Info "sdkconfig not generated yet (skip checks)"
    exit 0
}

$content = Get-Content $Sdk -Raw
$checks = @(
    @{ Name = "IDF_TARGET esp32s31"; Pattern = 'CONFIG_IDF_TARGET="esp32s31"' },
    @{ Name = "SPIRAM"; Pattern = '(?m)^CONFIG_SPIRAM=y' },
    @{ Name = "custom partition partitions_16m.csv"; Pattern = 'CONFIG_PARTITION_TABLE_CUSTOM_FILENAME="partitions_16m.csv"' },
    @{ Name = "XIAOZHI_STACK_IN_PSRAM"; Pattern = '(?m)^CONFIG_XIAOZHI_STACK_IN_PSRAM=y' },
    @{ Name = "XIAOZHI_AUDIO_TASK_ALLOC_DYNAMIC"; Pattern = '(?m)^CONFIG_XIAOZHI_AUDIO_TASK_ALLOC_DYNAMIC=y' },
    @{ Name = "LV_COLOR_DEPTH_16"; Pattern = '(?m)^CONFIG_LV_COLOR_DEPTH_16=y' },
    @{ Name = "COMPILER_OPTIMIZATION_SIZE"; Pattern = '(?m)^CONFIG_COMPILER_OPTIMIZATION_SIZE=y' }
)

$failed = @()
foreach ($c in $checks) {
    if ($content -notmatch $c.Pattern) {
        $failed += $c.Name
    }
}

# FONT_COPY must be OFF (commented / not set)
if ($content -match '(?m)^CONFIG_BROOKESIA_SYSTEM_SUPER_ENABLE_RESOURCE_FONT_COPY=y') {
    $failed += "RESOURCE_FONT_COPY must be disabled"
}

# Font index content check
$lfIndex = Get-Content (Join-Path $Root "littlefs\system\fonts\index.json") -Raw
if ($lfIndex -match 'Telex-Regular\.ttf') {
    $failed += "littlefs fonts still reference Telex-Regular.ttf"
}
if ($lfIndex -notmatch 'NotoSansSC-Regular\.subset\.ttf') {
    $failed += "littlefs fonts missing NotoSansSC"
}

if ($failed.Count -gt 0) {
    Write-Host "[ensure][FAIL] sdkconfig / assets drift:" -ForegroundColor Red
    $failed | ForEach-Object { Write-Host "  - $_" -ForegroundColor Red }
    Write-Host @"
Repair:
  1) del sdkconfig (optional: also build\)
  2) idf.py set-target esp32s31
  3) idf.py gen-bmgr-config -b plcm_ues31s043h800v480c_u
  4) powershell -File tools\ensure_project_assets.ps1 -Strict
  5) idf.py build
Do NOT use IDE 'set target' to esp32 / esp32s3.
"@
    exit 1
}

Write-Info "all critical checks passed"
exit 0
