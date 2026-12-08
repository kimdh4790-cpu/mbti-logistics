// 대표님 PC 에서 실행 (이츠로그인.bat) — 쿠팡이츠 파트너에 한 번 로그인한 상태를 이 PC 에 저장 (2026-12-08)
// 비밀번호는 이 프로그램이 보지도 저장하지도 않음. 열린 창에 대표님이 직접 입력.
// 연결 키는 배민과 같은 키 하나(config.json 의 key). 배민 로그인 때 이미 넣었으면 다시 묻지 않음
'use strict';
const fs = require('fs');
const path = require('path');
const readline = require('readline');

const DIR = __dirname;
const URL_DASH = 'https://partner.coupangeats.com/page/peak-dashboard';
const CFG = path.join(DIR, 'config.json');
const CPCFG = path.join(DIR, 'cp-config.json');
const STATE = path.join(DIR, 'cp-state.json');
const SESS = path.join(DIR, 'cp-session.json');

function ask(q) {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  return new Promise(ok => rl.question(q, a => { rl.close(); ok(a.trim()); }));
}

async function main() {
  const cfg = fs.existsSync(CFG) ? JSON.parse(fs.readFileSync(CFG, 'utf8')) : {};
  if (!cfg.key) {
    const k = await ask('DONWAY 배달대행 정산 > (배민 또는 쿠팡이츠) 실시간 현황 > [자동 수집 연결 키] 를 붙여넣고 Enter: ');
    if (!/^[^\s\/?#]{1,80}\.[0-9a-f]{40,}$/.test(k)) throw new Error('연결 키 모양이 아니에요. DONWAY 화면에서 다시 복사해 주세요.');
    cfg.key = k;
    fs.writeFileSync(CFG, JSON.stringify(cfg, null, 2));
  } else console.log('배민 때 넣은 연결 키를 같이 써요.');

  const { chromium } = require('playwright');
  let browser;
  try { browser = await chromium.launch({ headless: false, channel: 'chrome' }); }
  catch (e) { browser = await chromium.launch({ headless: false }); }
  const ctx = await browser.newContext(fs.existsSync(STATE) ? { storageState: STATE, locale: 'ko-KR' } : { locale: 'ko-KR' });
  const page = await ctx.newPage();
  await page.goto(URL_DASH, { waitUntil: 'domcontentloaded' });
  console.log('\n열린 크롬 창에서 쿠팡이츠 파트너에 로그인해 주세요 (인증이 있으면 그 창에서).');
  console.log("'실시간 현황'(피크타임별 현황)이 보이면 자동으로 저장하고 닫혀요. (최대 10분)\n");

  const until = Date.now() + 10 * 60e3;
  let done = false, moved = 0;
  while (Date.now() < until) {
    await page.waitForTimeout(3000);
    let t = '';
    try { t = await page.evaluate(() => document.body.innerText); } catch (e) { continue; }
    if (/피크타임별 현황/.test(t) && /목표\s*\/\s*완료/.test(t)) { done = true; break; }
    if (/(로그아웃|라이더 현황)/.test(t) && page.url().indexOf('peak-dashboard') < 0 && moved < 3) {
      moved++; await page.goto(URL_DASH, { waitUntil: 'domcontentloaded' }).catch(() => {});
    }
  }
  if (!done) { await browser.close(); throw new Error('10분 안에 실시간 현황 화면이 안 보였어요. 다시 실행해 주세요.'); }
  await page.waitForTimeout(2000);
  const cp = fs.existsSync(CPCFG) ? JSON.parse(fs.readFileSync(CPCFG, 'utf8')) : {};
  cp.ua = await page.evaluate(() => navigator.userAgent);
  fs.writeFileSync(CPCFG, JSON.stringify(cp, null, 2));
  await ctx.storageState({ path: STATE });
  fs.writeFileSync(SESS, await page.evaluate(() => JSON.stringify(Object.assign({}, sessionStorage))));
  await browser.close();
  console.log('\n로그인 상태 저장 완료. 이제 이츠수집시험.bat 을 실행하면 DONWAY 로 들어가요.');
}

main().catch(e => { console.error('\n문제가 생겼어요: ' + (e && e.message)); process.exitCode = 1; });
