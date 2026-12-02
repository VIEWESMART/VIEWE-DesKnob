@echo off
REM ============================================================
REM  One-shot flash for the merged 16MB factory image.
REM  Usage:   flash_merged.bat [PORT]      (default: COM8)
REM  Target:  ESP32-S31  /  PLCM-UES31S043H800V480C-U
REM  Image :  brookesia_chameleon_16M_merged.bin  ->  offset 0x0
REM ============================================================
setlocal
set ESPY=D:\Espressif\python_env\idf6.2_py3.11_env\Scripts\python.exe
set BIN=%~dp0brookesia_chameleon_16M_merged.bin
set PORT=%1
if "%PORT%"=="" set PORT=COM8

echo.
echo   Port    : %PORT%
echo   Image   : %BIN%
echo   Offset  : 0x0   (full 16MB, replaces bootloader + partition + app + littlefs)
echo.

if not exist "%BIN%" (
    echo [ERROR] merged image not found: %BIN%
    pause
    exit /b 1
)

"%ESPY%" -m esptool --chip esp32s31 -p %PORT% -b 460800 ^
    --before default-reset --after hard-reset --connect-attempts 30 ^
    write-flash 0x0 "%BIN%"

echo.
echo   Exit code: %ERRORLEVEL%   (0 = success)
pause
