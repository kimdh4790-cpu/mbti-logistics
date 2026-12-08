@echo off
chcp 65001 >nul
cd /d "%~dp0"
echo [1/3] 최신 코드 받는 중...
git pull origin main
cd bm-live-fetch
echo [2/3] 준비 중...
call npm install --no-audit --no-fund
echo [3/3] 통로 설정...
node tunnel.js aws
echo.
echo 끝났어요. 이 창을 캡처해서 보내 주세요.
pause
