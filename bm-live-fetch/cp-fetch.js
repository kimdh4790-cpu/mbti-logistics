// 쿠팡이츠 파트너 '실시간 현황'·'라이더 현황'을 읽어 DONWAY 로 보냄 (2026-12-08)
// 한국 PC 에서 이츠수집시험.bat 로 시험, 오라클 서버에서는 30분마다(setup-cp-oracle.sh, 2026-12-08)
// 통로: config.json 의 cpProxy(이츠 전용, AWS 서울 등) → 없으면 proxy(배민과 같은 통로)
// 로그인은 cp-login.js 로 한 번 한 상태(cp-state.json)를 그대로 씀. 비밀번호는 어디에도 저장하지 않음.
'use strict';
const fs = require('fs');
const path = require('path');
const https = require('https');
const { parseDash, looksValid, parseHubTable, parseRiderTable, inWindow } = require('./cp-parse');

const DIR = __dirname;
const URL_DASH = 'https://partner.coupangeats.com/page/peak-dashboard';
const API = process.env.DONWAY_CP_API || 'https://donway.ai.kr/api/cp-live-push';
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

// 화면의 표(<table> 또는 role=table/grid) 전부 → [{cols, rows}]. 묶음 머리글(colspan)은 '묶음 칸' 으로 합침. 브라우저 안에서 실행
function readTablesInPage() {
  const clean = x => String(x || '').replace(/\s+/g, ' ').replace(/[↑↓⇅↕▲▼]/g, '').trim();
  const out = [];
  for (const tb of document.querySelectorAll('table')) {
    const grid = [];
    [...tb.querySelectorAll('thead tr')].forEach((tr, ri) => {
      grid[ri] = grid[ri] || [];
      let ci = 0;
      [...tr.children].forEach(td => {
        while (grid[ri][ci] !== undefined) ci++;
        const cs = +td.colSpan || 1, rs = +td.rowSpan || 1, t = clean(td.innerText);
        for (let a = 0; a < rs; a++) { grid[ri + a] = grid[ri + a] || []; for (let b = 0; b < cs; b++) grid[ri + a][ci + b] = t; }
        ci += cs;
      });
    });
    const n = Math.max(0, ...grid.map(r => r.length));
    const cols = [];
    for (let c = 0; c < n; c++) { const p = []; grid.forEach(r => { const t = r[c] || ''; if (t && p[p.length - 1] !== t) p.push(t); }); cols.push(p.join(' ')); }
    const rows = [...tb.querySelectorAll('tbody tr')].map(tr => [...tr.children].map(td => clean(td.innerText)));
    // 머리글과 몸통이 따로 된 표(가로 스크롤 표)는 thead 만 있는 표 + tbody 만 있는 표로 나뉨 → 뒤에서 이어 붙임
    out.push({ cols, rows });
  }
  for (const tb of document.querySelectorAll('[role=table],[role=grid]')) {
    if (tb.tagName === 'TABLE') continue;
    const rs = [...tb.querySelectorAll('[role=row]')];
    const hd = rs.filter(r => r.querySelector('[role=columnheader]'));
    const cols = hd.length ? [...hd[hd.length - 1].querySelectorAll('[role=columnheader]')].map(x => clean(x.innerText)) : [];
    const rows = rs.filter(r => !r.querySelector('[role=columnheader]')).map(r => [...r.querySelectorAll('[role=cell],[role=gridcell]')].map(x => clean(x.innerText)));
    out.push({ cols, rows });
  }
  // thead 만 있는 표 다음에 tbody 만 있는 표가 오면 합침
  for (let i = 0; i < out.length - 1; i++) {
    if (out[i].cols.length && !out[i].rows.length && !out[i + 1].cols.length && out[i + 1].rows.length) { out[i].rows = out[i + 1].rows; out.splice(i + 1, 1); }
  }
  return out;
}
const findTable = (tables, re) => tables.find(t => re.test(t.cols.join(' | ')));

// 화면 구조 확인용(첫 수집 때): 쿠팡이츠 데이터 응답의 항목 이름과 값 모양만 기록 — 글자 값은 길이만 남겨 개인정보가 안 나감
function shape(v, d) {
  if (Array.isArray(v)) return v.length ? ['배열 ' + v.length + '개', shape(v[0], d + 1)] : '빈 배열';
  if (v && typeof v === 'object') { if (d > 3) return '{...}'; const o = {}; for (const k of Object.keys(v).slice(0, 40)) o[k] = shape(v[k], d + 1); return o; }
  if (typeof v === 'number' || typeof v === 'boolean' || v == null) return v;
  const s = String(v); return /^[A-Z_]{2,30}$/.test(s) ? s : '글자' + s.length;
}

async function pickMaxRows(page) {
  try {
    const sel = page.getByText(/\d+명씩 보기/).first();
    if (!(await sel.isVisible({ timeout: 2000 }).catch(() => false))) return;
    await sel.click({ timeout: 3000 });
    await page.waitForTimeout(700);
    const opts = page.getByText(/^\s*\d+명씩 보기\s*$/);
    let best = null, bestN = +(((await sel.innerText().catch(() => '')).match(/(\d+)/) || [])[1] || 0);
    for (let i = 0; i < await opts.count(); i++) {
      const o = opts.nth(i); const k = +(((await o.innerText().catch(() => '')).match(/(\d+)/) || [])[1] || 0);
      if (k > bestN && await o.isVisible().catch(() => false)) { best = o; bestN = k; }
    }
    if (best) { await best.click({ timeout: 3000 }); await page.waitForTimeout(2000); }
    else await page.keyboard.press('Escape').catch(() => {});
  } catch (e) {}
}

// '라이더 현황' 화면으로 가기: 주소에 rider 가 들어간 메뉴 → 없으면 왼쪽 메뉴 두 번째(시계 모양)
async function gotoRiders(page) {
  const links = await page.evaluate(() => [...document.querySelectorAll('a[href]')].map(a => a.getAttribute('href')).filter(h => h && h.indexOf('/page/') >= 0)).catch(() => []);
  log('쿠팡이츠 메뉴 주소들: ' + [...new Set(links)].join(', '));
  const cand = links.find(h => /rider/i.test(h));
  const ok = async () => page.waitForFunction(() => /라이더 현황/.test(document.body.innerText) && /(거절\s*\/\s*무시|순서\s*미준수)/.test(document.body.innerText), null, { timeout: 30000 }).then(() => true).catch(() => false);
  if (cand) { await page.goto(new URL(cand, URL_DASH).href, { waitUntil: 'domcontentloaded', timeout: 60000 }).catch(() => {}); if (await ok()) return true; }
  try {
    const nav = page.locator('nav a, aside a, [class*=side] a, [class*=Side] a, [class*=nav] a');
    if (await nav.count() >= 2) { await nav.nth(1).click({ timeout: 5000 }); if (await ok()) return true; }
  } catch (e) {}
  return false;
}

async function main() {
  // 연결 키는 배민과 같은 키 하나 (사용자 2026-12-08 '연결키는 배민이랑 이츠랑 같지?') — config.json 의 key 를 같이 씀
  const rd = f => { try { return JSON.parse(fs.readFileSync(path.join(DIR, f), 'utf8')) || {}; } catch (e) { return {}; } };
  const cfg = Object.assign({}, rd('cp-config.json'));
  const base = rd('config.json');
  cfg.key = cfg.key || base.key;
  const pick = x => (x && x.server ? x : undefined);
  // 한국 PC(윈도우)에서 시험할 때는 통로 없이 바로 (통로는 오라클 서버에서만 열려 있음)
  const proxy = process.platform === 'win32' ? undefined : (pick(base.cpProxy) || pick(base.proxy));
  if (!cfg.key) { log('연결 키 없음 — 이츠로그인.bat 먼저 실행'); return; }
  const statePath = path.join(DIR, 'cp-state.json');
  if (!fs.existsSync(statePath)) { log('cp-state.json 없음 — 이츠로그인.bat 먼저 실행'); await post({ needLogin: true, reason: 'no-state' }, cfg.key); return; }

  const { chromium } = require('playwright');
  let browser;
  if (process.platform === 'win32') {
    try { browser = await chromium.launch({ headless: true, channel: 'chrome', proxy }); }
    catch (e) { browser = await chromium.launch({ headless: true, proxy }); }
  } else {
    const ex = ['/usr/bin/chromium', '/usr/bin/chromium-browser'].find(p => fs.existsSync(p));
    browser = await chromium.launch({ headless: true, executablePath: (process.env.CHROMIUM_PATH && fs.existsSync(process.env.CHROMIUM_PATH) ? process.env.CHROMIUM_PATH : ex), proxy, args: ['--no-sandbox', '--disable-dev-shm-usage'] });
  }
  if (proxy) log('한국 통로 사용:', proxy.server.replace(/\/\/.*@/, '//'));
  try {
    const ctx = await browser.newContext({ storageState: statePath, locale: 'ko-KR', timezoneId: 'Asia/Seoul', userAgent: cfg.ua || undefined, viewport: { width: 1400, height: 1000 } });
    const sessPath = path.join(DIR, 'cp-session.json');
    let sess = {}; try { sess = JSON.parse(fs.readFileSync(sessPath, 'utf8')) || {}; } catch (e) {}
    await ctx.addInitScript(data => {
      try { if (location.hostname.indexOf('coupangeats.com') < 0 || window.__cpSessDone) return; window.__cpSessDone = true;
        for (const k of Object.keys(data)) if (sessionStorage.getItem(k) == null) sessionStorage.setItem(k, data[k]); } catch (e) {}
    }, sess);
    // 통로 사용량 절약: 사진·글꼴·영상은 받지 않음 (숫자는 글자라 영향 없음)
    if (proxy) await ctx.route('**/*', r => (['image', 'font', 'media'].includes(r.request().resourceType()) ? r.abort() : r.continue()));
    const page = await ctx.newPage();
    // 데이터 응답 기록(다음 단계에서 화면 대신 데이터로 읽기 위해): 주소와 항목 모양만 last-cp-api.json 에
    const api = {};
    page.on('response', async r => {
      try {
        const t = r.request().resourceType(); if (t !== 'xhr' && t !== 'fetch') return;
        const u = r.url(); if (u.indexOf('coupangeats.com') < 0 || r.status() >= 400) return;
        const k = r.request().method() + ' ' + u.split('?')[0].replace(/\/\d+(?=\/|$)/g, '/{n}');
        if (api[k]) return;
        const j = await r.json().catch(() => undefined);
        api[k] = j === undefined ? '(JSON 아님)' : shape(j, 0);
      } catch (e) {}
    });

    await page.goto(URL_DASH, { waitUntil: 'domcontentloaded', timeout: 60000 });
    let ok = true;
    try { await page.waitForFunction(() => /피크타임별 현황/.test(document.body.innerText) && /목표\s*\/\s*완료/.test(document.body.innerText), null, { timeout: 45000 }); }
    catch (e) { ok = false; }
    await page.waitForTimeout(2500);
    const text = await page.evaluate(() => document.body.innerText);
    fs.writeFileSync(path.join(DIR, 'last-cp-dash.txt'), page.url() + '\n\n' + text);
    if (!ok) {
      const loginLike = /login|signin|auth/i.test(page.url()) || /(로그인|비밀번호|인증번호)/.test(text) && !/로그아웃/.test(text);
      if (loginLike) { log('쿠팡이츠 로그인 풀림:', page.url()); const r = await post({ needLogin: true, reason: 'login' }, cfg.key); log('DONWAY 알림', r.status, r.text.slice(0, 200)); }
      else { log('실시간 현황 화면을 읽지 못함 (일시 오류일 수 있음):', page.url()); await page.screenshot({ path: path.join(DIR, 'last-cp-error.png') }).catch(() => {}); }
      return;
    }
    const vals = parseDash(text);
    if (!looksValid(vals)) log('숫자를 찾지 못함 — last-cp-dash.txt 확인');
    const tables = await page.evaluate(readTablesInPage).catch(() => []);
    const hubT = findTable(tables, /협력사/);
    vals.hubs = parseHubTable(hubT);
    if (hubT && !vals.hubs.length) log('협력사 표 머리글: ' + JSON.stringify(hubT.cols));
    log('실시간 현황: 달성 ' + vals.today.pct + '% · 배정 ' + vals.today.asg + ' · 처리 ' + vals.today.proc + ' · 잔여 ' + vals.today.left +
      ' · 피크 ' + vals.peaks.filter(p => p.tg != null).length + '칸 · 협력사 ' + vals.hubs.length + '곳 · 주간 ' + vals.week.pct + '%');

    // 거점(협력사)별 (사용자 2026-12-08 '배민처럼 거점 분리'): 화면 위쪽의 협력사 이름을 눌러 바꿔 가며 다시 읽음
    // 눌러도 화면이 안 바뀌는 구조면(전체 합계 화면) 거점별 값은 보내지 않음 — 로그로 확인
    const sites = {};
    // 거점 목록은 고정하지 않고 매번 쿠팡이츠 화면의 협력사 표에서 읽음 (사용자 2026-12-08 '거점이 늘어나면 맞춰서 자동으로')
    const names = vals.hubs.map(h => h.n).filter(Boolean).slice(0, 10);
    if (names.length > 1) {
      const seen = [];
      for (const nm of names) {
        try {
          const els = page.getByText(nm, { exact: true });
          let clicked = false;
          for (let i = 0; i < await els.count() && !clicked; i++) {
            const el = els.nth(i);
            const box = await el.boundingBox().catch(() => null);
            if (box && box.y < 200 && await el.isVisible().catch(() => false)) { await el.click({ timeout: 4000 }).then(() => { clicked = true; }).catch(() => {}); }
          }
          if (!clicked) { log('[' + nm + '] 위쪽 협력사 버튼을 못 찾음'); continue; }
          await page.waitForTimeout(3000);
          const tx = await page.evaluate(() => document.body.innerText);
          fs.writeFileSync(path.join(DIR, 'last-cp-dash-' + names.indexOf(nm) + '.txt'), page.url() + '\n\n' + tx);
          const sv = parseDash(tx);
          if (!looksValid(sv)) { log('[' + nm + '] 숫자를 찾지 못함'); continue; }
          sites[nm] = sv;
          seen.push(JSON.stringify([sv.today, sv.peaks]));
          log('[' + nm + '] 달성 ' + sv.today.pct + '% · 배정 ' + sv.today.asg + ' · 처리 ' + sv.today.proc + ' · 피크 목표 ' + sv.peaks.map(p => p.tg).join('/'));
        } catch (e) { log('[' + nm + '] 거점 전환 실패', e.message); }
      }
      if (Object.keys(sites).length > 1 && new Set(seen).size === 1 && seen[0] === JSON.stringify([vals.today, vals.peaks])) {
        log('거점을 눌러도 숫자가 같음 — 이 화면은 거점 전환이 아닌 것 같아 거점별 값은 빼고 보냄');
        for (const k of Object.keys(sites)) delete sites[k];
      }
    }

    // 라이더 현황
    let riders = [];
    if (await gotoRiders(page)) {
      await pickMaxRows(page);
      await page.waitForTimeout(1500);
      const t2 = await page.evaluate(() => document.body.innerText);
      // 기사 이름·연락처가 들어 있어 이 PC 에만 저장 (.gitignore)
      fs.writeFileSync(path.join(DIR, 'last-cp-riders.txt'), page.url() + '\n\n' + t2);
      const tb = findTable(await page.evaluate(readTablesInPage).catch(() => []), /이름/);
      riders = parseRiderTable(tb);
      // 위쪽 협력사 버튼이 표를 거점별로 거르는 구조일 수 있어, 거점마다 눌러 읽고 합침(같은 거점·이름은 한 번만)
      if (names.length > 1) {
        const key = o => o.h + '|' + o.n + '|' + (o.ph || '');
        const have = new Set(riders.map(key));
        for (const nm of names) {
          try {
            const els = page.getByText(nm, { exact: true });
            let clicked = false;
            for (let i = 0; i < await els.count() && !clicked; i++) {
              const el = els.nth(i), box = await el.boundingBox().catch(() => null);
              if (box && box.y < 200 && await el.isVisible().catch(() => false)) await el.click({ timeout: 4000 }).then(() => { clicked = true; }).catch(() => {});
            }
            if (!clicked) continue;
            await page.waitForTimeout(2500);
            await pickMaxRows(page);
            const more = parseRiderTable(findTable(await page.evaluate(readTablesInPage).catch(() => []), /이름/));
            let add = 0;
            for (const o of more) { if (!o.h) o.h = nm; if (!have.has(key(o))) { have.add(key(o)); riders.push(o); add++; } }
            log('[' + nm + '] 라이더 표 ' + more.length + '명 (새로 ' + add + '명)');
          } catch (e) {}
        }
      }
      const tot = (t2.match(/이름\s*\/\s*연락처\s*(\d+)\s*명/) || [])[1];
      log('라이더 ' + riders.length + '명 읽음' + (tot ? ' / 화면 합계 ' + tot + '명' : '') + (tb ? '' : ' (표를 못 찾음)') + ' · 연락처 ' + riders.filter(r => r.ph).length + '명');
      if (tb && !riders.length) log('라이더 표 머리글: ' + JSON.stringify(tb.cols));
    } else {
      log('라이더 현황 화면으로 가지 못함 — 메뉴 주소를 위 줄에서 확인');
      await page.screenshot({ path: path.join(DIR, 'last-cp-error.png') }).catch(() => {});
    }
    try { fs.writeFileSync(path.join(DIR, 'last-cp-api.json'), JSON.stringify(api, null, 2)); } catch (e) {}
    log('쿠팡이츠 데이터 주소 ' + Object.keys(api).length + '개 (last-cp-api.json):\n  ' + Object.keys(api).slice(0, 30).join('\n  '));

    const r = await post({ vals, riders, sites }, cfg.key);
    let pushed = ''; try { const j = JSON.parse(r.text); pushed = j.linked != null ? ' · 기사 연결 ' + j.linked + '명' : ''; } catch (e) {}
    log('DONWAY 로 보냄', r.status + pushed + (r.status >= 300 ? ' | 응답 ' + r.text.slice(0, 160) : ''));
    if (r.status < 300) {
      await ctx.storageState({ path: statePath }); try { fs.chmodSync(statePath, 0o600); } catch (e) {}
      const ss = await page.evaluate(() => JSON.stringify(Object.assign({}, sessionStorage))).catch(() => '');
      if (ss && ss.length > 2) fs.writeFileSync(sessPath, ss);
    }
  } finally {
    await browser.close();
  }
}

if (require.main === module) {
  if (process.argv.includes('--auto') && !inWindow()) log('수집 시간(09:00~24:00) 밖이라 건너뜀');
  else main().catch(e => { log('오류', e && e.message); process.exitCode = 1; });
}
module.exports = { readTablesInPage };
