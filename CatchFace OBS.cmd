@echo off
setlocal
cd /d "%~dp0frontend"
node obs.mjs
if errorlevel 1 pause
