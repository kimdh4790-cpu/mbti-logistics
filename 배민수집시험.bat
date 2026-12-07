@echo off
chcp 65001 >nul
cd /d "%~dp0"
echo 최신 코드 받는 중...
git pull origin main
cd bm-live-fetch
echo 이 PC(한국 인터넷)에서 창 없이 배민 화면을 한 번 읽어 봅니다 (1~2분)...
node fetch.js
echo.
echo 끝났어요. 이 창을 캡처해서 보내 주세요.
pause
