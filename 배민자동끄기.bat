@echo off
chcp 65001 >nul
cd /d "%~dp0"
cd bm-live-fetch
node pc-auto.js off
pause
