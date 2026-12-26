// DONWAY 쿠팡이츠 실시간 연결 — 확장 프로그램 뒤쪽 (2026-12-14, 사용자 "자동으로 되는 방식")
// 1시간마다 24시간 내내(사용자 2026-12-15 "24시간 1시간별로") 사용자가 로그인해 둔 쿠팡이츠 '실시간 현황' 탭을 새로고침 → content.js 가 읽은 값을 DONWAY 로 보냄
// 쿠팡이츠 화면은 평범한 브라우저 탭 그대로 씀. 로그인이 풀리면 DONWAY 에 알리고 아이콘에 '!' 표시(다시 로그인은 사람이 함)
'use strict';
const DASH = 'https://partner.coupangeats.com/page/peak-dashboard';
const API = 'https://donway.ai.kr/api/cp-live-push';
let EVERY = 10; // 사용자 2026-12-24 "실시간 데이타가 넘 늦다" 카드 '10분마다' (그전 20분) · 사용자 2026-12-17 "한시간이 아닌 20분 단위로" (그전 60분)

const st = {
  get: k => chrome.storage.local.get(k),
  set: o => chrome.storage.local.set(o),
};

// ── 원격 설정 (2026-12-26 사용자 "재설치 그만"): 자주 바뀌는 값(간격·대기·수집 방식)을 서버 JSON에서 받아 폰 재설치 없이 고침.
// 모질라 정책상 '코드'는 못 받지만 '설정값'(데이터)은 됨. 못 받으면 아래 기본값으로 그대로 돎(끊김 없음).
const CONFIG_URL = 'https://raw.githubusercontent.com/kimdh4790-cpu/mbti-logistics/main/cp-live-config.json';
// quietFrom~quietTo (KST 시) 사이엔 '다시 로그인' 알림을 안 보냄 — 밤에 깨워도 번호를 넣을 수 없어 잠만 깨기 때문 (사용자 2026-12-26 "자는 동안 끊겼다고 연락 와서 잠을 못 자")
const DEFAULTS = { every: 10, otpPoll: 3, menusPerCycle: 3, riderEvery: 1, loginRe: '', otpRe: '', quietFrom: 0, quietTo: 7, dateOptRe: '' };
let CFG = Object.assign({}, DEFAULTS);
async function loadCfg() {
  try {
    const r = await fetch(CONFIG_URL + '?t=' + Math.floor(Date.now() / 3e5), { cache: 'no-store' });
    if (!r.ok) throw 0;
    const j = await r.json();
    if (!j || typeof j !== 'object') throw 0;
    const next = Object.assign({}, DEFAULTS);
    for (const k of Object.keys(DEFAULTS)) if (typeof j[k] === typeof DEFAULTS[k]) next[k] = j[k];
    CFG = next; await st.set({ cfg: CFG, cfgAt: Date.now() });
  } catch (e) {
    try { const { cfg } = await st.get('cfg'); if (cfg && typeof cfg === 'object') CFG = Object.assign({}, DEFAULTS, cfg); } catch (e2) {}
  }
  if (typeof CFG.every === 'number' && CFG.every >= 1 && CFG.every <= 60 && CFG.every !== EVERY) {
    EVERY = CFG.every; try { chrome.alarms.create('cp', { periodInMinutes: EVERY, delayInMinutes: 1 }); } catch (e) {}
  }
}
const kstHour = () => new Date(Date.now() + 9 * 3600e3);
function inWindow() { // 지금은 안 씀(24시간)
  const k = kstHour(), h = k.getUTCHours(), m = k.getUTCMinutes(); return h >= 9 || (h === 0 && m < 15); }
// 밤(기본 00~07 KST)엔 로그인 풀림 알림을 보내지 않음. 시작·끝이 같으면 조용한 시간 없음. from>to 면 자정을 걸친 구간(예: 22~07)
function quietNow() {
  const f = CFG.quietFrom, t = CFG.quietTo; if (typeof f !== 'number' || typeof t !== 'number' || f === t) return false;
  const h = kstHour().getUTCHours(); return f < t ? (h >= f && h < t) : (h >= f || h < t);
}
const quiet = p => { if (p && p.catch) p.catch(() => {}); };
const badge = (text, color) => { try { quiet(chrome.action.setBadgeText({ text })); if (color) quiet(chrome.action.setBadgeBackgroundColor({ color })); } catch (e) {} };

// 20분마다 읽으면 그게 곧 새로고침이라, 따로 하던 20분 새로고침(touch)은 끔
function setup() { chrome.alarms.create('cp', { periodInMinutes: EVERY, delayInMinutes: 1 }); quiet(chrome.alarms.clear('touch')); chrome.alarms.create('lreq', { periodInMinutes: 1 }); chrome.alarms.create('cfg', { periodInMinutes: 60, delayInMinutes: 0.1 }); quiet(loadCfg()); }

// ── 로그인 오래 유지 (사용자 2026-12-16 "최대한 사람 손 없이"): 2단계 인증을 대신 넘기지는 않고, 정상 사용처럼 자주 들르기만 함
// 1) 20분마다 열려 있는 실시간 현황 탭을 새로고침만 함 (읽기·누르기 없음). 쿠팡 로그인이 '안 쓰면 풀리는' 방식이면 이걸로 유지됨
async function touch() {
  try {
    const { want, settleWant, scout } = await st.get(['want', 'settleWant', 'scout']);
    if (want && Date.now() - want < 10 * 60e3) return; // 1시간 차례 진행 중
    if (settleWant && Date.now() - (settleWant.busy || settleWant.at || 0) < 5 * 60e3) return;
    if (scout && !scout.done && Date.now() - scout.at < 15 * 60e3) return;
    const tabs = await chrome.tabs.query({ url: 'https://partner.coupangeats.com/*' });
    const t = tabs.find(x => /peak-dashboard/.test(x.url || ''));
    if (!t) return;
    await chrome.tabs.reload(t.id);
    const { touchN } = await st.get('touchN');
    await st.set({ touchAt: Date.now(), touchN: (touchN || 0) + 1 });
    setTimeout(cookieInfo, 15000);
  } catch (e) {}
}
// 2) 로그인 쿠키가 언제 끝나는지(이름·만료 시각만, 값은 읽지도 저장하지도 않음) → 팝업에 표시. 정해진 시간으로 끝나는지 알려고
async function cookieInfo() {
  try {
    if (!chrome.cookies) return;
    const L = [];
    for (const d of ['coupangeats.com', 'coupang.com']) {
      const cs = await chrome.cookies.getAll({ domain: d });
      for (const c of cs) L.push({ d: c.domain, n: String(c.name).slice(0, 40), e: c.session ? 0 : Math.round((c.expirationDate || 0) * 1000) });
    }
    // 하루 안에 끝나는 것만 (보통 로그인 관련), 빨리 끝나는 순
    const soon = L.filter(x => x.e && x.e - Date.now() < 36 * 3600e3).sort((a, b) => a.e - b.e).slice(0, 8);
    await st.set({ ck: { at: Date.now(), n: L.length, sess: L.filter(x => !x.e).length, soon } });
  } catch (e) {}
}
chrome.runtime.onInstalled.addListener(setup);
chrome.runtime.onStartup.addListener(setup);

// 탭 찾기 → 있으면 새로고침, 없으면 뒤쪽에 새로 염(창이 하나도 없으면 작은 창)
// show=true: 그 탭을 앞으로 (폰 파이어폭스는 뒤쪽 탭을 그리지 않아 숫자를 못 읽을 수 있음)
async function openOrReload(url, match, show) {
  const tabs = await chrome.tabs.query({ url: match });
  if (tabs.length) {
    await chrome.tabs.reload(tabs[0].id);
    if (show) { try { await chrome.tabs.update(tabs[0].id, { active: true }); } catch (e) {} }
    return 'found';
  }
  try { await chrome.tabs.create({ url, active: !!show, pinned: true }); }
  catch (e) {
    try { await chrome.tabs.create({ url, active: !!show }); }
    catch (e2) { if (chrome.windows) await chrome.windows.create({ url, focused: false, state: 'minimized' }); }
  }
  return 'new';
}

// 쿠팡이츠 파트너 탭 찾기: 실시간 현황 주소가 바뀌어도(peak-dashboard → rider-performance, 2026-12-15 폰) 새 탭을 계속 열지 않게
// 파트너 사이트 탭이 있으면 그 탭을 씀(현황 화면이면 새로고침, 다른 화면이면 실시간 현황으로 이동). 없을 때만 새로 엶
async function openDash(show) {
  let tabs = [];
  try { tabs = await chrome.tabs.query({ url: 'https://partner.coupangeats.com/*' }); } catch (e) {}
  const pick = tabs.find(t => /peak-dashboard/.test(t.url || '')) || tabs.find(t => /rider-performance/.test(t.url || '')) || tabs[0];
  if (pick) {
    // 실시간 현황(peak-dashboard)이면 새로고침, 다른 화면(라이더 목록 rider-performance 등)이면 실시간 현황 주소로 이동
    if (/peak-dashboard/.test(pick.url || '')) await chrome.tabs.reload(pick.id);
    else await chrome.tabs.update(pick.id, { url: DASH });
    if (show) { try { await chrome.tabs.update(pick.id, { active: true }); } catch (e) {} }
    return 'found';
  }
  return openOrReload(DASH, DASH + '*', show);
}

// 최근 기록 (2026-12-16: 밤새 로그인이 풀렸는데 언제·왜인지 알 수 없었음) — 시도·성공·로그인 풀림을 시각과 함께 24개까지
async function hist(x) { try { const { hist: H } = await st.get('hist'); const L = (H || []).concat([[Date.now(), x]]).slice(-144); await st.set({ hist: L }); } catch (e) {} }
// 로그인 풀림: 팝업 '!' + 최근 기록 + DONWAY 카드에 '로그인 풀림' (한 시간에 한 번만 보냄)
async function loginLost() {
  const { loginSentAt, needLogin: was } = await st.get(['loginSentAt', 'needLogin']);
  badge('!', '#d64545');
  if (!was) {
    // 유지 시간을 기록으로 남김(짐작 금지, 사용자 2026-12-26): 로그인 성공 뒤 몇 분 만에 풀렸는지 + 마지막 새로고침 몇 분 전인지
    const { touchAt, loginOkAt } = await st.get(['touchAt', 'loginOkAt']);
    const live = loginOkAt ? ' (유지 ' + Math.round((Date.now() - loginOkAt) / 60e3) + '분' + (touchAt ? ', 마지막 새로고침 ' + Math.round((Date.now() - touchAt) / 60e3) + '분 전)' : ')') : (touchAt ? ' (마지막 새로고침 ' + Math.round((Date.now() - touchAt) / 60e3) + '분 전)' : '');
    await hist('로그인 풀림' + live + (quietNow() ? ' · 밤이라 알림 안 보냄' : ''));
  }
  await st.set({ needLogin: true });
  chrome.alarms.create('lreq', { periodInMinutes: 1 }); // 풀려 있는 동안 1분마다 DONWAY에 '다시 로그인' 요청이 있는지 물어봄
  if (!quietNow() && (!loginSentAt || Date.now() - loginSentAt > 60 * 60e3)) { await post({ needLogin: true, reason: 'login' }); await st.set({ loginSentAt: Date.now() }); }
}
// 쿠팡 로그인 화면(xauth.coupang.com 2단계 인증 등)으로 넘어가면 우리 화면 읽기가 안 돌아서 풀린 줄 몰랐음 (2026-12-16 19:53 폰)
// → 탭 주소만 보고 알림. 로그인 화면에서는 아무것도 누르거나 넣지 않음
const isLoginUrl = u => /^https:\/\/(xauth|login|accounts?)\.coupang\.com\//.test(u || '') || /^https:\/\/partner\.coupangeats\.com\/.*(login|signin)/i.test(u || '');
chrome.tabs.onUpdated.addListener((id, ch, tab) => { const u = ch.url || (ch.status === 'complete' && tab && tab.url); if (u && isLoginUrl(u)) { loginLost(); if (ch.status === 'complete') setTimeout(() => autoLogin(id), 4000); } });
// 인증번호 원격 입력 (사용자 2026-12-17 "폰은 집에 두는데"): 사람이 자기 폰 DONWAY 화면에 넣은 번호를 서버에서 받아 쿠팡 인증 칸에 채움.
// 메일은 읽지 않음. 10초마다 최대 8분 기다림. 번호는 저장하지 않음
// 서버에 묻기: 사람이 넣은 인증번호(code)·사람이 누른 '다시 로그인 시작'(relogin). res 를 주면 결과만 알려 줌
async function pull(res, cmd) {
  try {
    const { key } = await st.get('key'); if (!key) return {};
    const r = await fetch(API.replace('/api/cp-live-push', '/api/cp-otp-pull'), { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Bm-Key': key }, body: JSON.stringify(res ? { res } : cmd ? { cmd: 1 } : {}) });
    return (await r.json()) || {};
  } catch (e) { return {}; }
}
// 다시 로그인 시작 (사용자 2026-12-19 "알림을 그때 안 보면 끝? 버튼 누르면 로그인 할 수 있게"):
// 사람이 DONWAY 화면에서 버튼을 누르면 → 로그인 화면을 처음부터 다시 열고, 파이어폭스가 채워 둔 아이디·비번으로 [로그인]을 한 번 누름
// → 쿠팡이 새 인증번호 메일을 보냄 → 사람이 그 번호를 DONWAY 화면에 넣음. 아이디·비번·메일은 읽지 않음. 2분에 한 번만.
async function relogin() {
  const { reloginAt } = await st.get('reloginAt');
  if (reloginAt && Date.now() - reloginAt < 2 * 60e3) return;
  await st.set({ reloginAt: Date.now(), autoLoginAt: 0, otpSentAt: 0, mailAt: 0 });
  await hist('DONWAY에서 다시 로그인 요청 받음');
  let id = 0;
  try {
    const all = await chrome.tabs.query({});
    const t = all.find(x => isLoginUrl(x.url)) || all.find(x => /^https:\/\/partner\.coupangeats\.com\//.test(x.url || ''));
    if (t) { await chrome.tabs.update(t.id, { url: DASH }); id = t.id; }
    else { const n = await chrome.tabs.create({ url: DASH, active: false }); id = n && n.id; }
  } catch (e) {}
  // 25초 뒤에도 로그인 화면이 아니면 이미 로그인된 것 → 알리고 바로 수집
  setTimeout(async () => { try {
    const t = await chrome.tabs.get(id);
    if (!t || !t.url || !/partner\.coupangeats\.com/.test(t.url) || isLoginUrl(t.url)) return;
    let lg = false; // 1.1.28: 주소는 로그인처럼 안 생겼어도 화면 글자가 로그인/인증이면 '이미 로그인' 처리하지 않음
    try { const [r] = await chrome.scripting.executeScript({ target: { tabId: id }, func: () => { const x = (document.body && document.body.innerText) || ''; return /(로그인|비밀번호|인증\s*(번호|코드)|2단계)/.test(x) && !/로그아웃|피크타임별/.test(x); } }); lg = !!(r && r.result); } catch (e) {}
    if (lg) { await loginLost(); await autoLogin(id); }
    else { await pull('in'); await hist('이미 로그인돼 있음'); collect(false); }
  } catch (e) {} }, 25e3);
}
async function lreqTick() {
  // 1.1.23 (사용자 2026-12-21 "일반폰으로도 돌릴 수 있게"): 로그인돼 있을 때도 1분마다 물어봄 → DONWAY 화면에서 사람이 누른 [지금 수집]·[정산서 지금 받기]를 받아 실행
  if (otpBusy) return; // 인증번호 기다리는 중엔 그쪽이 10초마다 같이 물어봄
  const j = await pull('', true); if (j.relogin) await relogin();
  if (j.cmd === 'now') { await hist('DONWAY에서 지금 수집 요청 받음'); await doNow(); }
  if (j.cmd === 'settle') { await hist('DONWAY에서 정산서 받기 요청 받음'); await doSettle(); }
}
async function doNow() { await st.set({ scout: null, settleWant: null }); await collect(true); }
async function doSettle() {
  await st.set({ scout: null, settleWant: { at: Date.now() }, settleRes: { at: Date.now(), n: 0, lines: ['정산서 화면 여는 중…'] } });
  const SD = 'https://partner.coupangeats.com/page/settlement-download';
  let tabs = []; try { tabs = await chrome.tabs.query({ url: 'https://partner.coupangeats.com/*' }); } catch (e) {}
  if (tabs[0]) { await chrome.tabs.update(tabs[0].id, { url: SD, active: true }); } else await chrome.tabs.create({ url: SD, active: true });
}
let otpBusy = false, otpEnd = 0;
async function otpWait(id) {
  otpEnd = Date.now() + 8 * 60e3; // 다시 로그인하면 기다리는 시간도 다시 8분
  if (otpBusy) return; otpBusy = true;
  try {
    const { key } = await st.get('key'); if (!key) return;
    while (Date.now() < otpEnd) {
      await new Promise(r => setTimeout(r, 3e3)); // 1.1.29: 사람이 DONWAY에 넣은 번호를 더 빨리(3초) 집어넣게 (인증번호 유효시간 대비)
      let t; try { t = await chrome.tabs.get(id); } catch (e) { return; }
      if (!t || !isLoginUrl(t.url)) return; // 이미 넘어감
      const j = await pull(); const code = j.code || '';
      if (j.relogin) { otpBusy = false; await relogin(); return; }
      if (!/^\d{4,8}$/.test(code)) continue;
      // ① 6자리를 칸에 제대로 넣고(React 등이 인식하게 input/change/keyup + 네이티브 setter, 한 칸짜리 6개면 하나씩)
      //    ② [인증 완료]가 실제로 켜질 때까지 최대 4초 기다렸다 누름
      const [r] = await chrome.scripting.executeScript({ target: { tabId: id }, args: [code], func: async code => {
        const sleep = ms => new Promise(r => setTimeout(r, ms));
        const vis = e => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0; };
        const near = e => { const p = e.closest('label') || e.parentElement; return ((p && p.innerText) || '').slice(0, 40); };
        const setNative = (el, v) => { const s = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set; el.focus(); s.call(el, v); el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); el.dispatchEvent(new KeyboardEvent('keyup', { bubbles: true })); };
        const ed = [...document.querySelectorAll('input')].filter(e => vis(e) && !e.readOnly && !e.disabled && !/hidden|password|checkbox|radio|submit|button/.test(e.type || ''));
        const digs = ed.filter(e => e.maxLength === 1);
        if (digs.length >= 4 && digs.length >= code.length) { digs.slice(0, code.length).forEach((el, i) => setNative(el, code[i])); }
        else {
          const inp = ed.find(e => /one-time-code/.test(e.autocomplete || '')) || ed.find(e => /인증|코드|code|otp/i.test((e.placeholder || '') + (e.name || '') + (e.id || '')))
            || ed.find(e => /인증\s*(코드|번호)/.test(near(e)) && !/이메일|휴대|아이디/.test(near(e))) || (ed.length === 1 ? ed[0] : null) || ed.filter(e => !e.value).pop() || null;
          if (!inp) return 'noinput';
          setNative(inp, code);
        }
        await sleep(300);
        const find = () => [...document.querySelectorAll('body *')].filter(e => vis(e) && /^(인증\s*완료|확인|인증하기|다음|제출|로그인)$/.test((e.innerText || e.value || '').trim())).sort((x, y) => x.querySelectorAll('*').length - y.querySelectorAll('*').length)[0];
        let el = find(); if (!el) return 'nobtn';
        const btnOf = e => e.closest('button,a,[role=button]') || e;
        let on = false; for (let i = 0; i < 10; i++) { el = find() || el; const bt = btnOf(el); if (bt && !bt.disabled && bt.getAttribute('aria-disabled') !== 'true') { on = true; break; } await sleep(400); }
        btnOf(find() || el).click();
        return on ? 'entered' : 'btndis'; // btndis = 끝까지 버튼이 안 켜졌는데도 눌러는 봄
      } });
      const res = r && r.result;
      if (res === 'noinput') { await hist('인증번호 칸 못 찾음 (noinput)'); return; }
      if (res === 'nobtn') { await hist('인증 완료 버튼 못 찾음 (nobtn)'); return; }
      // ③ 누른 뒤 로그인이 진짜 됐는지(로그인 화면을 벗어났는지) 최대 8초 확인
      let left = false;
      for (let i = 0; i < 16; i++) { await new Promise(r => setTimeout(r, 500)); let t; try { t = await chrome.tabs.get(id); } catch (e) { left = true; break; } if (!t || !isLoginUrl(t.url)) { left = true; break; } }
      if (left) { await st.set({ loginOkAt: Date.now() }); await hist('재로그인 성공 (인증 완료까지 됨)'); return; }
      // ④ 아직 로그인 화면 → 오류 글자·버튼 잠김 확인해 정확히 기록
      let diag = res === 'btndis' ? 'btnlock' : 'stay';
      try {
        const [e2] = await chrome.scripting.executeScript({ target: { tabId: id }, func: () => {
          const b = (document.body && document.body.innerText) || '';
          const m = b.match(/[^\n]{0,18}(틀렸|만료|유효하지|다시\s*시도|일치하지|실패|잘못)[^\n]{0,8}/);
          const btn = [...document.querySelectorAll('body *')].find(e => /^(인증\s*완료|확인)$/.test((e.innerText || '').trim()));
          const bt = btn && (btn.closest('button,a,[role=button]') || btn);
          return { err: m ? m[0].trim() : '', locked: bt ? !!(bt.disabled || bt.getAttribute('aria-disabled') === 'true') : null };
        } });
        const d = e2 && e2.result;
        if (d && d.err) diag = 'err:' + d.err; else if (d && d.locked) diag = 'btnlock';
      } catch (e) {}
      await hist(diag.slice(0, 4) === 'err:' ? ('인증 실패: ' + diag.slice(4)) : diag === 'btnlock' ? '인증 완료 버튼이 안 켜짐 (6자리 인식 실패로 보임)' : '6자리 넣고 완료 눌렀으나 로그인 안 됨 (코드 만료·오류 가능)');
      return;
    }
    await hist('인증번호 8분 기다렸는데 안 옴');
  } catch (e) {} finally { otpBusy = false; }
}
// 인증 메일 요청 (2026-12-20 사용자 "인증번호 멜로 안 오는데"): 2단계 인증 화면은 [이메일로 인증] 탭에서 [인증 요청]을 눌러야 메일이 옴.
// 그 두 개만 누름(사람이 받을 메일을 보내 달라는 요청). 번호는 계속 사람이 메일에서 보고 DONWAY에 넣음 — 메일은 읽지 않음.
// 화면에 처음 왔을 때 한 번, 그리고 사람이 DONWAY에서 [수집 폰 다시 로그인 시작]을 눌렀을 때(asked)는 '재요청'도 누름
async function otpMail(id, asked) {
  try {
    const { mailAt } = await st.get('mailAt');
    if (mailAt && Date.now() - mailAt < 3 * 60e3) return;
    await st.set({ mailAt: Date.now() });
    const [r] = await chrome.scripting.executeScript({ target: { tabId: id }, args: [!!asked], func: async asked => {
      const vis = e => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0; };
      const sleep = ms => new Promise(r => setTimeout(r, ms));
      const small = list => list.sort((a, b) => a.querySelectorAll('*').length - b.querySelectorAll('*').length)[0];
      const all = re => [...document.querySelectorAll('body *')].filter(e => vis(e) && re.test((e.innerText || '').trim()));
      // 1) '이메일로 인증' 유형 탭을 최대 6초 기다렸다 누름 (화면이 늦게 그려져 1.1.29까지 못 찾던 noreq/notab 고침). 휴대전화·문자 쪽은 절대 안 누름
      let tab = null;
      for (let i = 0; i < 12 && !tab; i++) { tab = small(all(/^이메일(로)?\s*인증(받기)?$/)); if (!tab) await sleep(500); }
      if (!tab) return 'notab';
      (tab.closest('button,a,[role=button],[role=tab]') || tab).click();
      // 2) 인증(번호) 요청/재요청/재전송 버튼을 최대 6초 기다렸다 누름. 휴대·문자·SMS 글자가 든 건 제외, 눌러도 안 되는(카운트다운) 버튼은 건너뜀
      const reqRe = /^인증\s*(번호|코드)?\s*(요청|받기|전송|발송|재\s*요청|재\s*전송|재\s*발송)$/;
      let b = null, how = '', sawDisabled = false;
      for (let i = 0; i < 12 && !b; i++) {
        const cands = all(reqRe).filter(e => !/휴대|문자|SMS/i.test(e.innerText || ''));
        const ok = cands.filter(e => { const btn = e.closest('button,a,[role=button]') || e; return !btn.disabled && btn.getAttribute('aria-disabled') !== 'true'; });
        if (ok.length) { b = small(ok); how = /재/.test(b.innerText || '') ? 'remail' : 'mail'; }
        else { if (cands.length) sawDisabled = true; await sleep(500); }
      }
      if (!b) return sawDisabled ? 'wait' : 'noreq'; // wait = 재요청 버튼이 잠시 잠김(이미 메일 보냈을 때 카운트다운)
      (b.closest('button,a,[role=button]') || b).click();
      return how;
    } });
    const res = r && r.result;
    try {
      const [d] = await chrome.scripting.executeScript({ target: { tabId: id }, func: () => {
        const vis = e => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0; };
        const m = x => String(x || '').replace(/\d{4,}/g, '#').replace(/\S+@\S+/g, '@').slice(0, 14);
        const T = [...new Set([...document.querySelectorAll('body *')].filter(e => vis(e) && !e.children.length && /인증|요청|완료|확인|로그인|전송|받기|발송|남은|초$|\d:\d\d/.test(e.innerText || '') && (e.innerText || '').trim().length <= 14).map(e => e.tagName.toLowerCase() + ':' + m((e.innerText || '').trim())))].slice(0, 12);
        const I = [...document.querySelectorAll('input')].filter(vis).map(e => (e.type || 'text') + (e.readOnly ? '(읽기)' : '') + (e.disabled ? '(막힘)' : '') + '/' + m(e.name || e.id) + '/' + m(e.placeholder) + (e.value ? '/값있음' : '')).slice(0, 6);
        return { T, I, fr: document.querySelectorAll('iframe').length };
      } });
      await st.set({ otpDiag: { at: Date.now(), res, d: d && d.result } });
    } catch (e) {}
    await hist(res === 'mail' ? '인증 메일 요청 누름' : res === 'remail' ? '인증 메일 재요청 누름' : res === 'wait' ? '인증 메일 이미 보냄 (재요청 잠시 잠김)' : '인증 메일 요청 버튼 못 찾음 (' + res + ')');
    if (res !== 'mail' && res !== 'remail' && res !== 'wait') await st.set({ mailAt: 0 });
  } catch (e) {}
}
async function loginTabOpen() { try { const t = await chrome.tabs.query({}); return t.some(x => isLoginUrl(x.url)); } catch (e) { return false; } }
// 다시 로그인 (사용자 2026-12-17 00:53 카드 선택 "자동으로 누르기 (1시간 1번)"): 파이어폭스가 꺼졌다 켜지면 '브라우저 닫으면 끝' 쿠키가 사라져 로그인 화면이 뜸(12/17 00:5x 폰).
// 파이어폭스가 이미 아이디·비밀번호를 채워 둔 경우에만 [로그인] 버튼을 한 번 누름. 우리는 아이디·비번을 읽거나 넣지 않음.
// 1시간에 1번만(계정 잠김 방지), 인증번호(2단계) 화면이면 아무것도 안 하고 알림만.
async function autoLogin(id) {
  try {
    const { autoLoginAt, autoLoginOff, otpSentAt, reloginAt } = await st.get(['autoLoginAt', 'autoLoginOff', 'otpSentAt', 'reloginAt']);
    const asked = !!(reloginAt && Date.now() - reloginAt < 5 * 60e3); // 사람이 방금 DONWAY에서 '다시 로그인 시작'을 누름
    const may = asked || (!autoLoginOff && !(autoLoginAt && Date.now() - autoLoginAt < 60 * 60e3));
    // 저장한 아이디·비번 (사용자 2026-12-21 카드 '저장해서 자동 입력'): 안드로이드 파이어폭스가 저장된 비번을 스스로 안 채워 매번 '비어 있음'으로 멈춤.
    // 이 폰 안(확장 저장소)에만 두고 서버로 보내지 않음·기록에 안 남김. 쿠팡 로그인 화면(isLoginUrl)에서만 넣음.
    // 넣고 눌렀는데 또 비번 화면이면 틀린 것 → 계정 잠김 방지로 자동 입력을 멈춤(credBad, 다시 저장하면 풀림)
    const { cpCred, credBad, credTry, credN } = await st.get(['cpCred', 'credBad', 'credTry', 'credN']);
    let tabUrl = ''; try { tabUrl = (await chrome.tabs.get(id)).url || ''; } catch (e) {}
    const retried = !!(credTry && Date.now() - credTry < 90e3);
    const cred = (may && !credBad && !retried && (credN || 0) < 2 && cpCred && cpCred.i && cpCred.p) ? cpCred : null; // 1.1.28: isLoginUrl 조건 제거(2단계 화면 주소가 안 맞던 문제)
    const [r] = await chrome.scripting.executeScript({ target: { tabId: id }, args: [may && !retried, cred], func: (may, cred) => {
      const vis = e => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0; };
      const t = (document.body && document.body.innerText) || '';
      if (/인증\s*번호|인증\s*코드|2단계|OTP/i.test(t)) return 'otp';
      const pw = [...document.querySelectorAll('input[type=password]')].filter(vis);
      if (pw.length !== 1) return 'nopw';
      const id = [...document.querySelectorAll('input[type=text],input[type=email],input:not([type])')].filter(vis)[0];
      let filled = false;
      if (id && cred && (!id.value || !pw[0].value)) {
        const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
        for (const [e, v] of [[id, cred.i], [pw[0], cred.p]]) { set.call(e, v); e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); }
        filled = true;
      }
      if (!id || !id.value || !pw[0].value) return 'empty';
      const b = [...document.querySelectorAll('button,input[type=submit]')].filter(vis).find(e => /^로그인$/.test((e.innerText || e.value || '').trim()));
      if (!b) return 'nobtn';
      if (!may) return 'wait';
      setTimeout(() => b.click(), filled ? 400 : 0); return filled ? 'filled' : 'clicked';
    } });
    let res = r && r.result;
    // 넣고 누른 직후(90초 안)에는 다시 누르지 않음. 칸이 비워져 있으면(쿠팡이 거절) 또는 두 번 넣고도 인증 화면에 못 가면 멈춤
    if (((retried && res === 'empty') || (!retried && (credN || 0) >= 2 && res === 'empty')) && cpCred && !credBad) {
      await st.set({ credBad: true, credTry: 0 }); await hist('저장한 아이디·비번으로 로그인 안 됨 → 자동 입력 멈춤 (팝업에서 다시 저장)');
      if (asked) await pull('nopw'); return;
    }
    if (res === 'filled') { await st.set({ credTry: Date.now(), credN: (credN || 0) + 1 }); await hist('저장한 아이디·비번 넣음'); res = 'clicked'; }
    else if (res === 'otp' && (credTry || credN)) await st.set({ credTry: 0, credN: 0 });
    if (asked && /^(clicked|otp|empty|nopw|nobtn)$/.test(res || '')) await pull(res); // DONWAY 화면에 어디까지 됐는지 보여 줌
    if (res === 'clicked') { await st.set({ autoLoginAt: Date.now() }); await hist('자동 로그인 누름'); setTimeout(() => autoLogin(id), 8000); }
    else if (res === 'otp') {
      // 인증번호는 사람이 넣음 → DONWAY 앱 알림으로 대리점 폰에 바로 알림 (1시간에 1번)
      if (quietNow()) { await hist('인증번호 화면 · 밤이라 알림 안 보냄'); }
      else if (!otpSentAt || Date.now() - otpSentAt > 60 * 60e3) { await hist('인증번호 화면 · 사람 필요 (앱 알림 보냄)'); await post({ needLogin: true, reason: 'otp' }); await st.set({ otpSentAt: Date.now(), loginSentAt: Date.now() }); }
      await otpMail(id, asked);
      otpWait(id);
    }
    else if (res === 'empty') await hist('자동 로그인 못 함 (아이디·비번 비어 있음)');
  } catch (e) {}
}
async function collect(force) {
  const { key, riderUrl, scout, settleWant } = await st.get(['key', 'riderUrl', 'scout', 'settleWant']);
  if (!key) { badge('키', '#c9a84c'); return; }
  // 하단 탭 읽는 중이면 이번 차례는 건너뜀 (화면을 옮기면 둘 다 망가짐)
  // 1.1.35: 화면 구조 훑기(scout)가 끝나지 않으면 15분 동안 수집을 건너뛰던 것을 고침 (2026-12-26 21:05 뒤 수집 멈춤 — 1.1.34 자동 훑기가 안 끝남)
  //  → 4분까지만 3분 뒤로 미루고, 그래도 안 끝났으면 훑기를 접고 수집함. 자동 훑기는 다음에 다시 해 봄(버전마다 3번까지)
  if (!force && scout && !scout.done && Date.now() - scout.at < 15 * 60e3) {
    if (Date.now() - scout.at < 4 * 60e3) { chrome.alarms.create('cp2', { delayInMinutes: 3 }); return; }
    const g = await st.get(['scanTry']); const v = chrome.runtime.getManifest().version;
    const n = g.scanTry && g.scanTry.v === v ? g.scanTry.n : 0;
    await st.set(Object.assign({ scout: Object.assign({}, scout, { done: true, gaveUp: true }), scanTry: { v, n: n + 1 } }, n + 1 < 3 ? { scanAuto: '' } : {}));
    await hist('화면 구조 훑기가 안 끝나 접고 수집함');
  }
  // 정산서 읽는 중(5분 안)이면 이번 차례는 5분 뒤로 미룸
  if (!force && settleWant && Date.now() - (settleWant.busy || settleWant.at) < 3 * 60e3) { chrome.alarms.create('cp2', { delayInMinutes: 4 }); return; }
  await st.set({ want: Date.now(), dash: null, riders: null, tryAt: Date.now(), diag: null, step: '', stepAt: 0, touchAt: Date.now() });
  await hist(force ? '시도(지금 보내기)' : '시도');
  // 로그인 화면 탭만 남아 있으면 새 탭을 또 열지 않음 (열어도 로그인 화면으로 넘어감)
  if (!force && await loginTabOpen()) { let p = []; try { p = await chrome.tabs.query({ url: 'https://partner.coupangeats.com/*' }); } catch (e) {} if (!p.length) { await loginLost(); try { const L = (await chrome.tabs.query({})).filter(x => isLoginUrl(x.url)); if (L[0]) { await chrome.tabs.reload(L[0].id); } } catch (e) {} return; } }
  // 라이더 현황은 이제 같은 화면 안 버튼으로 읽음 (따로 탭 안 엶)
  const how = await openDash(force);
  await st.set({ tryHow: how, injected: 0 });
  // 3분 안에 화면 쪽 진행이 멈추면 원인을 남기고 한 번 더 넣어 봄
  chrome.alarms.create('check', { delayInMinutes: 3 });
}

const ORIGINS = ['https://partner.coupangeats.com/*', 'https://donway.ai.kr/*', 'https://3pl-settlement.coupangeats.com/*'];
// 새로고침 뒤 화면 쪽(content.js) 답이 없을 때: 탭 상태·사이트 접근 허용 여부를 남기고, 읽는 코드를 직접 넣어 봄
async function check(second) {
  const s = await st.get(['tryAt', 'lastAt', 'diag', 'helloAt', 'dash', 'step', 'stepAt', 'snip']);
  if (!s.tryAt) return;
  if ((s.lastAt && s.lastAt >= s.tryAt) || (s.diag && s.diag.at >= s.tryAt)) return;
  // 아직 움직이는 중이면(1분 안에 진행 소식) 1분 더 기다림
  if (s.stepAt && s.stepAt >= s.tryAt && Date.now() - s.stepAt < 60e3) { chrome.alarms.create(second ? 'check2' : 'check', { delayInMinutes: 1 }); return; }
  // 전체 숫자는 이미 받았으면 그것만이라도 보냄
  if (s.dash) { await flush(); return; }
  let perm = null, cp = null;
  try { perm = await chrome.permissions.contains({ origins: ORIGINS }); cp = await chrome.permissions.contains({ origins: [ORIGINS[0]] }); } catch (e) {}
  let tab = null;
  try { const tabs = await chrome.tabs.query({ url: 'https://partner.coupangeats.com/*' }); tab = tabs.find(x => /peak-dashboard/.test(x.url || '')) || tabs[0] || null; } catch (e) {}
  let inj = '';
  if (!second && tab && chrome.scripting) {
    try { await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ['cp-parse.js', 'content.js'] }); inj = 'ok'; }
    catch (e) { inj = String(e.message || e).slice(0, 80); }
  }
  const diag = { at: Date.now(), kind: 'noreply', perm, cp, hello: !!(s.helloAt && s.helloAt >= s.tryAt), tab: !!tab,
    status: tab ? tab.status : '', active: tab ? !!tab.active : false, discarded: tab ? !!tab.discarded : false,
    path: tab && tab.url ? String(tab.url).replace(/^https:\/\/[^/]+/, '').split('?')[0].slice(0, 60) : '', inj, second: !!second,
    step: s.stepAt && s.stepAt >= s.tryAt ? s.step : '', snip: s.stepAt && s.stepAt >= s.tryAt ? s.snip : '' };
  await st.set({ diag, injected: inj === 'ok' ? Date.now() : 0 });
  badge('?', '#c9a84c');
  if (!second && inj === 'ok') chrome.alarms.create('check2', { delayInMinutes: 3 });
}

async function post(body) {
  const { key } = await st.get('key');
  if (!key) return { status: 0, text: '연결 키 없음' };
  try {
    const r = await fetch(API, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Bm-Key': key }, body: JSON.stringify(body) });
    return { status: r.status, text: (await r.text()).slice(0, 200) };
  } catch (e) { return { status: 0, text: String(e.message || e).slice(0, 200) }; }
}

// 실시간 현황 + 라이더 현황을 모아 한 번에 보냄 (라이더 탭이 조금 늦게 올 수 있어 30초 기다림)
async function flush() {
  const s = await st.get(['dash', 'riders', 'lastAt']);
  if (!s.dash) return;
  const body = { vals: s.dash.vals };
  if (s.dash.sites && Object.keys(s.dash.sites).length) body.sites = s.dash.sites;
  if (s.riders && Date.now() - s.riders.at < 10 * 60e3) body.riders = s.riders.list;
  await sendBody(body, 0);
}
// 보내기 + 연결이 끊겨 실패하면(04:01 폰 'NetworkError') 2분 뒤 두 번까지 다시 보냄
async function sendBody(body, tries) {
  const r = await post(body);
  const ok = r.status >= 200 && r.status < 300;
  const retry = !ok && r.status === 0 && tries < 2 && !/연결 키/.test(r.text);
  await hist(ok ? '보냄' + (body.riders ? ' · 기사 ' + body.riders.length + '명' : '') : '보내기 실패');
  await st.set({ dash: null, riders: null, want: 0, lastAt: Date.now(), lastStatus: r.status, lastText: ok ? '' : r.text + (retry ? ' → 2분 뒤 다시 보냄' : ''), lastPct: body.vals.today.pct, lastRiders: body.riders ? body.riders.length : null, needLogin: false, loginOkAt: Date.now(), loginSentAt: 0, otpSentAt: 0, reloginAt: 0, mailAt: 0, diag: null, pend: retry ? { body, tries: tries + 1 } : null });
  if (retry) chrome.alarms.create('retry', { delayInMinutes: 2 });
  // 설치 뒤 한 번: 쿠팡 화면 5곳의 구조(칸 이름·버튼·날짜 목록)를 훑어 서버에 남김 (사용자 2026-12-26 "전부 봐야 알 거 아냐")
  if (ok) { try { const { scanAuto } = await st.get('scanAuto'); const v = chrome.runtime.getManifest().version; if (scanAuto !== v) { await st.set({ scanAuto: v }); chrome.alarms.create('scan', { delayInMinutes: 4 }); } } catch (e) {} }
  cookieInfo();
  badge(ok ? '' : '오류', '#d64545');
}
// ── 정산서 파일 (사용자 2026-12-15 "정산서 하루치·일주일치 자동 등록, 하루치는 전날 것")
// 화면 쪽이 읽은 거점별 엑셀 주소 → 파일을 받아 DONWAY 서버에 그대로 맡김(비밀번호 엑셀 그대로). 등록(정산 반영)은 DONWAY 대리점 화면이 함
const SETTLE_API = 'https://donway.ai.kr/api/cp-settle-push';
function toB64(u8) { let s = ''; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000)); return btoa(s); }
async function settleFetch(list) {
  const g = await st.get(['settleSent', 'key']);
  if (!g.key || !Array.isArray(list)) return;
  const sent = g.settleSent || {}, lines = [];
  // 받는 중에도 팝업에 보이게 먼저 적어 둠 (끝까지 못 가도 어디서 멈췄는지 알 수 있게)
  await st.set({ settleRes: { at: Date.now(), n: list.length, lines: list.length ? ['파일 ' + list.length + '개 받는 중…'] : ['화면에서 파일을 못 찾음'] } });
  for (const l of list.slice(0, 10)) {
    if (!l || !l.href || !/^https:\/\/3pl-settlement\.coupangeats\.com\//.test(l.href)) continue;
    const id = (l.kind || '') + '|' + (l.label || '') + '|' + (l.name || '');
    if (sent[id]) continue;
    try {
      const ac = new AbortController(), to = setTimeout(() => ac.abort(), 40000);
      const f = await fetch(l.href, { credentials: 'include', signal: ac.signal }).finally(() => clearTimeout(to));
      const b = new Uint8Array(await f.arrayBuffer());
      const host = (() => { try { return new URL(f.url).host; } catch (e) { return ''; } })();
      if (!f.ok) { lines.push(l.name + ' 받기 실패 ' + f.status + ' ' + host); continue; }
      if (b.length < 100) { lines.push(l.name + ' 빈 파일 ' + host); continue; }
      if (b.length > 950000) { lines.push(l.name + ' 너무 큼 ' + Math.round(b.length / 1024) + 'KB'); continue; }
      const p = await fetch(SETTLE_API, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Bm-Key': g.key }, body: JSON.stringify({ kind: l.kind, label: l.label, name: l.name, b64: toB64(b) }) });
      const j = await p.json().catch(() => ({}));
      if (p.ok && j.ok) { sent[id] = Date.now(); lines.push(l.name + (j.dup ? ' 이미 받음' : ' 보냄')); }
      else lines.push(l.name + ' 보내기 실패 ' + p.status + ' ' + String(j.error || '').slice(0, 40));
    } catch (e) { lines.push(l.name + ' 오류 ' + String(e.message || e).slice(0, 60)); }
  }
  for (const k of Object.keys(sent)) if (Date.now() - sent[k] > 45 * 86400e3) delete sent[k];
  await st.set({ settleSent: sent, settleRes: { at: Date.now(), n: list.length, lines: lines.slice(0, 12) } });
}

async function scanStart() {
  const { want, settleWant, needLogin } = await st.get(['want', 'settleWant', 'needLogin']);
  if (needLogin) return;
  // 수집·정산서 읽는 중이면 3분 뒤로 미룸
  if ((want && Date.now() - want < 6 * 60e3) || (settleWant && Date.now() - (settleWant.busy || settleWant.at || 0) < 5 * 60e3)) { chrome.alarms.create('scan', { delayInMinutes: 3 }); return; }
  await st.set({ scout: { at: Date.now(), out: [], next: 0, pending: true, done: false }, dbgText: '', dbgAt: 0 });
  await openDash(false);
}
// 1.1.37: 그 전 버전은 라이더 표 첫 쪽(10명)만 읽었음 → 이미 '읽음'으로 표시한 지난 날을 한 번 풀어 모든 쪽으로 다시 읽게 함
(async () => { try { const { pastVer } = await st.get('pastVer'); if (pastVer !== 'pages') await st.set({ pastVer: 'pages', pastDone: {}, pastTry: {}, pickSig: '' }); } catch (e) {} })();
async function retrySend() { const { pend } = await st.get('pend'); if (pend && pend.body) await sendBody(pend.body, pend.tries); }

chrome.alarms.onAlarm.addListener(a => {
  if (a.name === 'cp' || a.name === 'cp2') collect(false);
  if (a.name === 'flush') flush();
  if (a.name === 'retry') retrySend();
  if (a.name === 'check') check(false);
  if (a.name === 'check2') check(true);
  if (a.name === 'touch') touch();
  if (a.name === 'lreq') lreqTick();
  if (a.name === 'cfg') quiet(loadCfg());
  if (a.name === 'scan') scanStart();
});

chrome.runtime.onMessage.addListener((m, sender, reply) => {
  (async () => {
    // 1.1.2 폰(19:01): 하단 탭 읽기·정산서·1시간 차례가 겹쳐 서로 화면을 옮김 → 다른 일을 시키면 하단 탭 읽기는 끝냄
    if (m && m.cmd === 'now') { await doNow(); reply({ ok: true }); return; }
    // 화면 쪽 5분 확인: 알람이 잠들었어도 1시간 넘었으면 이번 차례 실행 (알람도 다시 걸어 둠)
    if (m && m.cmd === 'tick') { const { tryAt } = await st.get('tryAt'); if (!tryAt || Date.now() - tryAt > (EVERY - 3) * 60e3) { if (tryAt && Date.now() - tryAt > 90 * 60e3) await hist('쉬었다 깨어남 (' + Math.round((Date.now() - tryAt) / 36e5 * 10) / 10 + '시간 동안 시도 없음)'); setup(); await collect(false); } return; }
    // 하단 탭 모두 읽기 (한 번, 사람이 팝업에서 누를 때만): 화면 글자만 모음, 쿠팡 쪽 값은 안 바꿈
    // 정산서만 지금 받기 (팝업 버튼, 2026-12-15 18:22 폰: 정산서 줄이 안 떠서 바로 시험할 길) — 정산서 화면을 열어 파일 주소만 읽음
    if (m && m.cmd === 'settleNow') {
      await doSettle(); reply({ ok: true }); return;
    }
    if (m && m.cmd === 'scout') { await st.set({ scout: { at: Date.now(), out: [], next: 0, pending: true, done: false }, dbgText: '', dbgAt: 0 }); await openDash(true); reply({ ok: true }); return; }
    if (!m || !m.kind) return;
    if (m.kind === 'hello') { await st.set({ helloAt: Date.now(), helloPath: String(m.path || '').slice(0, 60) }); return; }
    if (m.kind === 'step') { const { stepT } = await st.get('stepT'); if (stepT && m.t && m.t < stepT) return; await st.set({ stepT: m.t || Date.now() }); await st.set({ step: String(m.step || '').slice(0, 90), stepAt: Date.now(), snip: String(m.snip || '').slice(0, 90) }); return; }
    if (m.kind === 'dash') {
      const up = { dash: { at: Date.now(), vals: m.vals, sites: m.sites || null } };
      if (!m.partial) Object.assign(up, { step: '다 읽음', stepAt: Date.now(), stepT: Date.now() });
      if (m.riderUrl) up.riderUrl = m.riderUrl;
      // 같은 화면 안 '라이더 현황' 버튼으로 읽었으면 그대로 씀 (따로 탭 안 엶)
      if (Array.isArray(m.riders) && m.riders.length) { up.riders = { at: Date.now(), list: m.riders }; up.riderUrl = ''; }
      await st.set(up);
      const { lastAt, want } = await st.get(['lastAt', 'want']);
      // 사람이 화면을 자주 열어도 5분에 한 번만 보냄. 30분 차례(want)면: 다 읽었으면(done) 바로, 전체만 먼저 온 것이면 3분 뒤(그 사이 다 읽으면 그때)
      if (want || !lastAt || Date.now() - lastAt > 5 * 60e3) chrome.alarms.create('flush', { delayInMinutes: m.partial ? 3 : 0.1 });
    } else if (m.kind === 'riders') {
      // 시계 메뉴 표가 비면 거점 화면에서 읽은 라이더를 그대로 둠
      if (Array.isArray(m.riders) && m.riders.length) await st.set({ riders: { at: Date.now(), list: m.riders } });
      if (m.done) { await st.set({ step: '다 읽음' + (m.riders && m.riders.length ? ' · 기사 ' + m.riders.length + '명' : ''), stepAt: Date.now(), stepT: Date.now() }); chrome.alarms.create('flush', { delayInMinutes: 0.1 }); }
    } else if (m.kind === 'ridersPast') {
      // 지난 날 기사별 거절·취소 (1.1.34): 날짜를 붙여 따로 보냄. 서버가 이미 더 많은 기록을 갖고 있으면 서버가 안 덮음
      const d = String(m.date || ''); if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) return;
      if (Array.isArray(m.riders) && m.riders.length) {
        const r = await post({ past: { date: d, riders: m.riders } });
        const ok = r.status >= 200 && r.status < 300;
        await hist('지난 날 ' + d.slice(5) + (ok ? ' 다시 읽어 보냄 · 기사 ' + m.riders.length + '명' : ' 보내기 실패'));
        // 서버가 아직 못 받는 상태(배포 전 등)면 시도 횟수를 되돌려 다음 차례에 다시 읽게 함
        if (!ok) { try { const { pastTry } = await st.get('pastTry'); if (pastTry && pastTry[d]) { pastTry[d]--; await st.set({ pastTry }); } } catch (e) {} return; }
      } else await hist('지난 날 ' + d.slice(5) + ' 기록 없음');
      const { pastDone } = await st.get('pastDone'); const done = pastDone || {};
      done[d] = Date.now();
      const cut = new Date(Date.now() - 70 * 86400e3).toISOString().slice(0, 10);
      Object.keys(done).forEach(k => { if (k < cut) delete done[k]; });
      await st.set({ pastDone: done });
    } else if (m.kind === 'pastInfo') {
      // 날짜 고르기가 있는지·며칠 전까지 되는지 서버에 남김 (바뀌었을 때만)
      const i = m.info || {};
      const sig = JSON.stringify([i.found, i.opts, i.err, i.got, i.skip, i.newTxt]);
      const { pickSig } = await st.get('pickSig');
      if (sig !== pickSig) { const r = await post({ pick: i }); if (r.status >= 200 && r.status < 300) await st.set({ pickSig: sig }); }
    } else if (m.kind === 'scan') {
      const r = await post({ scan: { v: chrome.runtime.getManifest().version, pages: Array.isArray(m.pages) ? m.pages.slice(0, 10) : [] } });
      const ok = r.status >= 200 && r.status < 300;
      await st.set({ scanAt: Date.now(), scanOk: ok });
      await hist('쿠팡 화면 구조 ' + (ok ? '보냄' : '보내기 실패'));
    } else if (m.kind === 'settleLinks') {
      await settleFetch(m.list);
    } else if (m.kind === 'seen' || m.kind === 'bad') {
      // 화면을 다 못 읽음: 무엇이 보였는지만 남김(글자 내용은 안 남김) → 팝업에 표시
      await st.set({ diag: Object.assign({ at: Date.now(), kind: m.kind }, m.diag || {}) });
      badge('?', '#c9a84c');
    } else if (m.kind === 'login') {
      // 1.1.28: 쿠팡 2단계 인증 화면이 partner.coupangeats.com 주소라 isLoginUrl 에 안 걸려 onUpdated 가 autoLogin 을 못 켰음
      // → content.js 가 글자로 로그인 화면을 알아보고 보낸 'login' 신호로도 autoLogin 을 돌림(메일 요청·인증칸 채우기 시작)
      await loginLost();
      const tid = sender && sender.tab && sender.tab.id;
      if (tid) setTimeout(function(){ autoLogin(tid); }, 1500);
    }
  })();
  return !!(m && (m.cmd === 'now' || m.cmd === 'scout' || m.cmd === 'settleNow'));
});
