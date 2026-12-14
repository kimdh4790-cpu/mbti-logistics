// 쿠팡이츠 파트너 화면 안에서 실행 (사용자가 직접 로그인해 둔 평범한 브라우저 탭)
// 실시간 현황 / 라이더 현황 화면이 다 그려지면 글자·표를 읽어 bg.js 로 넘김. 화면을 바꾸거나 숨기는 일은 하지 않음
'use strict';
(() => {
  // 이미 돌고 있으면 그만. 단 2분 넘게 멈춰 있던 것(폰이 화면을 재웠던 경우)은 다시 시작
  if (window.__dwCpExt && Date.now() - window.__dwCpExt < 120e3) return;
  window.__dwCpExt = Date.now();
  const P = globalThis.CpParse;
  if (!P) return;
  const body = () => (document.body ? document.body.innerText : '');
  const isDash = t => /피크타임별 현황/.test(t) && /목표\s*\/\s*완료/.test(t);
  // 못 읽었을 때 팝업에 보여 줄 단서 (화면 글자 자체는 보내지 않음)
  const diag = t => ({ path: location.pathname.slice(0, 60), len: t.length, peak: /피크타임/.test(t), tgt: /목표\s*\/\s*완료/.test(t),
    today: /오늘의 실적/.test(t), denied: /Access Denied|접근이 거부/i.test(t), login: isLogin(t), hidden: document.hidden });
  const isRiders = t => /라이더 현황/.test(t) && /(거절\s*\/\s*무시|순서\s*미준수)/.test(t);
  const isLogin = t => /login|signin|auth/i.test(location.href) || (/(로그인|비밀번호|인증번호)/.test(t) && !/로그아웃/.test(t));
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  // 멈췄을 때 원인이 보이게: 단계 이름 + 그때 화면 글자 앞부분(숫자 7자리 이상은 가림 = 연락처 안 남김)
  const snip = () => body().replace(/\s+/g, ' ').replace(/\d[\d-]{6,}/g, '#').slice(0, 90);
  const step = x => { window.__dwCpExt = Date.now(); send({ kind: 'step', step: x, snip: snip() }); };
  const send = m => { try { const p = chrome.runtime.sendMessage(m); if (p && p.catch) p.catch(() => {}); } catch (e) {} };
  // 뒤쪽에 인사(팝업 '화면 연결 O' 용, 답은 안 기다림)
  send({ kind: 'hello', path: location.pathname.slice(0, 60) });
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
      .filter(e => e.textContent.trim() === text && vis(e) && ![...e.children].some(k => k.textContent.trim() === text));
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
  function hubNames() {
    const all = btn('전체', true);
    if (!all) return [];
    let row = all.parentElement;
    for (let i = 0; i < 4 && row; i++, row = row.parentElement) {
      const ks = [...row.children].map(k => k.textContent.trim()).filter(Boolean);
      if (ks.length >= 2 && ks.includes('전체')) return ks.filter(t => t !== '전체' && t.length <= 20).slice(0, 10);
    }
    return [];
  }

  async function readDash() {
    const t = body();
    const vals = P.parseDash(t);
    if (!P.looksValid(vals)) return null;
    vals.hubs = P.parseHubTable(P.findTable(P.readTablesInPage(), /협력사/));
    return vals;
  }

  async function run() {
    step('화면 기다리는 중');
    // 다 그려졌다는 조건을 느슨하게: 피크타임 표 또는 '오늘의 실적' 숫자 또는 라이더 표
    const looseDash = t => isDash(t) || (/오늘의 실적/.test(t) && /배정\s*물량/.test(t));
    const ready = await waitFor(() => { const t = body(); return looseDash(t) || isRiders(t); }, 40000);
    step(ready ? '화면 보임' : '40초 지나 보이는 대로 읽음');
    const t0 = body();
    if (!ready) {
      if (isLogin(t0)) return send({ kind: 'login', url: location.origin + location.pathname });
      // 조건은 안 맞아도 숫자를 읽을 수 있으면 보냄
      const v0 = P.parseDash(t0);
      if (P.looksValid(v0)) { v0.hubs = []; return send({ kind: 'dash', vals: v0 }); }
      return send({ kind: 'seen', diag: Object.assign(diag(t0), { snip: snip() }) });
    }
    await sleep(2500);
    const t = body();
    const full = looseDash(t) ? await decideFull() : false;
    step(full ? '차례 읽기 시작' : '보이는 것만 읽기');
    if (looseDash(t) && !full) {
      // 사람이 직접 연 화면: 누르지 않고 보이는 것만. 거점 탭이 있는 화면이면 지금 보이는 게 전체인지 거점인지 몰라 보내지 않음(30분 차례에 보냄)
      if (hubNames().length) return;
      const vals = await readDash();
      if (!vals) return send({ kind: 'bad', diag: Object.assign(diag(t), { snip: snip() }) });
      send({ kind: 'dash', vals });
    } else if (looseDash(t)) {
      try { window.scrollTo(0, 0); } catch (e) {}
      // 1) 전체 탭 (보던 탭이 거점이면 전체로)
      const allTab = btn('전체', true);
      const names = hubNames();
      step('전체 읽는 중');
      if (allTab && names.length) await press(allTab);
      const vals = await readDash();
      if (!vals) return send({ kind: 'bad', diag: Object.assign(diag(body()), { snip: snip() }) });
      if (!vals.hubs.length && names.length) vals.hubs = names.map(n => ({ n }));
      // 전체 숫자 먼저 보내 둠 (뒤 단계에서 폰이 멈춰도 이것은 감)
      send({ kind: 'dash', vals, partial: true });
      // 2) 거점 탭마다 (배민처럼 거점별)
      const sites = {};
      for (const nm of names) {
        const b = btn(nm, true);
        if (!b) continue;
        step('거점 ' + nm);
        await press(b);
        const sv = await readDash();
        if (sv) { delete sv.hubs; sites[nm] = sv; }
      }
      const same = Object.values(sites).map(v => JSON.stringify([v.today, v.peaks]));
      if (same.length > 1 && new Set(same).size === 1 && same[0] === JSON.stringify([vals.today, vals.peaks])) for (const k in sites) delete sites[k];
      // 3) 전체 탭 → 라이더 현황 버튼 (같은 화면 안 버튼)
      let riders = null;
      if (names.length) { const a = btn('전체', true); if (a) await press(a); }
      const rb = btn('라이더 현황');
      if (rb) {
        step('라이더 현황');
        await press(rb);
        await waitFor(() => isRiders(body()), 10000);
        await pickMaxRows();
        riders = P.parseRiderTable(P.findTable(P.readTablesInPage(), /이름/));
        const back = btn('실시간 현황');
        if (back) await press(back);
      }
      const links = [...document.querySelectorAll('a[href]')].map(a => a.href).filter(h => /\/page\//.test(h) && /rider/i.test(h));
      step('다 읽음');
      send({ kind: 'dash', vals, sites, riders, riderUrl: riders ? '' : (links[0] || '') });
    } else if (isRiders(t)) {
      await pickMaxRows();
      const riders = P.parseRiderTable(P.findTable(P.readTablesInPage(), /이름/));
      send({ kind: 'riders', riders });
    }
  }
  // 어떤 이유로든 멈추면 마지막 단계와 화면 글자를 남김
  run().catch(e => send({ kind: 'seen', diag: Object.assign(diag(body()), { err: String(e && e.message || e).slice(0, 80), snip: snip() }) }));
})();
