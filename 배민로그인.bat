@echo off
chcp 65001 >nul
cd /d "%~dp0"
echo [1/3] 최신 코드 받는 중...
git pull origin main
cd bm-live-fetch
echo [2/3] 준비 중 (처음 한 번은 1~2분)...
call npm install --no-audit --no-fund
echo [3/3] 배민 로그인 창을 엽니다...
call npm run login -- --pc
echo.
echo 끝났어요. "보냄 200" 이 보이면 로그인·전송 모두 된 거예요.
pause
