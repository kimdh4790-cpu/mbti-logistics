// DONWAY 쿠팡이츠 기사 앱 — 거절 자료가 없는 주는 수락률 100%가 아니라 '미입력'
//  2026-12-26 기사 제보 "거절이 있는데도 100으로 뜬다": 엑셀만 올라오고 거절·취소 자료가 안 붙은 날은 거절 0건으로 저장돼
//  주 수락률이 100%로 보였음. 자료가 하루도 없으면 계산하지 않고, 일부만 없으면 그 날짜를 알려 줌
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');

const src = fs.readFileSync(path.join(__dirname, '..', 'donway-pages', 'index.html'), 'utf8');
const cut = (a, b) => src.slice(src.indexOf(a), src.indexOf(b, src.indexOf(a)));
const code = cut('function _clPvAcc(', 'function _clPvCard(') + cut('function _clPvDone(', '\n') + '\n'
  + cut('function _cpDrvRowHas(', 'function _cpDrvHistHtml(');
const api = new Function('_bmAddDays', code + '\nreturn {_cpDrvWeekSum,_cpDrvAcc,_cpDrvNoRaTxt,_cpDrvRowHas};')(
  (d, n) => new Date(Date.parse(d) + n * 864e5).toISOString().slice(0, 10));
const WS = '2026-12-23';
const xl = (date, done) => ({date, src: '', r: {done, rej: 0, can: 0}});                 // 엑셀만 (거절 자료 없음)
const xlRej = (date, done, cpd, rej) => ({date, src: '', r: {done, cpd, rej, can: 0}});   // 엑셀 + 폰 실시간 거절·실적
const live = (date, done, rej) => ({date, src: 'live', live: 1, r: {done, cpd: done, rej, can: 0}});

test('거절 자료가 하루도 없는 주는 100%가 아니라 미입력(null)', () => {
  const S = api._cpDrvWeekSum([xl('2026-12-23', 29), xl('2026-12-24', 21), xl('2026-12-25', 26)], WS).S;
  assert.strictEqual(S.raN, 0);
  assert.strictEqual(api._cpDrvAcc(S), null);
  assert.match(api._cpDrvNoRaTxt(S), /3일.*12\.23, 12\.24, 12\.25.*계산하지 않았어요/);
});
test('자료가 있고 거절 0건이면 100% (2026-12-14 규칙 유지)', () => {
  const S = api._cpDrvWeekSum([xlRej('2026-12-23', 29, 25.4, 0), live('2026-12-26', 9, 0)], WS).S;
  assert.strictEqual(api._cpDrvAcc(S), 100);
  assert.strictEqual(api._cpDrvNoRaTxt(S), '');
});
test('거절이 있으면 실적 기준 수락률', () => {
  const S = api._cpDrvWeekSum([xlRej('2026-12-23', 29, 27, 3)], WS).S;
  assert.strictEqual(api._cpDrvAcc(S), 90);
});
test('일부 날만 자료가 없으면 계산은 하되 빠진 날짜를 알려 줌', () => {
  const S = api._cpDrvWeekSum([xl('2026-12-23', 29), xl('2026-12-24', 21), live('2026-12-26', 9, 0)], WS).S;
  assert.strictEqual(api._cpDrvAcc(S), 100);
  assert.match(api._cpDrvNoRaTxt(S), /2일.*12\.23, 12\.24.*높게 보일 수 있어요/);
});
