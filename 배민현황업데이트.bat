@echo off
chcp 65001 >nul
cd /d "%~dp0"
git pull -q origin main
cd bm-live-fetch
echo 배민 실시간 운영 현황을 읽어 DONWAY 로 보내는 중 (창 없이, 1~2분)...
node fetch.js
echo.
echo 끝났어요. "보냄 200" 이 보이면 앱에 반영된 거예요.
pause
