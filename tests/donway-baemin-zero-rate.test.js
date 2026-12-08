// DONWAY 배민 정산 — 보장 단가 0원 구간이면 세전 0원이 아니라 배달처리비 그대로 (사용자 2026-12-08 '실지급액 0원' 캡처)
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');

const src = fs.readFileSync(path.join(__dirname, '..', 'donway-pages', 'index.html'), 'utf8');
const cut = (a, b) => { const i = src.indexOf(a), j = src.indexOf(b, i); if (i < 0 || j < 0) throw new Error('not found ' + a); return src.slice(i, j); };
const code = cut('var _BS_DEF=', 'function _bsMatch(');
const cfg = { tiers: [{ min: 1, rate: 0 }, { min: 200, rate: 4000 }, { min: 300, rate: 4500 }, { min: 400, rate: 5000 }] };
const api = new Function('window', code + '\nreturn {_bsC,_bsCalc};')({ _bsCfg: cfg });
const rd = { name: '테스트', days: { '2026-11-25': { done: 125, fee: 423650, fb: { 3000: 50, 3500: 75 } } } };

test('125건 · 1구간 단가 0원 → 세전 = 배달처리비 423,650원, 실지급 > 0', () => {
  const r = api._bsCalc(rd, null, api._bsC());
  assert.strictEqual(r.noG, true);
  assert.strictEqual(r.on, false);
  assert.strictEqual(r.gross, 423650);
  assert.strictEqual(r.net, 423650 - Math.round(423650 * 0.033) - Math.round(423650 * 0.008) - Math.round(423650 * 0.0088));
  assert.ok(/75건만 더 타면 보장 단가 4,000원/.test(r.cheer.text));
});
test('200건 도달하면 4,000원 보장 그대로', () => {
  const r = api._bsCalc({ name: 'b', days: { d: { done: 200, fee: 600000, fb: {} } } }, null, api._bsC());
  assert.strictEqual(r.noG, false);
  assert.strictEqual(r.gross, 800000);
});
test('기본 구간(3,200원)은 바뀌지 않음', () => {
  const api2 = new Function('window', code + '\nreturn {_bsC,_bsCalc};')({});
  const r = api2._bsCalc(rd, null, api2._bsC());
  assert.strictEqual(r.gross, 125 * 3200);
});
