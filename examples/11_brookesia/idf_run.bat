@echo off
REM ===========================================================================
REM  ESP-Brookesia DeskNob - IDF launcher (ESP32-S31)
REM
REM  ASCII-only. cmd.exe mis-parses UTF-8 in .bat files.
REM
REM  Usage:
REM     idf_run.bat gen-bmgr-config -b viewe_desknob
REM     idf_run.bat build
REM     idf_run.bat -p COM8 flash
REM
REM  Machine-specific paths: copy idf_env.local.bat.example -> idf_env.local.bat
REM ===========================================================================
setlocal EnableExtensions

REM Git Bash exports MSYSTEM which makes export.bat refuse to run.
set MSYSTEM=

set "PROJ_DIR=%~dp0"
cd /d "%PROJ_DIR%"

REM Optional local overrides (IDF_PATH / IDF_TOOLS_PATH)
if exist "%PROJ_DIR%idf_env.local.bat" (
    call "%PROJ_DIR%idf_env.local.bat"
)

if "%IDF_PATH%"=="" (
    echo [ERROR] IDF_PATH is not set.
    echo         Copy idf_env.local.bat.example to idf_env.local.bat and set IDF_PATH.
    exit /b 1
)
if "%IDF_TOOLS_PATH%"=="" set "IDF_TOOLS_PATH=C:\Espressif"

set IDF_GITHUB_ASSETS=dl.espressif.cn/github_assets
if "%IDF_CONFIGDEP_ENABLE%"=="" set IDF_CONFIGDEP_ENABLE=0
if "%IDF_CCACHE_ENABLE%"=="" set IDF_CCACHE_ENABLE=0
set IDF_EXTENSION_ALLOW_UNTRUSTED=1
set IDF_TARGET=esp32s31

REM joltwallet/littlefs may create a venv and pip-install littlefs-python.
set PIP_INDEX_URL=https://mirrors.aliyun.com/pypi/simple/
set PIP_TRUSTED_HOST=mirrors.aliyun.com
set PIP_DISABLE_PIP_VERSION_CHECK=1
set PIP_DEFAULT_TIMEOUT=60

REM Keep PATH short: long Windows PATH often breaks ninja (gcc-ar / python not found).
set "PATH_SAVE=%PATH%"
set "PATH=%SystemRoot%\system32;%SystemRoot%;%SystemRoot%\System32\Wbem"
if exist "%IDF_TOOLS_PATH%\tools\idf-git" (
    for /d %%G in ("%IDF_TOOLS_PATH%\tools\idf-git\*") do set "PATH=%%G\cmd;%PATH%"
)
if exist "%IDF_PATH%\export.bat" (
    cd /d "%IDF_PATH%"
    call export.bat >nul
    if errorlevel 1 (
        echo [ERROR] export.bat failed: %IDF_PATH%\export.bat
        exit /b 1
    )
) else (
    echo [ERROR] export.bat not found under IDF_PATH=%IDF_PATH%
    exit /b 1
)

cd /d "%PROJ_DIR%"

REM Restore fonts / esp-sr patch / sdkconfig guard before every idf.py invocation
powershell -NoProfile -ExecutionPolicy Bypass -File "%PROJ_DIR%tools\ensure_project_assets.ps1"
if errorlevel 1 (
    echo [ERROR] ensure_project_assets.ps1 failed
    exit /b 1
)

idf.py %*
set "RC=%errorlevel%"
exit /b %RC%
