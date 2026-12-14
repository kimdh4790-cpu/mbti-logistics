// DONWAY 쿠팡이츠 — 프로모션은 총 건수(정산 엑셀 주문 수)로 판정
//  2026-12-11 실적 건수 판정(PR #382)을 사용자 2026-12-14 "실적건수가 아닌 총건수로 다시 수정하자"로 되돌림.
//  저장된 perfFrom이 있어도 무시: 151건째 추가지급·이벤트·수락률 모두 주문 수 기준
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

test('실적 시작일이 저장돼 있어도 총 건수(주문 수)로 151건째 추가지급', () => {
  const api = make(rej), cfg = Object.assign({}, api._DW_EATS_DEFAULT, {weekStart: 3, perfFrom: '2026-12-10'});
  const r = api._dwEatsCalcDriver(ord, 0, 180, cfg, 600000, {rider: '홍길동8206'});
  const w = r.weeks[0];
  assert.strictEqual(w.pcOn, false); assert.strictEqual(w.pc, 180);
  assert.strictEqual(w.over, 30); assert.strictEqual(r.over, 30 * 1700);
  assert.strictEqual(api._cpPcTxt(w), '');
  assert.strictEqual(api._cpPerfOn(cfg, '2026-12-10'), false);
});
test('이벤트(요일별 30건)도 총 건수로', () => {
  const api = make({'2026-12-12': {'홍길동': [0, 0, 29.5]}, '2026-12-13': {'홍길동': [0, 0, 31]}});
  const cfg = Object.assign({}, api._DW_EATS_DEFAULT, {weekStart: 3, perfFrom: '2026-12-10', events: [{id: 'd', type: 'dow', name: '토·일 각 30건', dows: [6, 0], min: 30, amt: 20000}]});
  const dd = [{date: '2026-12-12', orders: 33}, {date: '2026-12-13', orders: 35}];
  const r = api._dwEatsCalcDriver(dd, 0, 68, cfg, 200000, {rider: '홍길동'});
  assert.strictEqual(r.ev, 20000); // 주문 수(33·35)로 달성 (실적 29.5건이어도)
});
