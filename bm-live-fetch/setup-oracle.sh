#!/bin/bash
# 오라클 서버에서 한 번 실행 (login.js 가 자동으로 실행해 줌) — 설치 + 30분마다 실행 등록 + 한 번 시험 실행
set -e
cd "$HOME/bm-live-fetch"
chmod 600 bm-state.json config.json bm-session.json 2>/dev/null || true
if [ ! -d node_modules/playwright ]; then
  PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD=1 npm install --omit=dev --no-audit --no-fund
fi
NODE="$(command -v node)"
LINE="*/30 * * * * cd \$HOME/bm-live-fetch && $NODE fetch.js >> fetch.log 2>&1"
( crontab -l 2>/dev/null | grep -v 'bm-live-fetch' ; echo "$LINE" ) | crontab -
echo "30분마다 실행 등록 완료:"
crontab -l | grep bm-live-fetch
echo "시험 실행 중..."
"$NODE" fetch.js | tee -a fetch.log
