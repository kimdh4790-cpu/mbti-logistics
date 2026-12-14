// 쿠팡이츠 파트너 화면 안에서 실행 (사용자가 직접 로그인해 둔 평범한 브라우저 탭)
// 실시간 현황 / 라이더 현황 화면이 다 그려지면 글자·표를 읽어 bg.js 로 넘김. 화면을 바꾸거나 숨기는 일은 하지 않음
'use strict';
(() => {
  if (window.__dwCpExt) return;
  window.__dwCpExt = true;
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
  const send = m => { try { chrome.runtime.sendMessage(m); } catch (e) {} };

  // 화면 글자가 바뀔 때마다 확인 (뒤쪽 탭은 타이머가 느려져서 MutationObserver 로)
  function waitFor(test, ms) {
    return new Promise(done => {
      if (test()) return done(true);
      const ob = new MutationObserver(() => { if (test()) { ob.disconnect(); clearTimeout(to); done(true); } });
      ob.observe(document.documentElement, { childList: true, subtree: true, characterData: true });
      const to = setTimeout(() => { ob.disconnect(); done(test()); }, ms);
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

  async function run() {
    const ready = await waitFor(() => { const t = body(); return isDash(t) || isRiders(t); }, 45000);
    const t0 = body();
    if (!ready) {
      if (isLogin(t0)) send({ kind: 'login', url: location.origin + location.pathname });
      else send({ kind: 'seen', diag: diag(t0) });
      return;
    }
    await sleep(2500);
    const t = body();
    if (isDash(t)) {
      const vals = P.parseDash(t);
      if (!P.looksValid(vals)) return send({ kind: 'bad', diag: diag(t) });
      vals.hubs = P.parseHubTable(P.findTable(P.readTablesInPage(), /협력사/));
      // 라이더 현황 메뉴 주소(고정하지 않고 화면 메뉴에서 찾음)
      const links = [...document.querySelectorAll('a[href]')].map(a => a.href).filter(h => /\/page\//.test(h) && /rider/i.test(h));
      send({ kind: 'dash', vals, riderUrl: links[0] || '' });
    } else if (isRiders(t)) {
      await pickMaxRows();
      const riders = P.parseRiderTable(P.findTable(P.readTablesInPage(), /이름/));
      send({ kind: 'riders', riders });
    }
  }
  run();
})();
