@echo off
chcp 65001 >nul
cd /d "%~dp0"
git pull -q origin main
cd bm-live-fetch
node pc-auto.js
echo.
echo 지금 한 번 바로 보내 볼게요...
node fetch.js
pause
