// 오라클 서버에서 30분마다 실행 (crontab) — 배민 실시간 운영 현황을 읽어 DONWAY 로 보냄
// 로그인은 PC 에서 login.js 로 한 번 한 상태(bm-state.json)를 그대로 씀. 비밀번호는 어디에도 저장하지 않음.
'use strict';
const fs = require('fs');
const path = require('path');
const https = require('https');
const { parse, looksValid } = require('./parse');

const DIR = __dirname;
const URL_LIVE = 'https://deliverycenter.baemin.com/delivery/history';
const API = process.env.DONWAY_API || 'https://donway.ai.kr/api/bm-live-push';
const now = () => new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 16).replace('T', ' ') + ' KST';
const log = (...a) => console.log('[' + now() + ']', ...a);

function post(body, key) {
  return new Promise((ok, no) => {
    const data = Buffer.from(JSON.stringify(body));
    const u = new URL(API);
    const rq = https.request({ hostname: u.hostname, path: u.pathname, method: 'POST', timeout: 20000,
      headers: { 'Content-Type': 'application/json', 'Content-Length': data.length, 'X-Bm-Key': key } }, rs => {
      let t = ''; rs.on('data', c => t += c); rs.on('end', () => ok({ status: rs.statusCode, text: t }));
    });
    rq.on('error', no); rq.on('timeout', () => rq.destroy(new Error('timeout')));
    rq.end(data);
  });
}

function chromiumPath() {
  if (process.env.CHROMIUM_PATH) return process.env.CHROMIUM_PATH;
  for (const p of ['/usr/bin/chromium', '/usr/bin/chromium-browser']) if (fs.existsSync(p)) return p;
  return undefined; // Playwright 기본 브라우저
}

async function main() {
  const cfg = JSON.parse(fs.readFileSync(path.join(DIR, 'config.json'), 'utf8'));
  const statePath = path.join(DIR, 'bm-state.json');
  if (!fs.existsSync(statePath)) { log('bm-state.json 없음 — PC 에서 login.js 먼저 실행'); await post({ needLogin: true, reason: 'no-state' }, cfg.key); return; }

  const { chromium } = require('playwright');
  const browser = await chromium.launch({ headless: true, executablePath: chromiumPath(), args: ['--no-sandbox', '--disable-dev-shm-usage'] });
  try {
    const ctx = await browser.newContext({ storageState: statePath, locale: 'ko-KR', timezoneId: 'Asia/Seoul',
      userAgent: cfg.ua || undefined, viewport: { width: 1280, height: 900 } });
    const page = await ctx.newPage();
    await page.goto(URL_LIVE, { waitUntil: 'domcontentloaded', timeout: 60000 });
    let ok = true;
    try {
      await page.waitForFunction(() => /수락률/.test(document.body.innerText) && /\d+\s*%/.test(document.body.innerText), null, { timeout: 45000 });
    } catch (e) { ok = false; }
    await page.waitForTimeout(1500);
    const text = await page.evaluate(() => document.body.innerText);
    fs.writeFileSync(path.join(DIR, 'last-page.txt'), page.url() + '\n\n' + text);

    if (!ok) {
      // 로그인 화면으로 넘어갔거나(로그인 풀림) 인증을 요구함 → DONWAY 에 '다시 로그인' 표시
      const loginLike = /login|signin|auth/i.test(page.url()) || /(로그인|인증번호|본인\s*인증)/.test(text) && !/로그아웃/.test(text);
      if (loginLike) {
        log('로그인 풀림:', page.url());
        const r = await post({ needLogin: true, reason: 'login' }, cfg.key);
        log('DONWAY 알림', r.status, r.text.slice(0, 200));
      } else {
        log('화면을 읽지 못함 (일시 오류일 수 있음):', page.url());
        await page.screenshot({ path: path.join(DIR, 'last-error.png') }).catch(() => {});
      }
      return;
    }

    const vals = parse(text);
    if (!looksValid(vals)) {
      log('숫자를 찾지 못함 — 배민 화면 구조가 바뀌었을 수 있음. last-page.txt 확인');
      await page.screenshot({ path: path.join(DIR, 'last-error.png'), fullPage: true }).catch(() => {});
      return;
    }
    // 쿠키가 갱신됐으면 저장해 두어 로그인 상태를 오래 유지
    await ctx.storageState({ path: statePath });
    fs.chmodSync(statePath, 0o600);
    const r = await post({ vals }, cfg.key);
    log('보냄', r.status, '수락률', vals.acc + '%', '완료', vals.done, '거절', vals.rej, '취소', vals.can, '| 응답', r.text.slice(0, 120));
  } finally {
    await browser.close();
  }
}

main().catch(e => { log('오류', e && e.message); process.exitCode = 1; });
