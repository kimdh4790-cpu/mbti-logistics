// 쿠팡이츠 파트너 화면 안에서 실행 (사용자가 직접 로그인해 둔 평범한 브라우저 탭)
// 실시간 현황 / 라이더 현황 화면이 다 그려지면 글자·표를 읽어 bg.js 로 넘김. 화면을 바꾸거나 숨기는 일은 하지 않음
'use strict';
(() => {
  // 이미 돌고 있으면 그만. 단 2분 넘게 멈춰 있던 것(폰이 화면을 재웠던 경우)은 다시 시작
  if (window.__dwCpExt && Date.now() - window.__dwCpExt < 120e3) return;
  window.__dwCpExt = Date.now();
  const P = globalThis.CpParse;
  if (!P) return;
  // 화면 글자. 쿠팡 화면은 빈칸이 특수 공백(nbsp·폭 없는 공백)일 수 있어 보통 빈칸으로 바꿈 (1.0.5 폰: '오늘의 실적' 이 있는데 못 찾음)
  const nrm = x => String(x || '').replace(/[\u200b-\u200d\u2060\ufeff\u00ad]/g, '').replace(/[\u00a0\u2000-\u200a\u202f\u205f\u3000]/g, ' ');
  const body = () => (document.body ? nrm(document.body.innerText) : '');
  const tx = e => nrm(e.textContent).replace(/\s+/g, ' ').trim();
  const isDash = t => /피크타임별\s*현황/.test(t) && /목표\s*\/\s*완료/.test(t);
  // 못 읽었을 때 팝업에 보여 줄 단서 (화면 글자 자체는 보내지 않음)
  const diag = t => ({ path: location.pathname.slice(0, 60), len: t.length, peak: /피크타임/.test(t), tgt: /목표\s*\/\s*완료/.test(t),
    today: /오늘의\s*실적/.test(t), denied: /Access Denied|접근이 거부/i.test(t), login: isLogin(t), hidden: document.hidden });
  const isRiders = t => /라이더\s*현황/.test(t) && /(거절\s*\/\s*무시|순서\s*미준수)/.test(t);
  const isLogin = t => /login|signin|auth/i.test(location.href) || (/(로그인|비밀번호|인증번호)/.test(t) && !/로그아웃/.test(t));
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  // 멈췄을 때 원인이 보이게: 단계 이름 + 그때 화면 글자 앞부분(숫자 7자리 이상은 가림 = 연락처 안 남김)
  const snip = () => body().replace(/\s+/g, ' ').replace(/\d[\d-]{6,}/g, '#').slice(0, 90);
  const step = x => { window.__dwCpExt = Date.now(); send({ kind: 'step', step: x, snip: snip(), t: Date.now() }); };
  const send = m => { try { const p = chrome.runtime.sendMessage(m); if (p && p.catch) p.catch(() => {}); } catch (e) {} };
  // 뒤쪽에 인사(팝업 '화면 연결 O' 용, 답은 안 기다림)
  send({ kind: 'hello', path: location.pathname.slice(0, 60) });
  // 1.1.28: 화면이 로그인/2단계 인증이면 수집을 기다리지 말고 바로 알림 → 뒤쪽(bg.js)이 autoLogin 으로 메일 요청까지 시작
  try { const _b0 = body(); if (!isDash(_b0) && isLogin(_b0)) send({ kind: 'login', otp: /2단계|인증\s*(번호|코드)|이메일로\s*인증|OTP/i.test(_b0), url: location.origin + location.pathname }); } catch (e) {}
  // 30분 차례로 연 화면이면 full (그때만 탭·버튼을 눌러 거점별·라이더까지 읽음. 사람이 볼 때는 누르지 않음)
  // 1.0.3 폰에서 뒤쪽 답(sendResponse)이 안 와 멈춤 → 저장소를 직접 봄, 3초 안에 못 보면 full 로
  const withTimeout = (p, ms, dflt) => Promise.race([p, new Promise(r => setTimeout(() => r(dflt), ms))]);
  const decideFull = () => withTimeout((async () => {
    try {
      const s = await chrome.storage.local.get(['want', 'fullFor', 'fullN']);
      const n = s.fullFor === s.want ? (s.fullN || 0) : 0;
      const full = !!(s.want && Date.now() - s.want < 5 * 60e3 && n < 3);
      if (full) await chrome.storage.local.set({ fullFor: s.want, fullN: n + 1 });
      return full;
    } catch (e) { return true; }
  })(), 3000, true);

  // 화면 글자가 바뀔 때마다 확인 (뒤쪽 탭은 타이머가 느려져서 MutationObserver 로)
  function waitFor(test, ms) {
    return new Promise(done => {
      if (test()) return done(true);
      // 화면이 계속 바뀌는 페이지에서 매번 글자를 다 읽으면 폰이 버벅여서 0.5초에 한 번만 확인
      let fin = false, last = 0, pend = null;
      const end = v => { if (fin) return; fin = true; ob.disconnect(); clearTimeout(to); clearInterval(iv); clearTimeout(pend); done(v); };
      const probe = () => { pend = null; last = Date.now(); if (test()) end(true); };
      const ob = new MutationObserver(() => { if (fin || pend) return; const w = Math.max(0, 500 - (Date.now() - last)); pend = setTimeout(probe, w); });
      ob.observe(document.documentElement, { childList: true, subtree: true, characterData: true });
      const iv = setInterval(probe, 2000);
      const to = setTimeout(() => end(test()), ms);
    });
  }

  // 라이더 표가 'n명씩 보기' 로 나뉘어 있으면 가장 많이 보이는 쪽으로 (cp-fetch.js pickMaxRows 와 같은 일)
  async function pickMaxRows() {
    try {
      const vis = el => !!(el && el.offsetParent !== null);
      const all = () => [...document.querySelectorAll('button,div,span,li,[role=option]')].filter(e => e.children.length === 0 || e.getAttribute('role') === 'option');
      const cur = all().find(e => /^\s*\d+명씩 보기\s*$/.test(e.textContent) && vis(e));
      if (!cur) return;
      const n0 = +(cur.textContent.match(/\d+/) || [0])[0];
      cur.click();
      await sleep(700);
      let best = null, bn = n0;
      for (const o of all()) {
        if (o === cur || !vis(o)) continue;
        const m = o.textContent.match(/^\s*(\d+)명씩 보기\s*$/);
        if (m && +m[1] > bn) { best = o; bn = +m[1]; }
      }
      if (best) { best.click(); await sleep(2000); }
      else document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    } catch (e) {}
  }

  // 화면 위쪽 버튼(거점 탭 전체/동래중앙(Z)/수영중앙, 실시간 현황·라이더 현황 버튼)을 글자로 찾음. 보이는 것만
  const vis = el => { const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0; };
  function btn(text, topOnly) {
    const c = [...document.querySelectorAll('button,a,li,div,span,p,[role=tab]')]
      .filter(e => tx(e) === text && vis(e) && ![...e.children].some(k => tx(k) === text));
    const ok = topOnly ? c.filter(e => e.getBoundingClientRect().top + window.scrollY < 260) : c;
    return ok[0] || null;
  }
  // 누르고 화면 글자가 바뀌길 기다림 (최대 8초) + 다 그려질 때까지 잠깐
  async function press(el) {
    const before = body();
    el.click();
    await waitFor(() => body() !== before, 6000);
    await sleep(2000);
  }
  // 거점 이름 = '전체' 탭과 같은 줄의 다른 탭 글자 (고정하지 않음: 거점이 늘면 자동)
  // 거점 이름 = '전체' 탭과 같은 높이에 있는 글자 칸들 (1.0.5 폰: 탭 묶음이 한 덩어리로 잡혀 '동래중앙(Z)수영중앙' 이 됨 → 낱개 글자 칸만)
  function hubNames() {
    const all = btn('전체', true);
    if (!all) return [];
    const r0 = all.getBoundingClientRect(), mid = r0.top + r0.height / 2;
    const out = [];
    for (const e of document.querySelectorAll('button,a,li,div,span,p,[role=tab]')) {
      if (!vis(e) || e === all) continue;
      const t = tx(e);
      if (!t || t === '전체' || t.length > 20) continue;
      // 자식 중에 글자가 있는 칸이 있으면(묶음) 건너뜀 → 맨 안쪽 글자 칸만
      if ([...e.children].some(k => tx(k))) continue;
      const r = e.getBoundingClientRect();
      if (Math.abs(r.top + r.height / 2 - mid) > Math.max(12, r0.height / 2)) continue;
      if (r.left < r0.left) continue;
      if (!out.includes(t)) out.push(t);
    }
    return out.slice(0, 10);
  }
  // 아래쪽이 스크롤해야 그려지는 화면일 수 있어 한 번 끝까지 내렸다 올림
  async function scrollAll() {
    try {
      const H = document.documentElement.scrollHeight;
      for (let y = 0; y < H; y += Math.max(300, window.innerHeight * 0.8)) { window.scrollTo(0, y); await sleep(250); }
      window.scrollTo(0, H); await sleep(600); window.scrollTo(0, 0); await sleep(400);
    } catch (e) {}
  }
  // 못 읽었을 때: 화면 글자 전체를 저장(연락처처럼 7자리 넘는 숫자는 가림) → 팝업 '화면 글자 복사' 로 받아 파서를 맞춤
  async function keepText(tag) {
    try { await chrome.storage.local.set({ dbgText: '[' + tag + '] ' + location.pathname + '\n' + body().replace(/\d[\d-]{6,}/g, '#').slice(0, 20000), dbgAt: Date.now() }); } catch (e) {}
  }

  // '시간대별 기록' 표의 시간 칸과 '피크타임' 딱지를 자리(가로 위치)로 맞춤. 읽기만 함
  function readPkSlots() {
    const all = Array.from(document.body.querySelectorAll('*')).filter(e => !e.children.length);
    const tms = all.filter(e => /^\d{1,2}:\d{2}$/.test(tx(e))).map(e => ({ e, r: e.getBoundingClientRect() })).filter(x => x.r.width > 0);
    // 같은 줄 = 같은 표 줄(tr). 표가 아니면 세로 위치가 비슷한 것끼리(딱지가 있는 칸은 시간이 조금 아래로 밀림)
    const rows = new Map(); tms.forEach(x => { const k = x.e.closest('tr') || Math.round(x.r.top / 40); if (!rows.has(k)) rows.set(k, []); rows.get(k).push(x); });
    const row = Array.from(rows.values()).sort((a, b) => b.length - a.length)[0] || [];
    if (row.length < 3) return [];
    const y = row[0].r.top;
    const bd = all.filter(e => tx(e) === '피크타임').map(e => { const c = e.closest('th,td'); return (c && tx(c) === '피크타임' ? c : e).getBoundingClientRect(); }).filter(r => r.width > 0 && Math.abs(r.top - y) < 90);
    return row.sort((a, b) => a.r.left - b.r.left).map(x => {
      const c = (x.e.closest('th,td') || x.e).getBoundingClientRect(), mid = x.r.left + x.r.width / 2;
      return { t: tx(x.e), pk: bd.some(b => { const bm = b.left + b.width / 2; return (bm >= c.left && bm <= c.right) || (mid >= b.left && mid <= b.right); }) };
    });
  }
  let pkSeen = '';
  function dashNow() {
    const v = P.parseDash(body());
    try { const sl = readPkSlots(), mp = P.pkRanges(sl); P.applyTm(v, mp);
      const d = sl.length + '칸 · 딱지 ' + sl.filter(x => x.pk).map(x => x.t).join(',') + ' → ' + (Object.keys(mp).map(k => k + ' ' + mp[k]).join(' / ') || '못 읽음(기본값)');
      if (d !== pkSeen) { pkSeen = d; chrome.storage.local.set({ pkTm: { at: Date.now(), d: d.slice(0, 400) } }); } } catch (e) {}
    return v;
  }

  async function readDash() {
    const t = body();
    const vals = P.parseDash(t);
    if (!P.looksValid(vals)) return null;
    vals.hubs = P.parseHubTable(P.findTable(P.readTablesInPage(), /거절율/));
    return vals;
  }

  // 결과를 본체에 보내고 + 저장소에도 직접 적어 둠(본체가 메시지를 못 받아도 3분 확인 때 보냄)
  async function save(vals, sites, riders, done) {
    const up = { dash: { at: Date.now(), vals, sites: sites || null } };
    if (riders) up.riders = { at: Date.now(), list: riders };
    try { await chrome.storage.local.set(up); } catch (e) {}
    send({ kind: 'dash', vals, sites, riders, partial: !done });
  }
  // 거점별 숫자를 더해 전체를 만듦 ('전체' 탭에는 오늘의 실적·피크 숫자가 없고 협력사 표만 있음, 2026-12-15 폰)
  function sumSites(sites) {
    const v = P.parseDash('');
    const L = Object.values(sites);
    if (!L.length) return null;
    const add = (a, b) => (b == null ? a : (a == null ? 0 : a) + b);
    const r1 = x => Math.round(x * 10) / 10;
    for (const k of ['asg', 'proc', 'left', 'rejN', 'canB', 'canA']) for (const x of L) v.today[k] = add(v.today[k], x.today[k]);
    for (const k of ['asg', 'proc', 'left', 'rejN', 'canB', 'canA']) if (v.today[k] != null) v.today[k] = r1(v.today[k]);
    if (v.today.asg) v.today.pct = r1(v.today.proc / v.today.asg * 100);
    for (const x of L) for (const p of x.peaks) {
      let o = v.peaks.find(q => q.n === p.n);
      if (!o) { o = { n: p.n, pct: null, left: null, tg: null, done: null, st: '' }; v.peaks.push(o); }
      o.tg = add(o.tg, p.tg); o.done = add(o.done, p.done); o.left = add(o.left, p.left); if (p.tm && !o.tm) o.tm = p.tm;
    }
    for (const o of v.peaks) { ['tg', 'done', 'left'].forEach(k => { if (o[k] != null) o[k] = r1(o[k]); }); if (o.tg) o.pct = r1(o.done / o.tg * 100); }
    v.agg = true;
    return v;
  }
  const errs = [];
  const tryStep = async (name, fn) => { try { return await fn(); } catch (e) { errs.push(name + ': ' + String(e && e.message || e).slice(0, 60)); step(name + ' 오류'); return null; } };

  async function run() {
    step('화면 기다리는 중');
    // 다 그려졌다는 조건을 느슨하게: 거점 화면(오늘의 실적·피크) 또는 전체 화면(협력사 표) 또는 라이더 표
    const looseDash = t => isDash(t) || (/오늘의\s*실적/.test(t) && /배정\s*물량/.test(t));
    const hubBoard = t => /오늘\s*누적\s*현황/.test(t) || (/협력사/.test(t) && /현재\s*시간대\s*현황/.test(t));
    const any = t => looseDash(t) || hubBoard(t) || isRiders(t);
    const ready = await waitFor(() => any(body()), 40000);
    step(ready ? '화면 보임' : '40초 지나 보이는 대로 읽음');
    const t0 = body();
    if (!ready && isLogin(t0)) return send({ kind: 'login', otp: /2단계|인증\s*(번호|코드)|이메일로\s*인증|OTP/i.test(t0), url: location.origin + location.pathname });
    if (!ready) await keepText('40초 기다림');
    await sleep(2500);
    const names = hubNames();
    const full = await decideFull();
    if (!full) {
      // 사람이 직접 연 화면: 누르지 않음. 거점 탭이 있으면 보내지 않음(1시간 차례에 보냄)
      if (names.length) { step('사람이 보는 화면이라 안 누름'); return; }
      const v = dashNow();
      if (!P.looksValid(v)) return send({ kind: 'bad', diag: Object.assign(diag(body()), { snip: snip() }) });
      v.hubs = P.parseHubTable(P.findTable(P.readTablesInPage(), /거절율/));
      return save(v, null, null, true);
    }
    try { window.scrollTo(0, 0); } catch (e) {}
    // 1) 전체 탭: 협력사 표(거점 목록·거절율 등)
    step('전체 읽는 중');
    const allTab = btn('전체', true);
    if (allTab && names.length) await tryStep('전체 탭', () => press(allTab));
    const hubs = (await tryStep('협력사 표', () => P.parseHubTable(P.findTable(P.readTablesInPage(), /거절율/)))) || [];
    // 거점 목록은 협력사 표에 있는 이름을 우선 (위쪽 탭 줄에 다른 글자가 섞여도 안전)
    if (hubs.length) { const tn = hubs.map(h => h.n).filter(n => btn(n, true)); if (tn.length) names.splice(0, names.length, ...tn); }
    const allV = dashNow();
    // 2) 거점 탭마다: 오늘의 실적·시간대별 + 라이더 현황
    const sites = {}, riders = [], seen = new Set();
    for (const nm of names) {
      step('거점 ' + nm);
      const b = btn(nm, true);
      if (!b) { errs.push(nm + ' 탭 못 찾음'); continue; }
      await tryStep(nm + ' 탭', () => press(b));
      await waitFor(() => looseDash(body()), 15000);
      await scrollAll();
      const sv = dashNow();
      if (P.looksValid(sv)) sites[nm] = sv; else { errs.push(nm + ' 숫자 없음'); await keepText(nm + ' 숫자 없음'); }
      const cur = sumSites(sites) || (P.looksValid(allV) ? allV : null);
      if (cur) { cur.hubs = hubs.length ? hubs : names.map(n => ({ n })); await save(cur, sites, riders.length ? riders : null, false); }
      // 거점 '라이더 현황' 버튼 화면은 오프라인 라이더 이름 목록뿐(2026-12-15 폰) → 기사별은 아래 시계 메뉴 표에서 읽음
    }
    // 전체 탭으로 돌려 둠
    const a2 = btn('전체', true); if (a2 && names.length) await tryStep('전체 복귀', () => press(a2));
    // 전체 숫자는 거점 숫자를 더한 값을 먼저 씀. '전체' 탭 글자는 저녁에 다른 칸(현재 시간대 등)을 집어 6.9%·배정 35처럼 틀린 적 있음 (2026-12-16 19:05 폰, 거점 합은 43.5%)
    const vals = sumSites(sites) || (P.looksValid(allV) ? allV : null);
    if (!vals) await keepText('숫자 없음');
    if (!vals) return send({ kind: 'bad', diag: Object.assign(diag(body()), { snip: snip(), err: errs.join(' / ').slice(0, 120) }) });
    vals.hubs = hubs.length ? hubs : names.map(n => ({ n }));
    // 3) 아래 메뉴 두 번째(시계) = 전체 라이더 표 (사용자 2026-12-15 "두번째 시계표시도 읽어야 기사별 나와")
    //    먼저 거점 숫자는 저장(3분 뒤 보냄), 라이더 표를 읽으면 같이 보냄. 새 페이지로 넘어가도 저장소 ridersWant 로 이어 읽음
    // 시계 메뉴를 못 찾으면 그 메뉴 주소(/page/rider-performance, 2026-12-15 폰에서 확인)로 바로 감
    const items = navItems();
    await save(vals, sites, riders.length ? riders : null, false);
    const nd = navDesc();
    try { await chrome.storage.local.set({ ridersWant: { at: Date.now(), hub: riders.length, nav: nd.slice(0, 300) }, navInfo: { at: Date.now(), n: items.length, desc: nd.slice(0, 200) } }); } catch (e) {}
    step('기사별(시계) 화면으로' + (errs.length ? ' (일부 오류: ' + errs.join(' / ').slice(0, 50) + ')' : ''));
    const before = location.href + '|' + body().slice(0, 300);
    if (items[1]) { try { goNav(items[1]); } catch (e) {} }
    else location.assign(location.origin + '/page/rider-performance');
    const moved = await waitFor(() => (location.href + '|' + body().slice(0, 300)) !== before, 8000);
    if (!moved && items[1]) location.assign(location.origin + '/page/rider-performance');
    await sleep(2500);
    return readRiderPage();
  }
  // 시계 메뉴 화면: 협력사·이름·상태·거절/무시·취소·완료 표. 연락처는 연결용으로만 보내고 서버는 저장 안 함
  // ── 지난 날짜 다시 읽기 (사용자 2026-12-26 "풀린 시점부터 다시 끌어오게"): 라이더 현황의 날짜 줄('12.26 6:00 ~ 12.27 5:59 (오늘) ▼')을 펼쳐
  // 지난 날을 골라 그날 기사별 거절·취소·완료를 읽음. 날짜 고르기만 누름(쿠팡 값은 안 바꿈). 다 읽으면 오늘로 돌려 둠
  const DL_RE = /(\d{1,2})\.(\d{1,2})\s*0?6:00\s*[~\-–]\s*(\d{1,2})\.(\d{1,2})\s*0?5:59/;
  const cpToday = () => new Date(Date.now() + 3 * 3600e3).toISOString().slice(0, 10); // 쿠팡 하루 = 한국 06시 시작
  const dlKey = t => {
    const m = DL_RE.exec(String(t || '')); if (!m) return '';
    const td = cpToday(); let y = +td.slice(0, 4); if (+m[1] > +td.slice(5, 7) + 1) y--;
    return y + '-' + String(+m[1]).padStart(2, '0') + '-' + String(+m[2]).padStart(2, '0');
  };
  const isTodayTxt = t => /오늘/.test(t) || dlKey(t) === cpToday();
  // 날짜 범위 글자가 든 가장 안쪽 칸들 (표 안은 뺌). 맨 앞 것이 지금 골라진 날짜 줄
  function dateEls() {
    const out = [];
    for (const e of document.querySelectorAll('body *')) {
      if (e.children.length > 8 || e.closest('table')) continue;
      const t = tx(e); if (t.length > 60 || !DL_RE.test(t)) continue;
      if ([...e.children].some(k => DL_RE.test(tx(k))) || !vis(e)) continue;
      out.push(e);
    }
    return out;
  }
  const dateSel = () => [...document.querySelectorAll('select')].find(s => [...s.options].some(o => DL_RE.test(nrm(o.textContent)))) || null;
  const curTxt = () => { const s = dateSel(); if (s) return s.selectedOptions[0] ? tx(s.selectedOptions[0]) : ''; const l = dateEls()[0]; return l ? tx(l) : ''; };
  const tblSig = () => { const b = [...document.querySelectorAll('table tbody')].map(e => tx(e).slice(0, 1500)).join('|'); return b || body().replace(DL_RE, '').slice(0, 3000); };
  const leafSet = () => { const s = new Set(); for (const e of document.querySelectorAll('body *')) { if (e.children.length || e.closest('table')) continue; const t = tx(e); if (t && t.length <= 24 && vis(e)) s.add(t); } return s; };
  // ── 1.1.36 날짜 목록 열기·고르기를 넓힘 (2026-12-26 실제 쿠팡 화면: "날짜 줄은 찾았지만 목록이 안 열림")
  // 여는 법: 그냥 누르기 → 손가락처럼 누르기(pointer·mouse 순서) → 글쇠(Enter·Space·↓) 를 차례로, 열렸으면 거기서 멈춤
  // 고를 칸: 'M.D 6:00 ~ M.D 5:59' 뿐 아니라 'M.D'·'M월 D일'·'YYYY-MM-DD'·'어제', 달력(날짜 숫자 칸)도 알아봄
  // 틀린 날을 읽지 않게 하는 장치는 그대로: 고른 뒤 날짜 줄이 그 날짜로 바뀌고 표가 바뀐 것을 확인해야만 보냄
  let dateCfgRe = null;
  try { chrome.storage.local.get('cfg').then(g => { try { const r = g && g.cfg && g.cfg.dateOptRe; if (r) dateCfgRe = new RegExp(r); } catch (e) {} }); } catch (e) {}
  const dayAdd = (key, n) => new Date(Date.parse(key + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10);
  const mdKey = (mo, dd) => { mo = +mo; dd = +dd; if (!(mo >= 1 && mo <= 12 && dd >= 1 && dd <= 31)) return ''; const td = cpToday(); let y = +td.slice(0, 4); if (mo > +td.slice(5, 7) + 1) y--; return y + '-' + String(mo).padStart(2, '0') + '-' + String(dd).padStart(2, '0'); };
  // 글자 → 날짜(YYYY-MM-DD). 범위 글자는 앞 날짜. 오늘보다 뒤거나 62일보다 앞이면 버림
  function optDate(t) {
    t = String(t || ''); let d = dlKey(t), m;
    if (!d && dateCfgRe && (m = dateCfgRe.exec(t))) d = mdKey(m[1], m[2]);
    if (!d && /오늘/.test(t)) d = cpToday();
    if (!d && /어제/.test(t)) d = dayAdd(cpToday(), -1);
    if (!d && (m = /(20\d{2})\s*[-./년]\s*(\d{1,2})\s*[-./월]\s*(\d{1,2})/.exec(t))) d = m[1] + '-' + String(+m[2]).padStart(2, '0') + '-' + String(+m[3]).padStart(2, '0');
    if (!d && (m = /(?:^|[^\d:])(\d{1,2})\s*[./월]\s*(\d{1,2})(?![\d:])/.exec(t))) d = mdKey(m[1], m[2]);
    if (!d || d > cpToday() || d < dayAdd(cpToday(), -62)) return '';
    return d;
  }
  const leafEls = () => { const s = []; for (const e of document.querySelectorAll('body *')) { if (e.closest('table')) continue; if (e.children.length && !/^(LI|BUTTON|A|OPTION)$/.test(e.tagName) && !e.getAttribute('role')) continue; if (e.children.length > 3) continue; const t = tx(e); if (t && t.length <= 44 && vis(e)) s.push(e); } return s; };
  function tap(el) {
    const r = el.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2;
    let t = document.elementFromPoint(x, y); if (!t || !(el.contains(t) || t.contains(el))) t = el;
    const o = { bubbles: true, cancelable: true, composed: true, clientX: x, clientY: y, view: window, button: 0, pointerType: 'touch', isPrimary: true };
    try { t.dispatchEvent(new PointerEvent('pointerdown', o)); t.dispatchEvent(new MouseEvent('mousedown', o)); t.dispatchEvent(new PointerEvent('pointerup', o)); t.dispatchEvent(new MouseEvent('mouseup', o)); } catch (e) {}
    try { t.click(); } catch (e) {}
  }
  function keyOpen(el, key) { try { if (el.focus) el.focus(); const o = { key, code: key === ' ' ? 'Space' : key, bubbles: true, cancelable: true }; el.dispatchEvent(new KeyboardEvent('keydown', o)); el.dispatchEvent(new KeyboardEvent('keyup', o)); } catch (e) {} }
  // 새로 나타난 칸에서 고를 날짜들을 찾음. 달력이면 날짜 숫자 칸(이번 달)으로
  function newOpts(had, lineTxt) {
    const fresh = leafEls().filter(e => !had.has(e));
    const out = [], seen = new Set();
    for (const e of fresh) { const t = tx(e); if (t === lineTxt && !DL_RE.test(t)) continue; const d = optDate(t); if (d && !seen.has(d + '|' + t)) { seen.add(d + '|' + t); out.push({ e, txt: t.slice(0, 44), d }); } }
    if (out.length) return { opts: out, cal: false, fresh };
    const days = fresh.filter(e => /^\d{1,2}일?$/.test(tx(e)) && +tx(e).replace('일', '') >= 1 && +tx(e).replace('일', '') <= 31);
    if (days.length >= 20) {
      const td = cpToday(), tdD = +td.slice(8, 10), by = {};
      days.forEach(e => { const n = +tx(e).replace('일', ''); (by[n] = by[n] || []).push(e); });
      // 앞 달 끝·다음 달 처음 날짜가 같이 보이는 달력: 큰 날짜는 뒤쪽 칸, 작은 날짜는 앞쪽 칸이 이번 달
      for (let n = 1; n <= tdD; n++) { const L = by[n]; if (!L) continue; const e = n > 15 ? L[L.length - 1] : L[0]; const d = td.slice(0, 8) + String(n).padStart(2, '0'); out.push({ e, txt: (n === tdD ? '오늘 ' : '') + d.slice(5).replace('-', '.'), d }); }
      return { opts: out, cal: true, fresh };
    }
    return { opts: [], cal: false, fresh };
  }
  const domOf = e => { const L = []; for (let p = e, i = 0; p && p !== document.body && i < 4; p = p.parentElement, i++) L.push((p.tagName || '').toLowerCase() + (p.getAttribute('role') ? '[' + p.getAttribute('role') + ']' : '') + (typeof p.className === 'string' && p.className ? '.' + p.className.split(/\s+/)[0].slice(0, 24) : '')); return L.join(' < '); };
  // 날짜 줄을 눌러 고를 수 있는 날짜 목록을 엶. info 를 주면 어떻게 열렸는지·안 열리면 새로 보인 글자를 단서로 남김
  async function pickOpen(info) {
    const sel = dateSel();
    if (sel) return { sel, opts: [...sel.options].map(o => ({ o, txt: tx(o).slice(0, 44), d: dlKey(tx(o)) || optDate(tx(o)) })).filter(x => x.d) };
    const line = dateEls()[0]; if (!line) return { opts: [] };
    // 목록이 이미 열려 있으면(닫기가 안 먹은 화면) 다시 누르지 않고 그대로 씀
    { const all = dateEls(); if (all.length > 1) return { opts: all.slice(1).map(e => ({ e, txt: tx(e).slice(0, 44), d: dlKey(tx(e)) })).filter(x => x.d) }; }
    const lt = tx(line);
    // 1.1.36 실제 쿠팡 화면(2026-12-26 기록): 날짜 줄을 누르면 '날짜 선택 · 12월 26일 · 12월 25일 … · 선택 완료' 판이 뜸. Esc 로 안 닫힐 수 있어, 이미 떠 있으면 그대로 씀
    { const r0 = newOpts(new Set([line]), lt); if (confirmBtn() && r0.opts.length >= 3) { if (info) info.how = 'open'; return { opts: r0.opts, cal: r0.cal }; } }
    const had = new Set(leafEls()), leaf0 = info ? leafSet() : null;
    if (info) info.dom = domOf(line);
    const tries = [line.closest('button,[role=button],[role=combobox],a,label') || line];
    if (tries[0] !== line) tries.push(line);
    const par = line.parentElement;
    if (par) for (const k of par.children) if (k !== line && !k.contains(line) && vis(k) && tx(k).length < 3) tries.push(k); // 옆의 펼침 화살표
    let res = { opts: [] }, how = '';
    const opened = async ms => { let r = null; await waitFor(() => { r = newOpts(had, lt); return r.opts.some(o => o.txt !== lt); }, ms); return r && r.opts.some(o => o.txt !== lt) ? r : null; };
    outer:
    for (const el of tries.slice(0, 3)) {
      const ways = [['click', () => { try { el.click(); } catch (e) {} }], ['tap', () => tap(el)], ['Enter', () => keyOpen(el, 'Enter')], ['Space', () => keyOpen(el, ' ')], ['Down', () => keyOpen(el, 'ArrowDown')]];
      for (const w of ways) {
        w[1]();
        const r = await opened(w[0] === 'click' || w[0] === 'tap' ? 2200 : 900);
        if (r) { res = r; how = w[0] + (el === line ? '' : el === tries[0] ? '^' : '>'); break outer; }
      }
    }
    if (info) { info.how = how; if (res.cal) info.cal = true; }
    if (!res.opts.length && info) { const now = leafSet(); info.newTxt = [...now].filter(t => !leaf0.has(t)).slice(0, 30).map(x => mask(x)); }
    return { opts: res.opts, cal: res.cal };
  }
  // [선택 완료]·[확인]·[적용] 단추 (표 밖, 글자가 딱 그것인 가장 안쪽 칸)
  const CONFIRM_RE = /^(선택\s*완료|확인|적용|조회)$/;
  function confirmBtn() { for (const e of document.querySelectorAll('button,[role=button],a,div,span,p')) { if (e.closest('table') || !vis(e)) continue; const t = tx(e); if (t.length <= 6 && CONFIRM_RE.test(t) && ![...e.children].some(k => CONFIRM_RE.test(tx(k)))) return e.closest('button,[role=button],a') || e; } return null; }
  // 닫기: Esc → 그래도 날짜 판이 떠 있으면 [선택 완료](아무것도 안 바꾼 채 누르면 지금 날짜 그대로)
  async function pickClose() {
    try { document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); } catch (e) {}
    await sleep(400);
    const b = confirmBtn(); if (b) { try { b.click(); } catch (e) {} await sleep(600); }
  }
  // 목록에서 want 에 맞는 날짜를 고르고, 날짜 줄이 okLine 이 될 때까지 기다림
  async function pickDate(want, okLine) {
    const pk = await pickOpen(null);
    const o = pk.opts.find(want);
    if (!o) { await pickClose(); return false; }
    if (pk.sel) {
      try { Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set.call(pk.sel, o.o.value); } catch (e) { pk.sel.value = o.o.value; }
      pk.sel.dispatchEvent(new Event('input', { bubbles: true })); pk.sel.dispatchEvent(new Event('change', { bubbles: true }));
    } else {
      const el = o.e.closest('li,[role=option],[role=menuitem],[role=gridcell],button,a,label') || o.e;
      const ok = () => { const t = curTxt(); return !!t && okLine(t); };
      try { el.click(); } catch (e) {}
      // 누르면 바로 바뀌는 목록이면 여기서 끝. 아니면 [선택 완료]를 누름. 그런 단추가 없을 때만 손가락처럼 다시 눌러 봄
      if (!(await waitFor(ok, 1200))) {
        const b = confirmBtn();
        if (b) { try { b.click(); } catch (e) {} }
        else if (document.contains(el) && vis(el)) tap(el);
      }
    }
    const done = await waitFor(() => { const t = curTxt(); return !!t && okLine(t); }, 7000);
    if (!done) await pickClose();
    return done;
  }
  // ── 1.1.37 라이더 표가 여러 쪽(1 2 3 …)이면 모든 쪽을 읽음 (2026-12-26 사진: 쿠팡 17명인데 DONWAY 10명 — 첫 쪽 10명만 읽고 있었음. 2쪽 기사는 거절·상태가 통째로 빠짐)
  // 쪽 번호 단추만 누름(값은 안 바꿈). 다 읽으면 1쪽으로 돌려 둠
  const pagerBtns = () => { const m = {}; for (const e of document.querySelectorAll('button,a,li,[role=button]')) { if (e.closest('table') || !vis(e)) continue; const t = tx(e); if (/^\d{1,2}$/.test(t) && !m[+t]) m[+t] = e; } return m; };
  async function eachPage(read) {
    await read();
    let pb = pagerBtns(); if (!pb[1] || !pb[2]) return 1;
    let n = 1;
    for (let pg = 2; pg <= 12; pg++) {
      pb = pagerBtns(); const b = pb[pg]; if (!b) break;
      const s0 = tblSig();
      try { (b.querySelector('button,a') || b).click(); } catch (e) {}
      if (!(await waitFor(() => tblSig() !== s0, 8000))) break;
      await sleep(1200);
      window.__dwCpExt = Date.now();
      await read(); n = pg;
    }
    if (n > 1) { const b1 = pagerBtns()[1]; if (b1) { const s0 = tblSig(); try { (b1.querySelector('button,a') || b1).click(); } catch (e) {} await waitFor(() => tblSig() !== s0, 6000); await sleep(800); } }
    return n;
  }
  const PAST_PER = 6; // 한 차례에 지난 날 3일까지만 (오래 걸리지 않게). 못 읽은 날은 다음 차례에 이어서
  async function readPast(hdr, noData) {
    const info = { found: false, label: '', opts: [], got: [], skip: [], err: '' };
    try {
      const k = new Date(Date.now() + 9 * 3600e3), hm = k.getUTCHours() * 60 + k.getUTCMinutes();
      if (hm >= 345 && hm <= 380) return null; // 06시 앞뒤는 날짜가 넘어가는 중이라 쉼
      const cur = curTxt();
      if (!cur) { info.err = '날짜 줄을 못 찾음'; return info; }
      info.found = true; info.label = cur.slice(0, 44);
      if (!isTodayTxt(cur)) { info.err = '날짜 줄이 오늘이 아님'; return info; }
      const today = dlKey(cur);
      const pk = await pickOpen(info);
      info.native = !!pk.sel;
      info.opts = pk.opts.map(o => o.txt).slice(0, 40);
      await pickClose();
      const past = [...new Set(pk.opts.map(o => o.d).filter(d => d && d < today))].sort().reverse();
      info.from = past[past.length - 1] || ''; info.to = past[0] || '';
      if (!past.length) { if (!info.err) info.err = pk.opts.length ? '지난 날짜가 목록에 없음' : '날짜 목록이 안 열림'; return info; }
      const g = await chrome.storage.local.get(['pastDone', 'pastTry']);
      const done = g.pastDone || {}, tryN = g.pastTry || {};
      info.left = past.filter(d => !done[d] && (tryN[d] || 0) < 3).length;
      const todo = past.filter(d => !done[d] && (tryN[d] || 0) < 3).slice(0, PAST_PER);
      for (const d of todo) {
        window.__dwCpExt = Date.now();
        step('지난 날 ' + d.slice(5).replace('-', '.') + ' 다시 읽는 중');
        tryN[d] = (tryN[d] || 0) + 1;
        try { await chrome.storage.local.set({ pastTry: tryN }); } catch (e) {}
        const s0 = tblSig();
        const picked = await pickDate(o => o.d === d, t => dlKey(t) === d && !/오늘/.test(t));
        if (!picked) { info.skip.push(d.slice(5).replace('-', '.') + ' 못 고름'); continue; }
        // 표가 그날 것으로 바뀔 때까지 기다림. 안 바뀌면 오늘 숫자일 수 있어 보내지 않음
        const changed = await waitFor(() => tblSig() !== s0, 9000);
        if (!changed) { info.skip.push(d.slice(5).replace('-', '.') + ' 표가 안 바뀜'); continue; }
        await waitFor(() => { const t = body(); return noData(t) ? false : hdr(t); }, 12000);
        await sleep(1500);
        const L = [], seen = new Set();
        const grab = async hub => {
          await pickMaxRows();
          await eachPage(async () => {
            await scrollAll();
            for (const t of P.readTablesInPage()) for (const o of P.parseRiderTable(t)) {
              if (!o.h && hub) o.h = hub;
              const key = (o.h || '') + '|' + o.n + '|' + (o.ph || '');
              if (!seen.has(key)) { seen.add(key); L.push(o); }
            }
          });
        };
        const still = () => { const t = curTxt(); return dlKey(t) === d && !/오늘/.test(t); };
        await grab('');
        let bad = !still();
        if (!bad && !L.length && !noData(body())) {
          for (const nm of hubNames()) {
            const b = btn(nm, true); if (!b) continue;
            try { await press(b); } catch (e) {}
            await waitFor(() => { const t = body(); return hdr(t) && !noData(t); }, 12000);
            await sleep(1500);
            if (!still()) { bad = true; break; }
            await grab(nm);
          }
          const a = btn('전체', true); if (a) { try { await press(a); } catch (e) {} }
        }
        if (bad) { info.skip.push(d.slice(5).replace('-', '.') + ' 읽는 중 날짜가 바뀜'); continue; }
        send({ kind: 'ridersPast', date: d, riders: L });
        info.got.push(d.slice(5).replace('-', '.') + ' ' + L.length + '명');
      }
      if (todo.length && !isTodayTxt(curTxt())) await pickDate(o => /오늘/.test(o.txt) || o.d === today, isTodayTxt);
    } catch (e) { info.err = String(e && e.message || e).slice(0, 60); }
    return info;
  }
  // 화면 구조만 적음(칸 이름·버튼·탭·표 머리글·고를 수 있는 날짜). 표 안 줄·목록 줄(이름·연락처)은 안 적음
  async function structOf() {
    const o = { path: location.pathname.slice(0, 60) };
    try {
      const m = x => mask(x).slice(0, 30);
      const rowLike = e => {
        for (let p = e, i = 0; p && p !== document.body && i < 5; p = p.parentElement, i++) {
          if (/^(TR|TBODY|TABLE)$/.test(p.tagName)) return true;
          const par = p.parentElement;
          if (par && par.children.length >= 6 && [...par.children].filter(c => c.tagName === p.tagName && c.className === p.className).length >= 6) return true;
        }
        return false;
      };
      const uniq = (sel, max, f) => { const s = []; for (const e of document.querySelectorAll(sel)) { if (s.length >= max) break; if (!vis(e) || (f && !f(e))) continue; const t = m(tx(e)); if (t && !s.includes(t)) s.push(t); } return s; };
      o.head = uniq('h1,h2,h3,h4', 12, e => !rowLike(e));
      o.btn = uniq('a,button,[role=tab],[role=button]', 50, e => !rowLike(e) && tx(e).length <= 24);
      o.hubs = hubNames().map(m);
      o.tbl = P.readTablesInPage().slice(0, 6).map(t => ({ cols: t.cols.slice(0, 24).map(m), rows: t.rows.length }));
      o.inp = [...document.querySelectorAll('input,select,textarea')].filter(vis).slice(0, 20).map(e => (e.type || e.tagName).toLowerCase() + (e.placeholder ? ':' + m(e.placeholder) : '') + (e.tagName === 'SELECT' ? '[' + [...e.options].slice(0, 15).map(x => m(tx(x))).join('/') + ']' : ''));
      o.date = uniq('body *', 6, e => { if (e.children.length > 8) return false; const t = tx(e), re = /\d{1,2}\s*[.월]\s*\d{1,2}.{0,24}[~\-–]/; return t.length <= 50 && re.test(t) && ![...e.children].some(c => re.test(tx(c))) && !rowLike(e); });
      // 설정 화면에서는 아무것도 누르지 않음. 다른 화면은 날짜 줄만 펼쳐 보고 닫음
      if (!/commission|setting/.test(location.pathname) && (dateSel() || dateEls()[0])) {
        const inf = {}; const pk = await pickOpen(inf);
        o.pick = pk.opts.map(x => x.txt).slice(0, 40);
        if (inf.newTxt && inf.newTxt.length) o.pickNew = inf.newTxt;
        await pickClose();
      }
    } catch (e) { o.err = String(e && e.message || e).slice(0, 60); }
    return o;
  }
  async function readRiderPage() {
    window.__dwCpExt = Date.now();
    let nv = '', tries = 0;
    try {
      const g = await chrome.storage.local.get(['ridersWant', 'want', 'ridersFor', 'ridersN']);
      nv = (g.ridersWant || {}).nav || '';
      tries = g.ridersFor === g.want ? (g.ridersN || 0) : 0;
      await chrome.storage.local.set({ ridersFor: g.want, ridersN: tries + 1 });
      await chrome.storage.local.remove('ridersWant');
    } catch (e) {}
    step('기사별 표 기다리는 중');
    // 머리글은 먼저 그려지고 줄은 늦게 옴(2026-12-15 폰 04:02: 머리글만 있고 '데이터 없음') → '데이터 없음'이 사라질 때까지 기다림
    const hdr = t => /이름/.test(t) && /(거절|완료)/.test(t);
    const noData = t => /데이터\s*없음|불러오는\s*중|로딩/.test(t);
    const ok = await waitFor(() => { const t = body(); return hdr(t) && !noData(t); }, 30000);
    await sleep(2000);
    // 지난 날짜가 골라진 채로 남아 있으면 오늘로 돌림. 못 돌리면 화면을 새로 열고, 그래도 안 되면 이번엔 기사 표를 안 보냄(지난 날 숫자를 오늘로 보내면 안 됨)
    { const c0 = curTxt();
      if (c0 && !isTodayTxt(c0)) {
        step('날짜를 오늘로 돌리는 중');
        const back = await pickDate(o => /오늘/.test(o.txt) || o.d === cpToday(), isTodayTxt);
        if (!back) {
          if (tries === 0) { location.reload(); return; }
          step('날짜가 오늘이 아니라 기사 표 안 읽음');
          send({ kind: 'riders', riders: [], done: true });
          try { const { want } = await chrome.storage.local.get('want'); await chrome.storage.local.set({ fullFor: want, fullN: 99 }); } catch (e) {}
          goHome(); return;
        }
        await waitFor(() => { const t = body(); return hdr(t) && !noData(t); }, 15000);
        await sleep(1500);
      } }
    const list = [], seen = new Set();
    const grab = async hub => {
      await pickMaxRows();
      const pgN = await eachPage(async () => {
        await scrollAll();
        for (const t of P.readTablesInPage()) for (const o of P.parseRiderTable(t)) {
          if (!o.h && hub) o.h = hub;
          const k = (o.h || '') + '|' + o.n + '|' + (o.ph || '');
          if (!seen.has(k)) { seen.add(k); list.push(o); }
        }
      });
      if (pgN > 1) step('기사별 표 ' + pgN + '쪽 읽음 · ' + list.length + '명');
    };
    await grab('');
    // 전체에서 비면 위쪽 거점 탭마다 눌러 읽음(탭 전환만, 값은 안 바꿈)
    // 거점 탭이 새 페이지로 넘어가면 처음부터 다시 오므로 두 번째부터는 안 누름
    if (!list.length && tries === 0) {
      for (const nm of hubNames()) {
        const b = btn(nm, true); if (!b) continue;
        step('기사별 표 ' + nm);
        try { await press(b); } catch (e) {}
        await waitFor(() => { const t = body(); return hdr(t) && !noData(t); }, 15000);
        await sleep(1500);
        await grab(nm);
      }
      const a = btn('전체', true); if (a) { try { await press(a); } catch (e) {} }
    }
    // '피크별 상세 완료 건수' 탭: 기사별 시간대(아침·점심 피크·점심 논피크·저녁 피크·저녁 논피크) 완료 건수 (사용자 2026-12-16 "내 현황이면 5개 시간대에서 내가 탄 건수")
    // 탭 전환만 누름(값 안 바꿈). 못 찾거나 못 읽으면 지금처럼 점심·저녁·논피크 3칸만
    if (list.length) {
      const info = { at: Date.now(), found: false, cols: [], n: 0 };
      try {
        // 1.1.12 폰(23:46): 못 찾음 → 모든 요소에서 '피크 별 상세'(띄어쓰기 달라도) 글자 칸을 찾고, 누를 수 있는 위 요소를 누름
        const pkRe = /^피크\s*별?\s*상세/;
        // PC 화면 사진(2026-12-16 23:52): '피크별 상세 완료 건수'는 탭이 아니라 같은 표의 머리글 묶음(점심피크·저녁피크·논피크)
        // → 이미 읽은 lp/dp/np 가 기사별 시간대 건수. 머리글은 누르지 않음(정렬될 수 있음)
        const inl = list.filter(r => r.lp != null || r.dp != null || r.np != null).length;
        if (inl) { info.found = true; info.inline = true; info.n = inl; info.cols = ['점심피크', '저녁피크', '논피크']; }
        let tb = inl ? null : btn('피크별 상세 완료 건수');
        if (!tb && !inl) {
          const leaf = [...document.querySelectorAll('body *')].find(e => vis(e) && tx(e).length < 30 && pkRe.test(tx(e)) && ![...e.children].some(k => pkRe.test(tx(k))));
          if (leaf && !leaf.closest('th,thead,table')) tb = leaf.closest('button,a,[role=tab],li,label') || leaf;
        }
        // 못 찾으면 '라이더 정보' 탭 옆 글자를 단서로 남김
        if (!tb && !inl) {
          const ri = [...document.querySelectorAll('body *')].find(e => vis(e) && /^라이더\s*정보$/.test(tx(e)) && ![...e.children].some(k => /^라이더\s*정보$/.test(tx(k))));
          let par = ri && ri.parentElement;
          for (let i = 0; par && i < 4 && par.children.length < 2; i++) par = par.parentElement;
          info.tabs = par ? [...par.children].map(tx).filter(Boolean).slice(0, 6).map(x => x.slice(0, 20)) : [];
          info.ri = !!ri;
        }
        if (tb) {
          info.found = true;
          step('기사별 시간대 건수 읽는 중');
          await press(tb);
          await waitFor(() => { const t = body(); return /이름/.test(t) && !noData(t); }, 15000);
          await sleep(1500);
          await pickMaxRows(); await scrollAll();
          const key = o => o.n + '|' + (o.ph || '');
          for (const t of P.readTablesInPage()) {
            if (!info.cols.length && /이름/.test(t.cols.join(' '))) info.cols = t.cols.slice(0, 14).map(x => String(x).slice(0, 20));
            for (const o of P.parsePkTable(t)) {
              const m = list.find(r => key(r) === key(o) && (!o.h || !r.h || r.h === o.h)) || list.find(r => r.n === o.n && (!o.h || !r.h || r.h === o.h));
              if (m) { m.pk = o.pk; info.n++; }
            }
          }
          const b0 = btn('라이더 정보'); if (b0) { try { await press(b0); } catch (e) {} }
        }
      } catch (e) {}
      try { await chrome.storage.local.set({ pkInfo: info }); } catch (e) {}
    }
    if (list.length) {
      try { await chrome.storage.local.set({ riders: { at: Date.now(), list }, ridersN: 9 }); } catch (e) {}
      send({ kind: 'riders', riders: list, done: true });
      step('다 읽음 · 기사 ' + list.length + '명');
      // 오늘 것을 보낸 뒤 빠진 지난 날을 이어서 읽음
      const pi = await readPast(hdr, noData);
      if (pi) { try { await chrome.storage.local.set({ pastInfo: Object.assign({ at: Date.now() }, pi) }); } catch (e) {} send({ kind: 'pastInfo', info: pi }); }
    } else {
      await keepText((ok ? '기사별 표 못 읽음' : '기사별 표 안 보임') + ' · 메뉴 ' + (navDesc() || nv || '못 찾음'));
      step('기사별 표 못 읽음 (거점 숫자만 보냄)');
      send({ kind: 'riders', riders: [], done: true });
    }
    // 홈(첫 번째 메뉴)으로 돌려 둠. 이번 차례는 끝났으니 홈 화면에서 다시 누르지 않게 표시
    try { const { want } = await chrome.storage.local.get('want'); await chrome.storage.local.set({ fullFor: want, fullN: 99 }); } catch (e) {}
    // 정산서(4번째 메뉴)는 3시간에 한 번만 들러 파일 목록을 읽음 (사용자 2026-12-15 "정산서 하루치·일주일치 자동 등록")
    let sdue = false;
    try { const g = await chrome.storage.local.get('settleAt'); sdue = !g.settleAt || Date.now() - g.settleAt > 3 * 3600e3; } catch (e) {}
    if (sdue) {
      try { await chrome.storage.local.set({ settleWant: { at: Date.now() } }); } catch (e) {}
      step('정산서 화면으로');
      const it3 = navItems()[3];
      if (it3 && /settlement/.test(it3.getAttribute('href') || '')) { try { goNav(it3); } catch (e) {} } else location.assign(location.origin + '/page/settlement-download');
      return;
    }
    goHome();
  }
  function goHome() { const it = navItems(); if (it[0]) { try { goNav(it[0]); } catch (e) {} } else if (!/peak-dashboard/.test(location.pathname)) location.assign(location.origin + '/page/peak-dashboard'); }
  // ── 정산서 화면: '일 정산'·'주 정산' 탭의 거점별 엑셀 주소만 읽어 뒤쪽(bg.js)에 넘김. 파일 받기·DONWAY 로 보내기는 뒤쪽이 함
  // 탭 전환만 누름(쿠팡 값 안 바꿈). 실제 화면(2026-12-15 17:49): '12월 14일(월) 6:00 ~ 12월 15일(화) 5:59', 전체 파일 받기, 거점마다 누리로지스_부산_<거점>_<번호>.xlsx 링크(3pl-settlement.coupangeats.com)
  async function readSettle() {
    if (window.__dwSettling) return; window.__dwSettling = 1;
    window.__dwCpExt = Date.now();
    // at:0 → 다시 열려도 또 읽지 않음, busy → 그동안 1시간 차례가 화면을 옮기지 않음
    try { await chrome.storage.local.set({ settleWant: { at: 0, busy: Date.now() } }); } catch (e) {}
    step('정산서 읽는 중');
    // 1.1.1 폰(18:38): '정산서 화면 읽는 중'에서 2분 넘게 멈춤 → 단계마다 팝업에 남기고, 오류·시간 초과(100초)여도 찾은 만큼 보내고 홈으로
    const note = async x => { try { await chrome.storage.local.set({ settleRes: { at: Date.now(), n: 0, lines: ['정산서 화면: ' + x] } }); } catch (e) {} };
    await note('읽는 중…');
    const links = () => [...document.querySelectorAll('a[href]')].filter(a => /3pl-settlement\./.test(a.href)).map(a => ({ name: tx(a).slice(0, 100), href: a.href }));
    const label = () => { const m = body().match(/\d{1,2}월\s*\d{1,2}일[^\n~]{0,20}~[^\n]{0,30}/); return m ? m[0].replace(/\s+/g, ' ').trim().slice(0, 60) : ''; };
    const out = [], seen = new Set();
    const take = kind => {
      const L = links(), per = L.filter(l => !/전체\s*파일/.test(l.name) && /\.(xlsx?|zip)$/i.test(l.name));
      for (const l of (per.length ? per : L)) { const k = l.href.split('?')[0]; if (seen.has(kind + k)) continue; seen.add(kind + k); out.push({ kind, label: label(), name: l.name || k.split('/').pop(), href: l.href }); }
    };
    let fin = false;
    const finish = async why => {
      if (fin) return; fin = true; window.__dwSettling = 0;
      try {
        const g = (await chrome.storage.local.get('settleGot')).settleGot || {};
        out.forEach(o => { if (o.label) g[o.kind + '|' + o.label] = Date.now(); });
        Object.keys(g).sort((x, y) => g[y] - g[x]).slice(60).forEach(k => delete g[k]);
        await chrome.storage.local.set({ settleGot: g });
      } catch (e) {}
      try { await chrome.storage.local.set({ settleAt: Date.now(), settleLinks: { at: Date.now(), list: out } }); await chrome.storage.local.remove('settleWant'); } catch (e) {}
      if (out.length) send({ kind: 'settleLinks', list: out });
      else { await note('파일 못 찾음' + (why ? ' (' + why + ')' : '')); await keepText('정산서 파일 못 찾음' + (why ? ' · ' + why : '')); }
      step('정산서 파일 ' + out.length + '개 찾음' + (why ? ' · ' + why : ''));
      await sleep(1500);
      goHome();
    };
    const guard = setTimeout(() => { finish('150초 넘어 멈춤').catch(() => {}); }, 150000);
    try {
      await note('파일 줄 기다리는 중');
      await waitFor(() => links().length > 0, 25000);
      await sleep(1500);
      // 처음 화면이 일 정산이라 바로 읽음 (누르지 않음)
      take('day');
      // 끊겼다 다시 로그인했을 때 못 받은 날도 이어서 (사용자 2026-12-16 "그것도 끊기면 로그인 시 이어서")
      // 이미 받은 날(settleGot)이 나올 때까지 '이전 날' 버튼(‹ · < · 이전)을 눌러 최대 7일 거슬러 읽음. 날짜 이동만 누름(값 안 바꿈)
      // 이전 버튼을 못 찾으면 그대로(지금처럼 최근 하루만) — 팝업 '정산서:' 줄에 '이전 날 버튼 못 찾음'
      let got = {};
      try { got = (await chrome.storage.local.get('settleGot')).settleGot || {}; } catch (e) {}
      const prevBtn = () => {
        const lb = [...document.querySelectorAll('div,span,p,h1,h2,h3,h4,strong,b')].find(e => vis(e) && /\d{1,2}월\s*\d{1,2}일.*~/.test(tx(e)) && ![...e.children].some(k => /\d{1,2}월\s*\d{1,2}일.*~/.test(tx(k))));
        const cand = [...document.querySelectorAll('button,a,[role=button],svg,i,span')].filter(e => vis(e) && !/3pl-settlement/.test(e.href || '') && (/^(‹|<|〈|◀|이전|이전\s*날|전날)$/.test(tx(e)) || /이전|prev|left|back/i.test((e.getAttribute('aria-label') || '') + ' ' + (e.getAttribute('class') || '') + ' ' + (e.getAttribute('data-icon') || ''))));
        if (!cand.length) return null;
        if (!lb) return cand[0];
        const r = lb.getBoundingClientRect(), cy = r.top + r.height / 2;
        cand.sort((x, y) => { const a = x.getBoundingClientRect(), b = y.getBoundingClientRect(); return Math.abs(a.top + a.height / 2 - cy) - Math.abs(b.top + b.height / 2 - cy); });
        const c0 = cand[0], q = c0.getBoundingClientRect();
        return Math.abs(q.top + q.height / 2 - cy) < 60 ? (c0.closest('button,a,[role=button]') || c0) : null;
      };
      let back = 0, noPrev = false;
      const day0 = label();
      if (Object.keys(got).length) {
        while (back < 7 && !fin) {
          const pb = prevBtn(); if (!pb) { noPrev = true; break; }
          const before = label();
          try { pb.click(); } catch (e) { break; }
          await waitFor(() => label() && label() !== before && links().length > 0, 10000);
          await sleep(800);
          const L = label(); if (!L || L === before) break;
          if (got['day|' + L]) break;
          take('day'); back++;
          await note('지난 날 ' + back + '개 더 읽음 (' + L + ')');
        }
        // 처음 날로 돌려 놓기는 하지 않음 — 주 정산 탭으로 넘어가면 다시 그려짐
      }
      await note('일 정산 ' + out.length + '개 읽음' + (back ? ' · 지난 날 ' + back + '일' : '') + (noPrev ? ' · 이전 날 버튼 못 찾음' : '') + ', 주 정산 여는 중');
      const w = btn('주 정산');
      if (w && !fin) {
        const before = label();
        try { w.click(); } catch (e) {}
        await waitFor(() => label() && label() !== before && links().length > 0, 12000);
        await sleep(1000);
        if (label() !== before) take('week');
        await note('주 정산까지 ' + out.length + '개 읽음');
        const d2 = btn('일 정산'); if (d2) { try { d2.click(); } catch (e) {} }
      }
    } catch (e) { await note('오류 ' + String(e && e.message || e).slice(0, 60)); }
    clearTimeout(guard);
    await finish('');
  }
  // ── 하단 탭 둘러보기 (사용자 2026-12-15 "하단 탭들 전부 읽어놔, 나중에 정산서 파일 끌어와 정산 등록까지")
  // 팝업 [하단 탭 모두 읽기] 를 누를 때만. 아래 메뉴(홈·기록·과녁·정산서·설정)를 차례로 눌러 화면 글자만 모음.
  // 각 화면 안의 버튼·스위치는 절대 누르지 않음(쿠팡 쪽 값 안 바꿈). 7자리 넘는 숫자(연락처)는 가림.
  const mask = x => String(x || '').replace(/\d[\d-]{6,}/g, '#');
  // 아래(세로 화면) 또는 왼쪽(가로 화면)에 고정된 메뉴 막대의 버튼들 (아이콘만 있음: 홈·시계·과녁·정산서·설정)
  // 1.0.7 폰: 화면 아래쪽 표 칸을 메뉴로 잘못 잡음 → 고정(fixed/sticky) 막대 안에서만 찾음
  function navBar() {
    const W = window.innerWidth, H = window.visualViewport ? window.visualViewport.height : window.innerHeight;
    const fixedUp = el => { for (let e = el; e && e !== document.body; e = e.parentElement) { const p = getComputedStyle(e).position; if (p === 'fixed' || p === 'sticky') return e; } return null; };
    const tryPts = (pts, ok) => {
      for (const [x, y] of pts) for (const el of document.elementsFromPoint(x, y)) {
        const f = fixedUp(el); if (!f) continue;
        const r = f.getBoundingClientRect(); if (ok(r)) return f;
      }
      return null;
    };
    const bottom = tryPts([[W * 0.5, H - 25], [W * 0.3, H - 25], [W * 0.7, H - 25], [W * 0.5, H - 50]], r => r.height < 170 && r.width > W * 0.5 && r.bottom > H - 60);
    if (bottom) return { bar: bottom, dir: 'x' };
    const left = tryPts([[25, H * 0.4], [25, H * 0.6], [40, H * 0.5]], r => r.width < 200 && r.height > H * 0.4 && r.left < 40);
    if (left) return { bar: left, dir: 'y' };
    return null;
  }
  function navItems() {
    const nb = navBar();
    if (!nb) return [];
    let L = [...nb.bar.querySelectorAll('a,button,[role=tab],[role=button],[role=link],[role=menuitem]')];
    if (L.length < 3) { // 버튼 표시가 없으면 아이콘 칸(자식) 단위로
      let box = nb.bar; while (box.children.length === 1) box = box.children[0];
      L = [...box.children];
    }
    const out = [];
    for (const e of L) {
      const r = e.getBoundingClientRect(); if (!r.width || !r.height) continue;
      const c = nb.dir === 'x' ? r.left + r.width / 2 : r.top + r.height / 2;
      const same = out.find(o => Math.abs(o.c - c) < 15);
      if (!same) out.push({ e, c }); else if (e.contains(same.e)) same.e = e;
    }
    return out.sort((x, y) => x.c - y.c).slice(0, 8).map(o => o.e);
  }
  const navDesc = () => navItems().map((e, i) => (i + 1) + ':' + e.tagName.toLowerCase() + (e.getAttribute('href') ? ' ' + e.getAttribute('href').split('?')[0] : '') + (e.getAttribute('aria-label') ? ' [' + e.getAttribute('aria-label') + ']' : '') + (tx(e) ? ' "' + tx(e).slice(0, 12) + '"' : '')).join(' | ');
  // 메뉴 누르기: 주소가 있는 링크면 그 주소로 (사람이 누르는 것과 같음), 아니면 누름
  // 1.0.8 폰: 메뉴 칸(바깥 상자)을 눌러도 안 넘어감 → 손가락이 닿는 자리(칸 한가운데 맨 위 요소)를 사람이 누르듯 누름
  function goNav(e) {
    const a = (e.tagName === 'A' && e.getAttribute('href')) ? e : (e.querySelector && e.querySelector('a[href]'));
    // 메뉴가 주소 링크면(1.0.8 폰: /page/rider-performance 등) 그 주소로 바로 감 = 사람이 주소를 연 것과 같음
    const hh = a && a.getAttribute('href');
    if (hh && /^\/page\//.test(hh)) { location.assign(location.origin + hh.split('#')[0]); return; }
    const r = e.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2;
    const t = document.elementFromPoint(x, y) || a || e;
    const o = { bubbles: true, cancelable: true, composed: true, clientX: x, clientY: y, view: window, button: 0, pointerType: 'touch', isPrimary: true };
    try { t.dispatchEvent(new PointerEvent('pointerdown', o)); t.dispatchEvent(new MouseEvent('mousedown', o)); t.dispatchEvent(new PointerEvent('pointerup', o)); t.dispatchEvent(new MouseEvent('mouseup', o)); } catch (err) {}
    t.click();
  }
  const shortList = () => {
    const seen = new Set(), L = [];
    for (const e of document.querySelectorAll('a,button,[role=tab],[role=button]')) {
      const t = tx(e).slice(0, 30); if (!t || seen.has(t)) continue; seen.add(t);
      const h = e.getAttribute && e.getAttribute('href'); L.push(t + (h && !/^javascript/i.test(h) ? ' <' + h.split('?')[0].slice(0, 60) + '>' : ''));
      if (L.length >= 60) break;
    }
    // 정산서 화면은 날짜 고르기·내려받기 칸일 수 있어 입력 칸·프레임도 적음(값은 안 넣음)
    for (const e of document.querySelectorAll('input,select')) { if (L.length >= 80) break; L.push('[칸 ' + (e.type || e.tagName).toLowerCase() + (e.placeholder ? ' ' + e.placeholder.slice(0, 20) : '') + ']'); }
    const fr = document.querySelectorAll('iframe'); if (fr.length) L.push('[프레임 ' + fr.length + '개 ' + [...fr].map(f => (f.getAttribute('src') || '').split('?')[0].slice(0, 60)).join(',') + ']');
    return L.join(' | ');
  };
  async function scoutGet() { try { return (await chrome.storage.local.get('scout')).scout || null; } catch (e) { return null; } }
  async function scoutSet(v) { try { await chrome.storage.local.set({ scout: v }); } catch (e) {} }
  async function scoutWrite(sc) {
    const txt = sc.out.map(o => '===== [' + o.label + '] ' + o.path + '\n[버튼] ' + o.btns + '\n' + o.text).join('\n\n');
    try { await chrome.storage.local.set({ dbgText: '[하단 탭 모두 읽기 ' + (sc.done ? '끝' : sc.out.length + '개째') + ']\n' + txt.slice(0, 60000), dbgAt: Date.now() }); } catch (e) {}
  }
  // scout = { at, out:[], next: 다음에 누를 메뉴 번호, pending: 지금 화면을 적어야 함 }. 페이지가 새로 열려도 저장소로 이어 감
  async function scout(sc) {
    window.__dwCpExt = Date.now();
    // 위쪽 거점 탭 글자만 먼저 그려지고 본문은 늦게 옴(2026-12-15 폰: 정산서·설정 화면이 탭 글자만 남음) → 본문이 생길 때까지 기다림
    const full = () => { const t = body(); return t.replace(/\s/g, '').length > 80 && !/데이터\s*없음|불러오는\s*중|로딩/.test(t); };
    await waitFor(full, 25000);
    await sleep(3000);
    for (let guard = 0; guard < 12; guard++) {
      window.__dwCpExt = Date.now();
      if (sc.pending) {
        await waitFor(full, 20000); await sleep(1500);
        await scrollAll();
        const label = sc.next === 0 ? '시작 화면' : '아래 메뉴 ' + sc.next + '번째 ' + location.pathname;
        const stc = await structOf(); stc.nav = sc.next;
        sc.out.push({ label, path: location.pathname.slice(0, 80), btns: '[메뉴] ' + navDesc() + ' || ' + mask(shortList()).slice(0, 2500), text: mask(body()).slice(0, 9000), st: stc });
        sc.pending = false;
        if (sc.next === 0) sc.next = 1; // 첫 메뉴(홈)는 시작 화면과 같아서 건너뜀
        await scoutSet(sc); await scoutWrite(sc);
        step('하단 탭 읽는 중 ' + sc.out.length);
      }
      const items = navItems();
      if (sc.n == null) sc.n = items.length;
      if (!items.length || sc.next >= Math.min(sc.n || items.length, 8)) {
        if (!items.length) sc.out.push({ label: '아래 메뉴 못 찾음', path: location.pathname, btns: '', text: '' });
        sc.done = true; await scoutSet(sc); await scoutWrite(sc);
        send({ kind: 'scan', pages: sc.out.map(x => x.st).filter(Boolean) });
        if (items[0]) { try { goNav(items[0]); } catch (e) {} } // 홈으로
        step('하단 탭 다 읽음 → 팝업에서 글자 복사');
        return;
      }
      const it = items[sc.next];
      sc.next++; sc.pending = true;
      await scoutSet(sc);
      const before = location.href + '|' + body().slice(0, 300);
      try { goNav(it); } catch (e) {}
      // 새 페이지로 넘어가면 여기서 끝나고 새 화면의 content.js 가 이어서 적음
      await waitFor(() => (location.href + '|' + body().slice(0, 300)) !== before, 8000);
      await sleep(3500);
    }
  }
  async function main() {
    const sc = await scoutGet();
    if (sc && !sc.done && Date.now() - sc.at < 15 * 60e3) return scout(sc);
    let rw = null, w = {}; try { w = await chrome.storage.local.get(['ridersWant', 'want', 'ridersFor', 'ridersN']); rw = w.ridersWant; } catch (e) {}
    if (rw && Date.now() - rw.at < 5 * 60e3) return readRiderPage();
    if (/settlement-download/.test(location.pathname)) {
      let sw = null; try { sw = (await chrome.storage.local.get('settleWant')).settleWant; } catch (e) {}
      // 1.1.3 폰(19:20): 정산서 받기 누른 뒤 팝업이 앞에 있는 동안 쿠팡 화면이 멈추거나 새로 열려 '파일 줄 기다리는 중'에서 끝남
      // → 읽는 중(busy) 표시가 5분 안이면 화면이 다시 열려도 이어서 읽음
      if (sw && Date.now() - (sw.busy || sw.at) < 5 * 60e3) return readSettle();
      // 1.1.0 폰(18:21): 정산서 화면에 머물렀는데 팝업에 아무 흔적이 없음 → 왜 안 읽었는지 남김
      try { await chrome.storage.local.set({ settleSeen: { at: Date.now(), why: sw ? '요청이 ' + Math.round((Date.now() - sw.at) / 60e3) + '분 지남' : '요청 없음(사람이 연 화면)' } }); } catch (e) {}
      return;
    }
    // 시계(기사별) 화면에서는 거점 숫자 읽기(run)를 하지 않음 (2026-12-15 16:08 폰: 기사 표를 협력사 표로 잘못 읽어 '숫자 없음' 7번)
    // 1시간 차례 중이고 이번 차례 기사 표를 아직 못 읽었으면 기사 표만 읽음(최대 2번), 아니면 사람이 보는 화면이라 아무것도 안 함
    if (/rider-performance/.test(location.pathname)) {
      if (w.want && Date.now() - w.want < 10 * 60e3 && (w.ridersFor !== w.want || (w.ridersN || 0) < 2)) return readRiderPage();
      return;
    }
    return run();
  }
  // 폰에서 뒤쪽(알람)이 잠들어 04:01~14:37 한 번도 안 돎(2026-12-15) → 쿠팡 화면이 떠 있는 동안은 화면 쪽에서 5분마다 '차례 됐나' 알림
  if (!window.__dwTick) {
    window.__dwTick = 1;
    const tick = async () => {
      try {
        if (document.hidden) return;
        const s = await chrome.storage.local.get(['tryAt', 'key']);
        if (s.key && (!s.tryAt || Date.now() - s.tryAt > 8 * 60e3)) send({ cmd: 'tick' });
      } catch (e) {}
    };
    setInterval(tick, 5 * 60e3);
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) return;
      setTimeout(tick, 5000);
      // 정산서 읽는 중 팝업을 열었다 돌아오면 이어 읽음
      setTimeout(async () => {
        try {
          if (!/settlement-download/.test(location.pathname) || window.__dwSettling) return;
          const sw = (await chrome.storage.local.get('settleWant')).settleWant;
          if (sw && Date.now() - (sw.busy || sw.at) < 5 * 60e3) readSettle().catch(() => {});
        } catch (e) {}
      }, 1500);
      // 하단 탭 읽는 중 팝업을 열면 쿠팡 화면이 뒤로 가 멈춤(2026-12-15 16:47 폰: 2개째에서 멈춤) → 돌아오면 이어 감
      setTimeout(async () => {
        try {
          const sc = await scoutGet();
          if (sc && !sc.done && Date.now() - sc.at < 15 * 60e3 && Date.now() - (window.__dwCpExt || 0) > 15e3) { window.__dwCpExt = Date.now(); scout(sc).catch(() => {}); }
        } catch (e) {}
      }, 1500);
    });
  }
  // 어떤 이유로든 멈추면 마지막 단계와 화면 글자를 남김
  main().catch(e => send({ kind: 'seen', diag: Object.assign(diag(body()), { err: String(e && e.message || e).slice(0, 80), snip: snip() }) }));
})();
