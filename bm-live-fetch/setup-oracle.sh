#!/bin/bash
# 오라클 서버에서 한 번 실행 (login.js 가 자동으로 실행해 줌) — 설치 + 30분마다 실행 등록 + 한 번 시험 실행
set -e
cd "$HOME/bm-live-fetch"
chmod 600 bm-state.json config.json bm-session.json 2>/dev/null || true
if [ ! -d node_modules/playwright ]; then
  PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD=1 npm install --omit=dev --no-audit --no-fund
fi
NODE="$(command -v node)"
# 30분마다 24시간 수집. 기사 앱 알림은 fetch.js --auto 가 한국 시간 09:00~24:00 에만 보냄 (서버 시간대와 상관없이)
LINE="*/30 * * * * cd \$HOME/bm-live-fetch && $NODE fetch.js --auto >> fetch.log 2>&1"
# 이츠 자동 수집 줄(cp-fetch.js)은 남김 — ' fetch.js'(앞이 빈칸)만 배민 줄
( crontab -l 2>/dev/null | grep -v 'bm-live-fetch.* fetch\.js' ; echo "$LINE" ) | crontab -
echo "30분마다 실행 등록 완료:"
crontab -l | grep ' fetch.js'
echo "시험 실행 중..."
"$NODE" fetch.js | tee -a fetch.log
