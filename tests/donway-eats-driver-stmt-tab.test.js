// DONWAY — 기사 앱 이츠 정산내역: 고른 탭(익일/주)이 자동 새로고침 뒤에도 유지 (사용자 2026-12-17 "주정산 보고 있는데 익일정산으로 넘어가네")
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const src = fs.readFileSync(path.join(__dirname, '..', 'donway-pages', 'index.html'), 'utf8');
const body = src.slice(src.indexOf('window._cpeSel=function(el,k,v){'), src.indexOf('function _dwCpeMarkRead(c,st){'));
const daily = src.slice(src.indexOf('function _dwCpeDailyHtml(c){'), src.indexOf('// 기사 한 명에게 익일·주말 정산서 알림'));
const mk = () => {
  const window = {};
  const card = new Function('window', 'esc', '_cpWkLbl', '_cpDayLbl', '_DP_CHK', '_hubTxt', '_accCol', '_DW_CHEER_OFF', '_cpPcTxt', '_cpEvSt',
    daily + body + '\nreturn {card:_dwCpeDriverCard,sel:window._cpeSel};')(window, String, () => '12.09(수)~12.15(화)', (d) => d, '', () => '', () => '#000', true, () => '', () => '미달');
  return { window, card: card.card, sel: card.sel };
};
const c = { ym: '2026-12', wk: '2026-12-09', wkEnd: '2026-12-15', name: 'A', n: 54, rej: 3, can: 4, acc: 94, weeks: [{ week: '2026-12-09', weekEnd: '2026-12-15', count: 54, gross: 249283 }], evs: [], rates: {}, gross: 249283, net: 236869,
  daily: [{ date: '2026-12-08', n: 8, g: 37578, pay: 35706 }] };
const c2 = Object.assign({}, c, { daily: [{ date: '2026-12-10', n: 8, g: 37578, pay: 35706 }] });
const shown = (h, k) => !new RegExp('data-cpk="' + k + '" style="display:none"').test(h);

test('처음에는 익일 정산 탭', () => {
  const m = mk(), h = m.card(c2);
  assert.ok(shown(h, 'day'));assert.ok(!shown(h, 'wk'));
});
test('주 정산을 고른 뒤 다시 그려도 주 정산 탭 그대로', () => {
  const m = mk();
  const box = { querySelectorAll: () => [] };
  m.sel({ closest: () => box }, 'kind', 'wk');
  assert.strictEqual(m.window._cpeKind, 'wk');
  const h = m.card(c2);
  assert.ok(shown(h, 'wk'));assert.ok(!shown(h, 'day'));
  m.sel({ closest: () => box }, 'kind', 'day');
  assert.ok(shown(m.card(c2), 'day'));
});

test('주 정산서를 받은 뒤에는 그 주 시작일 전 날짜가 익일 탭에 안 보임', () => {
  const m = mk();
  const h = m.card(Object.assign({}, c, { daily: [{ date: '2026-12-08', n: 8, g: 1, pay: 1 }, { date: '2026-12-10', n: 5, g: 1, pay: 1 }, { date: '2026-12-16', n: 5, g: 1, pay: 1 }] }));
  assert.ok(!/data-d="2026-12-08"/.test(h));
  assert.ok(/data-d="2026-12-10"/.test(h));assert.ok(/data-d="2026-12-16"/.test(h));
  // 지난 날짜만 있으면 익일 탭 자체가 없음
  assert.ok(!/data-cpkb=/.test(m.card(c)));
  // 주 정산서를 아직 안 받은 기사(익일만)는 그대로
  assert.ok(/data-d="2026-12-08"/.test(m.card({ dailyOnly: true, daily: c.daily, rates: {} })));
});
