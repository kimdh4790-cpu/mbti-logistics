// 오라클 서버에서 30분마다 실행 (crontab) — 배민 실시간 운영 현황을 읽어 DONWAY 로 보냄
// 로그인은 PC 에서 login.js 로 한 번 한 상태(bm-state.json)를 그대로 씀. 비밀번호는 어디에도 저장하지 않음.
'use strict';
const fs = require('fs');
const path = require('path');
const https = require('https');
const { parse, looksValid, parseRiderTable, enrichRiders, parseRiderDetail, inWindow, histRows, histDates, histDays } = require('./parse');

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
  // 서버 crontab 등에 남은 옛 CHROMIUM_PATH(/usr/bin/chromium, 지금은 없음) 때문에 30분 자동 수집이 멈춘 적 있음(2026-12-09) → 실제로 있을 때만 씀
  if (process.env.CHROMIUM_PATH && fs.existsSync(process.env.CHROMIUM_PATH)) return process.env.CHROMIUM_PATH;
  for (const p of ['/usr/bin/chromium', '/usr/bin/chromium-browser']) if (fs.existsSync(p)) return p;
  return undefined; // Playwright 기본 브라우저
}

// 거점 전환 (2026-12-07): 오른쪽 위 '협력사 변경' → 목록에서 거점 이름 클릭. 화면 위쪽(제목 앞)에 거점 이름이 보이면 전환 완료
async function headText(page) {
  const t = await page.evaluate(() => document.body.innerText).catch(() => '');
  const i = t.indexOf('실시간 운영 현황');
  return i > 0 ? t.slice(0, i) : t.slice(0, 400);
}
// 배민 공지 팝업 닫기 (2026-12-17: '협력사의 의견을 들려주세요' 공지가 화면을 가려 거점 전환이 안 됨)
// '오늘 그만 보기'를 누름. 공지가 여러 장이면 없어질 때까지 몇 번 반복
async function closeNotice(page) {
  for (let i = 0; i < 5; i++) {
    const b = page.getByText('오늘 그만 보기', { exact: false }).first();
    if (!(await b.isVisible().catch(() => false))) break;
    await b.click({ timeout: 3000 }).catch(() => {});
    await page.waitForTimeout(700);
  }
}
async function switchSite(page, name) {
  if ((await headText(page)).indexOf(name) >= 0) return true;
  try {
    await closeNotice(page);
    await page.getByText('협력사 변경', { exact: false }).first().click({ timeout: 10000 });
    await page.waitForTimeout(1500);
    const opts = page.getByText(name, { exact: false });
    const n = await opts.count();
    let clicked = false;
    for (let i = n - 1; i >= 0 && !clicked; i--) {
      const o = opts.nth(i);
      if (await o.isVisible().catch(() => false)) { await o.click({ timeout: 5000 }).then(() => { clicked = true; }).catch(() => {}); }
    }
    if (!clicked) return false;
    await page.waitForTimeout(1000);
    for (const b of ['확인', '변경', '선택']) {
      const btn = page.getByRole('button', { name: b, exact: true });
      if (await btn.count().catch(() => 0)) { if (await btn.first().isVisible().catch(() => false)) { await btn.first().click().catch(() => {}); break; } }
    }
    await page.waitForTimeout(2500);
    await page.goto(URL_LIVE, { waitUntil: 'domcontentloaded', timeout: 60000 });
    await page.waitForFunction(() => /수락률[^%]{0,20}?\d[\d.,]*\s*%/.test(document.body.innerText.replace(/\s+/g, ' ')), null, { timeout: 45000 });
    await page.waitForTimeout(1500);
    await closeNotice(page);
  } catch (e) { return false; }
  return (await headText(page)).indexOf(name) >= 0;
}

// 기사별 응답 구조 확인용(2026-12-07): 파일(last-riders-N.json, 이 PC/서버에만 저장)과 함께
// 화면에는 항목 이름과 값 모양만 보여 줌 — 이름·전화번호 같은 글자 값은 가려서 캡처해도 개인정보가 안 나감
function shape(v, depth) {
  if (Array.isArray(v)) return v.length ? ['배열 ' + v.length + '개', shape(v[0], depth + 1)] : '빈 배열';
  if (v && typeof v === 'object') {
    if (depth > 3) return '{...}';
    const o = {}; for (const k of Object.keys(v)) o[k] = shape(v[k], depth + 1); return o;
  }
  if (typeof v === 'number') return v;
  if (typeof v === 'boolean') return v;
  if (v == null) return null;
  const sv = String(v);
  return /^[A-Z_]{2,30}$/.test(sv) ? sv : '글자' + sv.length;
}
function dumpRiders(res, dir, i, name) {
  try {
    fs.writeFileSync(path.join(dir, 'last-riders-' + i + '.json'), JSON.stringify(res, null, 2));
    try { fs.chmodSync(path.join(dir, 'last-riders-' + i + '.json'), 0o600); } catch (e) {}
    const rows = (function find(b, d) { if (!b || d > 4) return []; if (Array.isArray(b)) return b; if (typeof b === 'object') for (const k of Object.keys(b)) { const r = find(b[k], d + 1); if (r.length) return r; } return []; })(res.body, 0);
    log('[' + name + '] 기사별 응답 항목: ' + (rows[0] ? Object.keys(rows[0]).join(', ') : '(없음)'));
  } catch (e) { log('기사별 응답 저장 실패', e.message); }
}

// 화면의 '라이더 운행 현황' 표 → { cols:[머리글(묶음 포함) 글자], rows:[[셀 글자]] }. 브라우저 안에서 실행
function readRiderTableInPage() {
  const tb = [...document.querySelectorAll('table')].find(t => /운행\s*상태/.test(t.innerText));
  if (!tb) return null;
  const clean = x => String(x || '').replace(/\s+/g, ' ').replace(/[↑↓⇅↕]/g, '').trim();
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
  return { cols, rows };
}
// 기사 줄을 눌러 '라이더 상세' 창에서 라이더 ID·휴대폰번호 읽기 (이미 아는 기사는 건너뜀, 한 번에 최대 40명)
const CACHE = path.join(DIR, 'rider-cache.json');
async function riderDetails(page, riders) {
  let cache = {};
  try { cache = JSON.parse(fs.readFileSync(CACHE, 'utf8')) || {}; } catch (e) { cache = {}; }
  let opened = 0, changed = false;
  for (const o of riders) {
    const c = cache[o.n];
    if (c && (c.id || c.ph)) { if (!o.id && c.id) o.id = c.id; if (!o.ph && c.ph) o.ph = c.ph; continue; }
    if (o.id && o.ph) continue;
    if (opened >= 40) break;
    try {
      // 이름 칸을 누름(줄 가운데를 누르면 칸 사이 빈틈이 눌려 안 열릴 수 있음). 안 되면 줄 자체를 강제로 누름
      const cell = page.locator('table tbody tr td').filter({ hasText: new RegExp('^\\s*' + o.n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\s*$') }).first();
      if (!(await cell.count())) continue;
      await cell.click({ timeout: 4000 }).catch(() => cell.locator('xpath=ancestor::tr[1]').click({ timeout: 3000, force: true }));
      opened++;
      await page.getByText('라이더 상세').first().waitFor({ timeout: 6000 });
      await page.waitForFunction(() => /휴대폰\s*번호/.test(document.body.innerText), null, { timeout: 6000 }).catch(() => {});
      await page.waitForTimeout(600);
      const txt = await page.evaluate(() => {
        const all = [...document.querySelectorAll('aside,[role=dialog],div')].filter(e => /라이더 상세/.test(e.innerText || '') && /휴대폰\s*번호/.test(e.innerText || ''));
        all.sort((a, b) => (a.innerText || '').length - (b.innerText || '').length);
        return all.length ? all[0].innerText : document.body.innerText;
      });
      const d = parseRiderDetail(txt);
      if (d.n && d.n !== o.n) { log('라이더 상세 이름이 달라 건너뜀:', o.n); }
      else {
        if (d.id) o.id = d.id;
        if (d.ph) o.ph = d.ph;
        if (d.id || d.ph) { cache[o.n] = { id: d.id, ph: d.ph }; changed = true; }
      }
      // 창 닫기: Esc → 안 닫히면 닫기(X) 버튼
      await page.keyboard.press('Escape').catch(() => {});
      await page.waitForTimeout(400);
      if (await page.getByText('라이더 상세').first().isVisible().catch(() => false)) {
        const x = page.locator('button[aria-label*="닫기"], button[aria-label*="close" i]').first();
        if (await x.count()) await x.click({ timeout: 2000 }).catch(() => {});
        else await page.mouse.click(10, 10).catch(() => {});
        await page.waitForTimeout(400);
      }
    } catch (e) { await page.keyboard.press('Escape').catch(() => {}); }
  }
  if (changed) { fs.writeFileSync(CACHE, JSON.stringify(cache)); try { fs.chmodSync(CACHE, 0o600); } catch (e) {} }
  if (opened) log('라이더 상세 ' + opened + '명 열어 봄');
}

// '20개씩 보기'를 가장 큰 개수로 바꿔 한 페이지에 다 보이게 (안 되면 그냥 둠)
async function showAllRiders(page) {
  try {
    const sel = page.getByText(/\d+개씩 보기/).first();
    if (!(await sel.isVisible({ timeout: 2000 }).catch(() => false))) return;
    const total = +(((await page.evaluate(() => document.body.innerText)).match(/총\s*(\d+)\s*명/) || [])[1] || 0);
    const cur = +(((await sel.innerText().catch(() => '')).match(/(\d+)개씩/) || [])[1] || 0);
    if (total && cur && total <= cur) return;
    await sel.click({ timeout: 3000 });
    await page.waitForTimeout(700);
    const opts = page.getByText(/^\s*\d+개씩 보기\s*$/);
    let best = null, bestN = cur;
    for (let i = 0; i < await opts.count(); i++) {
      const o = opts.nth(i); const k = +(((await o.innerText().catch(() => '')).match(/(\d+)/) || [])[1] || 0);
      if (k > bestN && await o.isVisible().catch(() => false)) { best = o; bestN = k; }
    }
    if (best) { await best.click({ timeout: 3000 }); await page.waitForTimeout(2000); }
    else await page.keyboard.press('Escape').catch(() => {});
  } catch (e) {}
}

// 지난 날짜 채우기 준비(2026-12-17 사용자 '끊긴 시점에서 다시 데이터 불러올 수 있게'): node fetch.js --probe
// '라이더별 배달내역'·'일별 배달내역' 화면이 어떤 주소·데이터로 이뤄졌는지만 확인. DONWAY 로는 아무것도 안 보냄.
// 이름·아이디·전화번호 같은 글자 값은 shape() 로 가려서(글자 수만) 찍으므로 결과를 캡처해도 개인정보가 안 나감
async function probe(page) {
  const seen = [];
  page.on('response', async r => {
    try {
      const t = r.request().resourceType(), u = r.url();
      if ((t !== 'xhr' && t !== 'fetch') || u.indexOf('api-deliverycenter.baemin.com') < 0) return;
      if (/feature-flag|popups/.test(u)) return;
      const q = u.replace(/([?&][^=&]*(?:name|phone|tel)[^=&]*=)[^&]*/gi, '$1(가림)');
      const b = r.status() < 400 ? await r.json().catch(() => null) : null;
      seen.push(r.status() + ' ' + r.request().method() + ' ' + q + '\n    ' + JSON.stringify(shape(b, 0)).slice(0, 900));
    } catch (e) {}
  });
  for (const menu of ['라이더별 배달내역', '일별 배달내역']) {
    seen.length = 0;
    try {
      await closeNotice(page);
      await page.getByText(menu, { exact: true }).first().click({ timeout: 10000 });
      await page.waitForTimeout(6000);
      await closeNotice(page);
      const info = await page.evaluate(() => ({
        th: [...document.querySelectorAll('table th')].map(x => x.innerText.replace(/\s+/g, ' ').trim()).filter(Boolean).slice(0, 60),
        inputs: [...document.querySelectorAll('input')].map(x => (x.type || '') + '|' + (x.placeholder || '') + '|' + (/^[\d\-. ~:]*$/.test(x.value) ? x.value : '글자' + x.value.length)).slice(0, 20),
        buttons: [...document.querySelectorAll('button')].map(x => x.innerText.replace(/\s+/g, ' ').trim()).filter(x => x && x.length < 12).slice(0, 30),
        rows: document.querySelectorAll('table tbody tr').length,
      }));
      log('[확인] ' + menu + '\n  주소: ' + page.url().split('?')[0] + '\n  표 머리글: ' + info.th.join(' / ') + '\n  줄 수: ' + info.rows +
        '\n  입력 칸: ' + info.inputs.join(' , ') + '\n  버튼: ' + info.buttons.join(' , ') + '\n  데이터 요청:\n  ' + (seen.join('\n  ') || '(없음)'));
    } catch (e) { log('[확인] ' + menu + ' 실패: ' + e.message.split('\n')[0]); }
  }
}

// 지난 날짜 채우기 (2026-12-17 사용자 '끊긴 시점에서 다시 데이터 불러올 수 있게')
// 배민 '라이더별 배달내역' 화면을 열어, 화면이 스스로 보내는 요청과 같은 주소·같은 로그인으로 날짜만 하루씩 바꿔 읽음(화면에서 날짜를 골라 검색하는 것과 같음).
// 기사별 완료·거절·취소를 DONWAY 월 누적의 지난 날짜 칸에 보냄. DONWAY 는 빠졌거나 덜 쌓인 날만 채움
const URL_RIDER_HIST = 'https://deliverycenter.baemin.com/delivery/rider-history';
const HIST_STATE = path.join(DIR, 'hist-state.json');
function histState() { try { return JSON.parse(fs.readFileSync(HIST_STATE, 'utf8')) || {}; } catch (e) { return {}; } }
async function backfill(page, site, dates, key) {
  const name = site || '기본';
  try {
    const reqP = page.waitForRequest(r => /\/management\/rider-delivery-status\?/.test(r.url()), { timeout: 45000 });
    await page.goto(URL_RIDER_HIST, { waitUntil: 'domcontentloaded', timeout: 60000 });
    const req = await reqP;
    await closeNotice(page);
    const all = await req.allHeaders(), hd = {};
    for (const k of Object.keys(all)) {
      if (/^(:|sec-|if-)|^(host|origin|referer|user-agent|cookie|connection|content-length|accept-encoding|accept-language|cache-control|pragma|priority)$/i.test(k)) continue;
      hd[k] = all[k];
    }
    const base = req.url().split('?')[0];
    const days = {};
    let keysLogged = false;
    for (const d of dates) {
      const rows = [];
      let bad = '';
      for (let pg = 0; pg < 20 && !bad; pg++) {
        const res = await page.evaluate(async a => {
          try { const r = await fetch(a.u, { headers: a.h, credentials: 'include' }); return { st: r.status, j: r.ok ? await r.json() : null }; }
          catch (e) { return { st: 0, j: null }; }
        }, { u: base + '?page=' + pg + '&size=20&fromDate=' + d + '&toDate=' + d, h: hd });
        if (!res || !res.j) { bad = String(res && res.st); break; }
        rows.push(...histRows(res.j));
        // 칸 이름만 한 번 기록(값·이름·전화번호 없음): 시간대 칸을 제대로 찾았는지 확인용
        if (!keysLogged && res.j.data && res.j.data[0]) { keysLogged = true; log('[' + name + '] 라이더별 칸: ' + Object.keys(res.j.data[0].deliveryAcceptanceCount || {}).join(',').slice(0, 600)); }
        if (pg + 1 >= (+res.j.totalPage || 1)) break;
        await page.waitForTimeout(300);
      }
      if (bad) { log('[' + name + '] 지난 날짜 ' + d + ' 읽기 실패 (' + bad + ')'); continue; }
      if (rows.length) days[d] = rows;
      await page.waitForTimeout(300);
    }
    const got = Object.keys(days).sort();
    if (!got.length) { log('[' + name + '] 지난 날짜: 읽은 자료 없음 (' + dates.length + '일 확인)'); return true; }
    // 30일씩 나눠 보냄 (2026-12-17 '재직 중 총 건수' — --backfill=90 으로 석 달 치를 한 번에 채울 때 서버가 한 번에 받는 날 수를 넘지 않게)
    let r = { status: 200, text: '' }, filled = '';
    for (let i = 0; i < got.length && r.status < 300; i += 30) {
      const part = {}; got.slice(i, i + 30).forEach(d => { part[d] = days[d]; });
      r = await post({ hist: { site: site || '', days: part } }, key);
      try { const f = (JSON.parse(r.text).filled || []).join(', '); if (f) filled += (filled ? ', ' : '') + f; } catch (e) {}
    }
    log('[' + name + '] 지난 날짜 ' + got.length + '일 읽음(' + got[0] + '~' + got[got.length - 1] + ') · 보냄 ' + r.status + ' · 새로 채운 날: ' + (filled || '없음') + ' · 시간대별 ' + (got.some(d => days[d].some(x => x[5] && x[5].length >= 14)) ? '읽음' : '못 읽음') + (r.status >= 300 ? ' | 응답 ' + r.text.slice(0, 120) : ''));
    return r.status < 300;
  } catch (e) { log('[' + name + '] 지난 날짜 채우기 실패: ' + String(e && e.message).split('\n')[0]); return false; }
}

async function main(quiet) {
  const cfg = JSON.parse(fs.readFileSync(path.join(DIR, 'config.json'), 'utf8'));
  const statePath = path.join(DIR, 'bm-state.json');
  if (!fs.existsSync(statePath)) { log('bm-state.json 없음 — PC 에서 login.js 먼저 실행'); await post({ needLogin: true, reason: 'no-state' }, cfg.key); return; }

  const { chromium } = require('playwright');
  // 윈도우 PC 에서 시험 실행할 때(2026-12-07 원인 가리기용): 설치된 크롬을 창 없이 씀
  // 한국 프록시(2026-12-07): 배민 데이터 서버가 해외(도쿄) IP 를 막음 → config.json proxy 가 있으면 그걸 거쳐 접속
  // 한국 PC(윈도우)에서 시험할 때는 프록시 없이 바로 (통로는 오라클 서버에서만 열려 있음)
  const proxy = process.platform !== 'win32' && cfg.proxy && cfg.proxy.server ? cfg.proxy : undefined;
  let browser;
  if (process.platform === 'win32') {
    try { browser = await chromium.launch({ headless: true, channel: 'chrome', proxy }); }
    catch (e) { browser = await chromium.launch({ headless: true, proxy }); }
  } else {
    browser = await chromium.launch({ headless: true, executablePath: chromiumPath(), proxy, args: ['--no-sandbox', '--disable-dev-shm-usage'] });
  }
  if (proxy) log('한국 프록시 사용:', proxy.server.replace(/\/\/.*@/, '//'));
  try {
    const ctx = await browser.newContext({ storageState: statePath, locale: 'ko-KR', timezoneId: 'Asia/Seoul',
      userAgent: cfg.ua || undefined, viewport: { width: 1280, height: 900 } });
    // PC 에서 로그인할 때 저장한 탭 저장소(sessionStorage: 고른 협력사 등)를 배민 화면이 뜨기 전에 다시 넣음
    const sessPath = path.join(DIR, 'bm-session.json');
    let sess = {};
    try { sess = JSON.parse(fs.readFileSync(sessPath, 'utf8')) || {}; } catch (e) { sess = {}; }
    await ctx.addInitScript(data => {
      try {
        if (location.hostname.indexOf('baemin.com') < 0 || window.__bmSessDone) return;
        window.__bmSessDone = true;
        for (const k of Object.keys(data)) if (sessionStorage.getItem(k) == null) sessionStorage.setItem(k, data[k]);
      } catch (e) {}
    }, sess);
    // 프록시 데이터 사용량을 줄이려고 사진·글꼴·영상은 받지 않음 (숫자는 글자라 영향 없음)
    if (proxy) await ctx.route('**/*', r => (['image', 'font', 'media'].includes(r.request().resourceType()) ? r.abort() : r.continue()));
    const page = await ctx.newPage();
    // 진단(2026-12-07): 화면 숫자가 '-' 로 빌 때 원인을 보려고 배민 데이터 요청의 응답 코드·오류를 last-net.txt 에 남김
    const net = [];
    // 기사별 수치(2026-12-07): '라이더 운행 현황' 표는 배민 데이터 API(.../dashboard/today/riders) 응답을 그대로 받아 둠
    const apiSeen = new Set();
    let ridersRes = null;
    page.on('response', async r => {
      try {
        const t = r.request().resourceType();
        if (t !== 'xhr' && t !== 'fetch') return;
        const u = r.url();
        if (u.indexOf('api-deliverycenter.baemin.com') >= 0 && r.status() < 400) {
          apiSeen.add(r.request().method() + ' ' + u.split('?')[0].replace(/\/\d+(?=\/|$)/g, '/{n}'));
          if (/\/dashboard\/today\/riders(\?|$)/.test(u)) ridersRes = { url: u, body: await r.json().catch(() => null) };
        }
        let body = '';
        if (r.status() >= 400) body = (await r.text().catch(() => '')).slice(0, 300).replace(/\s+/g, ' ');
        net.push(r.status() + ' ' + r.request().method() + ' ' + r.url().split('?')[0] + (body ? '  ' + body : ''));
      } catch (e) {}
    });
    page.on('requestfailed', r => { net.push('FAIL ' + r.url().split('?')[0] + ' ' + ((r.failure() || {}).errorText || '')); });
    page.on('console', m => { if (m.type() === 'error') net.push('CONSOLE ' + m.text().slice(0, 300)); });
    const saveNet = () => { try { fs.writeFileSync(path.join(DIR, 'last-net.txt'), net.join('\n')); } catch (e) {} };
    await page.goto(URL_LIVE, { waitUntil: 'domcontentloaded', timeout: 60000 });
    let ok = true;
    try {
      await page.waitForFunction(() => /수락률[^%]{0,20}?\d[\d.,]*\s*%/.test(document.body.innerText.replace(/\s+/g, ' ')), null, { timeout: 45000 });
    } catch (e) { ok = false; }
    await page.waitForTimeout(1500);
    await closeNotice(page);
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
        saveNet();
        log('데이터 요청 기록 (last-net.txt):\n' + net.slice(0, 40).join('\n'));
        await page.screenshot({ path: path.join(DIR, 'last-error.png') }).catch(() => {});
      }
      return;
    }
    if (process.argv.includes('--probe')) { await probe(page); return; }
    // 거점이 여러 개면 하나씩 바꿔 가며 읽음 (config.json sites, 없으면 지금 보이는 화면 하나만)
    const sites = Array.isArray(cfg.sites) && cfg.sites.length ? cfg.sites : [''];
    let sent = 0;
    const hs = histState();
    const bfM = process.argv.map(x => /^--backfill(?:=(\d+))?$/.exec(x)).find(Boolean);
    const bfArg = bfM ? (bfM[1] ? Math.max(1, Math.min(90, +bfM[1])) : true) : 0;
    for (const site of sites) {
      if (site && !(await switchSite(page, site))) {
        log('[' + site + '] 거점으로 바꾸지 못함 — 협력사 변경 화면이 예상과 다를 수 있음');
        await page.screenshot({ path: path.join(DIR, 'last-error.png'), fullPage: true }).catch(() => {});
        continue;
      }
      const t2 = site ? await page.evaluate(() => document.body.innerText) : text;
      fs.writeFileSync(path.join(DIR, site ? 'last-page-' + sites.indexOf(site) + '.txt' : 'last-page.txt'), page.url() + '\n\n' + t2);
      const vals = parse(t2);
      if (!looksValid(vals)) { log('[' + (site || '기본') + '] 숫자를 찾지 못함 — last-page 파일 확인'); continue; }
      // 기사별: 표를 한 페이지에 다 보이게 한 뒤(가능하면) 표 글자를 읽고, API 응답에서 라이더 ID·휴대폰번호를 붙임
      let riders = [];
      try {
        await showAllRiders(page);
        const tbl = await page.evaluate(readRiderTableInPage);
        riders = parseRiderTable(tbl);
        if (ridersRes) { dumpRiders(ridersRes, DIR, site ? sites.indexOf(site) : 0, site || '기본'); enrichRiders(riders, ridersRes.body); }
        // 라이더 ID·휴대폰번호는 목록 응답에 없어서(2026-12-07 확인) '라이더 상세' 창에서 읽음. 한 번 읽은 기사는 이 PC/서버의 rider-cache.json 에 두고 재사용
        await riderDetails(page, riders);
        const total = ((await page.evaluate(() => document.body.innerText)).match(/총\s*(\d+)\s*명/) || [])[1];
        log('[' + (site || '기본') + '] 기사 ' + riders.length + '명 읽음' + (total ? ' / 화면 합계 ' + total + '명' : '') +
          (tbl ? '' : ' (표를 못 찾음)') + ' · 라이더ID ' + riders.filter(x => x.id).length + '명 · 휴대폰 ' + riders.filter(x => x.ph).length + '명');
        if (tbl && !riders.length) log('표 머리글: ' + JSON.stringify(tbl.cols));
      } catch (e) { log('기사별 읽기 실패', e.message); }
      const body = site ? { site, vals, riders } : { vals, riders };
      if (quiet) body.quiet = true;
      const r = await post(body, cfg.key);
      sent++;
      let pushed = ''; try { const j = JSON.parse(r.text); pushed = j.pushed != null ? ' · 앱 알림 ' + j.pushed + '명' : ''; } catch (e) {}
      log('[' + (site || '기본') + '] 보냄', r.status, '수락률', vals.acc + '%', '완료', vals.done, '거절', vals.rej, '취소', vals.can + pushed + (r.status >= 300 ? ' | 응답 ' + r.text.slice(0, 120) : ''));
      // 지난 날짜 채우기: 하루 한 번(거점마다), 끊겼다 이어지면 끊긴 기간만큼. 'node fetch.js --backfill=14' 처럼 직접 시킬 수도 있음
      if (r.status < 300) {
        const today = histDates(1).length ? new Date(Date.parse(histDates(1)[0]) + 864e5).toISOString().slice(0, 10) : '';
        const fk = site || '기본';
        if (bfArg || (hs.fill || {})[fk] !== today) {
          const nDays = bfArg ? (bfArg === true ? 7 : bfArg) : histDays(hs.lastOk);
          if (await backfill(page, site, histDates(nDays), cfg.key)) { hs.fill = hs.fill || {}; hs.fill[fk] = today; }
        }
      }
    }
    if (apiSeen.size) log('배민 데이터 주소들:\n  ' + [...apiSeen].join('\n  '));
    // 쿠키가 갱신됐으면 저장해 두어 로그인 상태를 오래 유지
    if (sent) {
      hs.lastOk = Date.now();
      try { fs.writeFileSync(HIST_STATE, JSON.stringify(hs)); } catch (e) {}
      await ctx.storageState({ path: statePath }); fs.chmodSync(statePath, 0o600);
      const ss = await page.evaluate(() => JSON.stringify(Object.assign({}, sessionStorage))).catch(() => '');
      if (ss && ss.length > 2) { fs.writeFileSync(sessPath, ss); fs.chmodSync(sessPath, 0o600); }
    }
  } finally {
    await browser.close();
  }
}

// 자동 실행(--auto, crontab·작업 스케줄러)은 24시간 30분마다 수집(사용자 2026-12-10 '라이더는 24시간 운영, 데이터가 쌓여야').
// 기사 앱 알림은 한국 시간 09:00~24:00 에만, 밤(00:15~08:59)에는 숫자만 저장(quiet). 수집이 곧 로그인 유지도 됨
const quiet = process.argv.includes('--auto') && !inWindow();
if (quiet) log('밤 시간 — 수집만 하고 기사 알림은 안 보냄');
main(quiet).catch(e => { log('오류', e && e.message); process.exitCode = 1; });
