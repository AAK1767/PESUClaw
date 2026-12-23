@echo off
setlocal
cd /d "%TEMP%"
powershell.exe -NoLogo -NoProfile -ExecutionPolicy Bypass -File "%~dp0Update-PESUClaw.ps1" -EnableBrowserUpdate
if errorlevel 1 pause
