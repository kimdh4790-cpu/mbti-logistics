// DONWAY 쿠팡이츠 실시간 연결 — 확장 프로그램 뒤쪽 (2026-12-14, 사용자 "자동으로 되는 방식")
// 30분마다(한국 시간 09~24시) 사용자가 로그인해 둔 쿠팡이츠 '실시간 현황' 탭을 새로고침 → content.js 가 읽은 값을 DONWAY 로 보냄
// 쿠팡이츠 화면은 평범한 브라우저 탭 그대로 씀. 로그인이 풀리면 DONWAY 에 알리고 아이콘에 '!' 표시(다시 로그인은 사람이 함)
'use strict';
const DASH = 'https://partner.coupangeats.com/page/peak-dashboard';
const API = 'https://donway.ai.kr/api/cp-live-push';
const EVERY = 30;

const st = {
  get: k => chrome.storage.local.get(k),
  set: o => chrome.storage.local.set(o),
};
const kstHour = () => new Date(Date.now() + 9 * 3600e3);
function inWindow() { const k = kstHour(), h = k.getUTCHours(), m = k.getUTCMinutes(); return h >= 9 || (h === 0 && m < 15); }
const quiet = p => { if (p && p.catch) p.catch(() => {}); };
const badge = (text, color) => { try { quiet(chrome.action.setBadgeText({ text })); if (color) quiet(chrome.action.setBadgeBackgroundColor({ color })); } catch (e) {} };

function setup() { chrome.alarms.create('cp', { periodInMinutes: EVERY, delayInMinutes: 1 }); }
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

async function collect(force) {
  if (!force && !inWindow()) return;
  const { key, riderUrl } = await st.get(['key', 'riderUrl']);
  if (!key) { badge('키', '#c9a84c'); return; }
  await st.set({ want: Date.now(), dash: null, riders: null, tryAt: Date.now(), diag: null });
  // 라이더 탭 먼저, 실시간 현황 탭을 마지막에 앞으로 (화면에 보이는 탭이 확실히 그려짐)
  if (riderUrl) await openOrReload(riderUrl, riderUrl.split('?')[0] + '*', false);
  const how = await openOrReload(DASH, 'https://partner.coupangeats.com/page/peak-dashboard*', force);
  await st.set({ tryHow: how });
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
  if (s.riders && Date.now() - s.riders.at < 10 * 60e3) body.riders = s.riders.list;
  const r = await post(body);
  const ok = r.status >= 200 && r.status < 300;
  await st.set({ dash: null, riders: null, want: 0, lastAt: Date.now(), lastStatus: r.status, lastText: ok ? '' : r.text, lastPct: s.dash.vals.today.pct, lastRiders: body.riders ? body.riders.length : null, needLogin: false, loginSentAt: 0, diag: null });
  badge(ok ? '' : '오류', '#d64545');
}

chrome.alarms.onAlarm.addListener(a => {
  if (a.name === 'cp') collect(false);
  if (a.name === 'flush') flush();
});

chrome.runtime.onMessage.addListener((m, sender, reply) => {
  (async () => {
    if (m && m.cmd === 'now') { await collect(true); reply({ ok: true }); return; }
    if (!m || !m.kind) return;
    if (m.kind === 'dash') {
      const up = { dash: { at: Date.now(), vals: m.vals } };
      if (m.riderUrl) up.riderUrl = m.riderUrl;
      await st.set(up);
      const { lastAt, want } = await st.get(['lastAt', 'want']);
      // 사람이 화면을 자주 열어도 5분에 한 번만 보냄. 30분 차례(want)면 바로
      if (want || !lastAt || Date.now() - lastAt > 5 * 60e3) chrome.alarms.create('flush', { delayInMinutes: 0.5 });
    } else if (m.kind === 'riders') {
      await st.set({ riders: { at: Date.now(), list: m.riders || [] } });
    } else if (m.kind === 'seen' || m.kind === 'bad') {
      // 화면을 다 못 읽음: 무엇이 보였는지만 남김(글자 내용은 안 남김) → 팝업에 표시
      await st.set({ diag: Object.assign({ at: Date.now(), kind: m.kind }, m.diag || {}) });
      badge('?', '#c9a84c');
    } else if (m.kind === 'login') {
      const { loginSentAt } = await st.get('loginSentAt');
      badge('!', '#d64545');
      await st.set({ needLogin: true });
      if (!loginSentAt || Date.now() - loginSentAt > 60 * 60e3) { await post({ needLogin: true, reason: 'login' }); await st.set({ loginSentAt: Date.now() }); }
    }
  })();
  return m && m.cmd === 'now';
});
