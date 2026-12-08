@echo off
chcp 65001 >nul
cd /d "%~dp0"
echo [1/3] 최신 코드 받는 중...
git pull origin main
cd bm-live-fetch
echo [2/3] 준비 중 (처음 한 번은 1~2분)...
call npm install --no-audit --no-fund
echo [3/3] 쿠팡이츠 파트너 로그인 창을 엽니다...
node cp-login.js
echo.
echo 끝났어요. 이 창을 캡처해서 보내 주세요.
pause
