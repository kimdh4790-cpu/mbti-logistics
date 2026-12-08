// DONWAY 배민 배달정산 — 이벤트(건수 초과 건당 추가 · 출근일+건수 보너스 · 직접 입력) 측정 (사용자 2026-11-26)
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');

const src = fs.readFileSync(path.join(__dirname, '..', 'donway-pages', 'index.html'), 'utf8');
const cut = (a, b) => { const i = src.indexOf(a), j = src.indexOf(b, i); if (i < 0 || j < 0) throw new Error('not found ' + a); return src.slice(i, j); };
const ev = cut('var _DW_EV_TYPES=', 'function _dwEatsWS(') + cut('function _dwEatsAcc(', '// 기사 카드 \'상세내역\'');
const bs = cut('var _BS_DEF=', 'function _bsMatch(');
const win = { _bsCfg: { events: [
  { id: 'a', type: 'per', name: '151건부터', from: 151, amt: 1700 },
  { id: 'b', type: 'week', name: '주6일 170건', days: 6, min: 170, amt: 50000 },
  { id: 'c', type: 'manual', name: '친구 초대', amt: 50000 },
  { type: 'bogus' } ], evAcc: 90 } };
const api = new Function('window', ev + bs + '\nreturn {_bsC,_bsCalc,_bsDed,_dwEatsEvents};')(win);

const days = {}; for (let i = 0; i < 6; i++) days['2026-11-' + (18 + i)] = { done: 30, cancel: 0, fee: 30 * 3500, fb: {} };
const rd = { name: '테스트', days };
const wk = (r, accPct) => ({ week: '2026-11-18', weekEnd: '2026-11-24', count: r.n, rej: 0, workDays: r.days.filter(d => d.done > 0).length, acc: accPct, accLenient: true });

test('설정: 이벤트 3종만 남기고 수락률 기준 읽기', () => {
  const c = api._bsC();
  assert.strictEqual(c.events.length, 3);
  assert.strictEqual(c.evAcc, 90);
});
test('180건·6일·수락률 95%: 151~180 30건×1,700 + 5만원 + 친구 2회', () => {
  const c = api._bsC(), r = api._bsCalc(rd, { done: 190, rej: 10 }, c);
  const E = api._dwEatsEvents([wk(r, 95)], c, { c: 2 });
  assert.strictEqual(E.total, 30 * 1700 + 50000 + 2 * 50000);
  r.ev = E.total; api._bsDed(r, c);
  const base = r.gross + E.total;
  assert.strictEqual(r.inc, Math.round(base * 0.033));
  assert.strictEqual(r.net, base - r.inc - r.emp - r.ind - r.bk);
});
test('수락률 85%면 이벤트 미적용, SLA 미입력이면 일단 적용', () => {
  const c = api._bsC(), r = api._bsCalc(rd, null, c);
  assert.strictEqual(api._dwEatsEvents([wk(r, 85)], c, { c: 1 }).total, 0);
  assert.strictEqual(api._dwEatsEvents([wk(r, null)], c, { c: 1 }).total, 30 * 1700 + 50000 + 50000);
});
test('미달이면 남은 출근일·건수 안내', () => {
  const c = api._bsC();
  const d5 = {}; for (let i = 0; i < 5; i++) d5['2026-11-' + (18 + i)] = { done: 30, cancel: 0, fee: 0, fb: {} };
  const r = api._bsCalc({ name: 'x', days: d5 }, null, c);
  const E = api._dwEatsEvents([wk(r, 100)], c, {});
  const w = E.items.find(x => x.type === 'week');
  assert.strictEqual(w.ok, false);
  assert.match(w.hint, /출근 1일 · 20건 더 하면 50,000원/);
  assert.strictEqual(E.items.find(x => x.type === 'per').hint, '1건 더 타면 그 뒤로 건당 1,700원 추가');
});
test('건수 초과 건당 추가가 여러 개면 도달한 가장 높은 기준 하나만 (2026-12-08)', () => {
  const cfg = { events: [ { id: 'p5', type: 'per', name: '201건부터', from: 201, amt: 500 }, { id: 'p10', type: 'per', name: '301건부터', from: 301, amt: 1000 } ], evAcc: 0 };
  const w = n => [{ week: '2026-11-25', weekEnd: '2026-12-01', count: n, rej: 0, workDays: 6, acc: null, accLenient: true }];
  const E = (n, c) => api._dwEatsEvents(w(n), c || cfg, {});
  assert.strictEqual(E(321).total, 21 * 1000);   // 121×500=60,500이 더 커도 301건 기준만
  assert.strictEqual(E(400).total, 100 * 1000);
  assert.strictEqual(E(409).total, 109 * 1000);
  assert.strictEqual(E(300).total, 100 * 500);
  assert.strictEqual(E(250).total, 50 * 500);
  assert.strictEqual(E(200).total, 0);
  const x = E(321).items.find(i => i.unit === 500);
  assert.strictEqual(x.ok, false); assert.strictEqual(x.ex, true);
  assert.strictEqual(x.note, ''); // 빠진 줄은 설명·계산식 없이
  assert.ok(E(250).items.find(i => i.unit === 1000).ex !== true); // 아직 못 미친 건 '미달'
  assert.strictEqual(E(321, { events: cfg.events.slice().reverse(), evAcc: 0 }).total, 21000); // 목록 순서 무관
});
