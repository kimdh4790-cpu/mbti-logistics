// DONWAY 쿠팡이츠 — 프로모션을 쿠팡 실적 건수로 판정 (사용자 2026-12-11 "이츠는 실적건수로 프모적용, 결국 쿠팡에서 인정하는 건수로")
//  실적 건수 = 라이더 현황 붙여넣기 완료(cpRej[날짜][이름][2]). 기본 지급은 그대로, 151건째 추가지급·이벤트만 실적 기준(주 합계 소수점 버림)
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');

const src = fs.readFileSync(path.join(__dirname, '..', 'donway-pages', 'index.html'), 'utf8');
const a = src.indexOf('var _DW_EATS_DEFAULT=');
const b = src.indexOf('// ── 정산 방식 설정 모달 ──');
const rj = src.slice(src.indexOf('function _cpRjGet('), src.indexOf('function _cpRsNum('));
const make = (rejAll) => new Function('window', rj + src.slice(a, b) + '\nreturn {_DW_EATS_DEFAULT,_dwEatsCalcDriver,_cpPerfOn,_cpPcTxt};')({_cpRejAll: rejAll});
// 수~화 주 (모이담과 같은 주 시작일 3)
const days = ['2026-12-10','2026-12-11','2026-12-12','2026-12-13'];
const rej = {}; days.forEach((d) => { rej[d] = {'홍길동': [1, 0, 38.6, 0, 0, 0]}; });
const ord = days.map((d) => ({date: d, orders: 45, rejected: 1}));   // 엑셀 주문 180건, 실적 154.4건

test('실적 기준 꺼져 있으면 예전처럼 주문 수로 추가지급', () => {
  const api = make(rej), cfg = Object.assign({}, api._DW_EATS_DEFAULT, {weekStart: 3, perfFrom: ''});
  const r = api._dwEatsCalcDriver(ord, 0, 180, cfg, 600000, {rider: '홍길동8206'});
  assert.strictEqual(r.weeks[0].over, 30); assert.strictEqual(r.over, 30 * 1700);
  assert.strictEqual(r.weeks[0].pcOn, false);
});
test('실적 기준 주: 154.4건 → 154건, 151건째부터 4건 × 1,700원. 기본 지급은 그대로', () => {
  const api = make(rej), cfg = Object.assign({}, api._DW_EATS_DEFAULT, {weekStart: 3, perfFrom: '2026-12-10'});
  const off = api._dwEatsCalcDriver(ord, 0, 180, Object.assign({}, cfg, {perfFrom: ''}), 600000, {rider: '홍길동8206'});
  const r = api._dwEatsCalcDriver(ord, 0, 180, cfg, 600000, {rider: '홍길동8206'}); // 엑셀 이름 = 이름+끝4
  const w = r.weeks[0];
  assert.strictEqual(w.count, 180); assert.strictEqual(w.pcRaw, 154.4); assert.strictEqual(w.pc, 154);
  assert.strictEqual(w.over, 4); assert.strictEqual(r.over, 4 * 1700);
  assert.strictEqual(r.base, off.base);
  assert.match(api._cpPcTxt(w), /쿠팡 실적 154.4건/);
});
test('시작일이 든 주부터: 시작일 12/13이면 12/10 주부터 실적', () => {
  const api = make(rej), cfg = Object.assign({}, api._DW_EATS_DEFAULT, {weekStart: 3, perfFrom: '2026-12-13'});
  assert.strictEqual(api._cpPerfOn(cfg, '2026-12-10'), true);
  assert.strictEqual(api._cpPerfOn(cfg, '2026-12-03'), false);
});
test('붙여넣기 없는 날은 그날 주문 수로 대신 셈', () => {
  const r2 = Object.assign({}, rej); delete r2['2026-12-13'];
  const api = make(r2), cfg = Object.assign({}, api._DW_EATS_DEFAULT, {weekStart: 3, perfFrom: '2026-12-10'});
  const w = api._dwEatsCalcDriver(ord, 0, 180, cfg, 600000, {rider: '홍길동8206'}).weeks[0];
  assert.strictEqual(w.pcRaw, 38.6 * 3 + 45); assert.strictEqual(w.pcMiss, 1);
});
test('이벤트(요일별 30건)도 실적 건수로', () => {
  const api = make({'2026-12-12': {'홍길동': [0, 0, 29.5]}, '2026-12-13': {'홍길동': [0, 0, 31]}});
  const cfg = Object.assign({}, api._DW_EATS_DEFAULT, {weekStart: 3, perfFrom: '2026-12-10', events: [{id: 'd', type: 'dow', name: '토·일 각 30건', dows: [6, 0], min: 30, amt: 20000}]});
  const dd = [{date: '2026-12-12', orders: 33}, {date: '2026-12-13', orders: 35}];
  const r = api._dwEatsCalcDriver(dd, 0, 68, cfg, 200000, {rider: '홍길동'});
  assert.strictEqual(r.ev, 0); // 토 29.5건 → 미달
  const r0 = api._dwEatsCalcDriver(dd, 0, 68, Object.assign({}, cfg, {perfFrom: ''}), 200000, {rider: '홍길동'});
  assert.strictEqual(r0.ev, 20000); // 주문 수(33·35)로는 달성
});
