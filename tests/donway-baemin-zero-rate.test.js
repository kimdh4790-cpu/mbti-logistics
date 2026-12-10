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
const OK = { done: 100, rej: 0 }; // 수락률 100% (미입력이면 보장 미적용, 2026-12-10)
const rd = { name: '테스트', days: { '2026-11-25': { done: 125, fee: 423650, fb: { 3000: 50, 3500: 75 } } } };

test('125건 · 1구간 단가 0원 → 세전 = 배달처리비 423,650원, 실지급 > 0', () => {
  const r = api._bsCalc(rd, OK, api._bsC());
  assert.strictEqual(r.noG, true);
  assert.strictEqual(r.on, false);
  assert.strictEqual(r.gross, 423650);
  assert.strictEqual(r.net, 423650 - Math.round(423650 * 0.033) - Math.round(423650 * 0.008) - Math.round(423650 * 0.0088));
  assert.ok(/75건만 더 타면 보장 단가 4,000원/.test(r.cheer.text));
});
test('200건 도달하면 4,000원 보장 그대로', () => {
  const r = api._bsCalc({ name: 'b', days: { d: { done: 200, fee: 600000, fb: {} } } }, OK, api._bsC());
  assert.strictEqual(r.noG, false);
  assert.strictEqual(r.gross, 800000);
});
test('기본 구간(3,200원)은 바뀌지 않음', () => {
  const api2 = new Function('window', code + '\nreturn {_bsC,_bsCalc};')({});
  const r = api2._bsCalc(rd, OK, api2._bsC());
  assert.strictEqual(r.gross, 125 * 3200);
});
test('수락률 미입력·확인 필요면 보장 없이 배달처리비만 (2026-12-10 상당A)', () => {
  const api2 = new Function('window', code + '\nreturn {_bsC,_bsCalc};')({});
  const rd2 = { name: 'c', days: { d: { done: 190, fee: 709740, fb: { 3500: 124, 3000: 66 } } } };
  for (const s of [null, { done: 150, rej: 10, flag: true }]) {
    const r = api2._bsCalc(rd2, s, api2._bsC());
    assert.strictEqual(r.na, true); assert.strictEqual(r.on, false); assert.strictEqual(r.gross, 709740); assert.strictEqual(r.over, 0);
  }
  const ok = api2._bsCalc(rd2, { done: 190, rej: 10 }, api2._bsC());
  assert.strictEqual(ok.na, false); assert.strictEqual(ok.gross, 190 * 3200);
  const man = api2._bsCalc(rd2, { done: 0, rej: 0, pct: 85 }, api2._bsC());
  assert.strictEqual(man.on, true);
});
