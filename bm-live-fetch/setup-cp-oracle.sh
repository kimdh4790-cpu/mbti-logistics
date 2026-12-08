#!/bin/bash
# 오라클 서버에서 한 번 실행 (cp-login.js 가 자동으로 실행해 줌, 2026-12-08) — 쿠팡이츠 30분 자동 수집 등록 + 한 번 시험 실행
# 배민(fetch.js)과 겹치지 않게 매시 5분·35분에 깨어남. cp-fetch.js --auto 가 한국 시간 09:00~24:00 에만 실제로 읽음
set -e
cd "$HOME/bm-live-fetch"
chmod 600 cp-state.json cp-session.json cp-config.json config.json 2>/dev/null || true
if [ ! -d node_modules/playwright ]; then
  PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD=1 npm install --omit=dev --no-audit --no-fund
fi
NODE="$(command -v node)"
LINE="5,35 * * * * cd \$HOME/bm-live-fetch && $NODE cp-fetch.js --auto >> cp-fetch.log 2>&1"
( crontab -l 2>/dev/null | grep -v 'cp-fetch\.js' ; echo "$LINE" ) | crontab -
echo "쿠팡이츠 30분마다 실행 등록 완료:"
crontab -l | grep cp-fetch.js
echo "시험 실행 중..."
"$NODE" cp-fetch.js | tee -a cp-fetch.log
