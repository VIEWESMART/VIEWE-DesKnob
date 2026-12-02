@echo off
REM ===========================================================================
REM  Full clean rebuild for VIEWE DeskNob brookesia desktop (11_brookesia).
REM  ASCII-only. See README.md.
REM
REM  Usage:
REM     full_rebuild.bat
REM     full_rebuild.bat COM3
REM ===========================================================================
setlocal EnableExtensions
cd /d "%~dp0"

if not exist "%~dp0idf_env.local.bat" (
    echo [ERROR] Missing idf_env.local.bat
    echo         Copy idf_env.local.bat.example and set IDF_PATH / IDF_TOOLS_PATH.
    exit /b 1
)

echo ==== [1/5] remove sdkconfig + build (force regen from defaults) ====
if exist sdkconfig del /f /q sdkconfig
if exist sdkconfig.old del /f /q sdkconfig.old
if exist build rd /s /q build

echo ==== [2/5] set-target esp32s31 ====
call "%~dp0idf_run.bat" --preview set-target esp32s31
if errorlevel 1 exit /b 1

echo ==== [3/5] gen-bmgr-config ====
call "%~dp0idf_run.bat" --preview gen-bmgr-config -b viewe_desknob
if errorlevel 1 exit /b 1

echo ==== [4/5] ensure assets + strict check ====
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0tools\ensure_project_assets.ps1" -Strict
if errorlevel 1 exit /b 1

REM Force FONT_COPY off in regenerated sdkconfig (defaults may not rewrite existing=y)
powershell -NoProfile -ExecutionPolicy Bypass -Command ^
  "$p='%~dp0sdkconfig'; $c=Get-Content $p -Raw;" ^
  "$c=$c -replace '(?m)^CONFIG_BROOKESIA_SYSTEM_SUPER_ENABLE_RESOURCE_FONT_COPY=y','# CONFIG_BROOKESIA_SYSTEM_SUPER_ENABLE_RESOURCE_FONT_COPY is not set';" ^
  "if ($c -notmatch 'CONFIG_PARTITION_TABLE_CUSTOM_FILENAME=\"partitions_16m.csv\"') { throw 'partition table missing after regen' };" ^
  "Set-Content -Path $p -Value $c -NoNewline"

echo ==== [5/5] build ====
call "%~dp0idf_run.bat" --preview build
if errorlevel 1 exit /b 1

set "PORT=%~1"
if not "%PORT%"=="" (
    echo ==== flash %PORT% ====
    call "%~dp0flash.bat" %PORT%
    exit /b %errorlevel%
)

echo.
echo Build OK. Flash with: flash.bat COMx
echo Always flash littlefs_data when fonts/index.json changed.
exit /b 0
