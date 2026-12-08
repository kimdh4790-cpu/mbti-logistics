@echo off
chcp 65001 >nul
cd /d "%~dp0"
echo 최신 코드 받는 중...
git pull origin main
cd bm-live-fetch
echo 이 PC에서 창 없이 쿠팡이츠 실시간 현황을 한 번 읽어 DONWAY로 보냅니다 (1~2분)...
node cp-fetch.js
echo.
echo 끝났어요. 이 창을 캡처해서 보내 주세요.
pause
