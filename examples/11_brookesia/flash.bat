@echo off
REM Flash to the given serial port (default COM8). ASCII only - see idf_run.bat.
setlocal
set "PORT=%~1"
if "%PORT%"=="" set "PORT=COM8"
cd /d "%~dp0"
call "%~dp0idf_run.bat" -p %PORT% flash
exit /b %errorlevel%
