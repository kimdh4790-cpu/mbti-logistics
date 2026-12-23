// 배민: 보장 수락률(기본 80%) 미달 기사는 배달처리비만 — 건수 초과 수당 등 이벤트도 안 줌 (2026-12-09 배민 대리점 대표 통화)
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');

const src = fs.readFileSync(path.join(__dirname, '..', 'donway-pages', 'index.html'), 'utf8');
const cut = (a, b) => { const i = src.indexOf(a), j = src.indexOf(b, i); if (i < 0 || j < 0) throw new Error('not found ' + a); return src.slice(i, j); };
const ev = cut('var _DW_EV_TYPES=', 'function _dwEatsWS(') + cut('function _dwEatsAcc(', '// 기사 카드 \'상세내역\'');
const bs = cut('var _BS_DEF=', 'function _bsMatch(');
const per = { id: 'p', type: 'per', name: '201건부터', from: 201, amt: 500 };
const win = { _bsCfg: { events: [per], evAcc: 0, hubs: { 상당A: { mode: 'over', ovMin: 200, ovAmt: 700, events: [per], evAcc: 0, acc: 80 } } } };
const api = new Function('window', ev + bs + '\nreturn {_bsC,_bsCalc,_bsEvGate,_dwEatsEvents};')(win);

const days = {}; for (let i = 0; i < 6; i++) days['2026-12-0' + (2 + i)] = { done: 40, cancel: 0, fee: 40 * 3300, fb: { 3300: 40 } };
const rd = { name: '테스트', days };
const run = (c, r) => { const g = api._bsEvGate(c); return api._dwEatsEvents([{ week: '2026-12-02', weekEnd: '2026-12-08', count: r.n, rej: 0, workDays: 6, acc: r.acc == null ? null : Math.round(r.acc * 1000) / 10, accLenient: true }], { events: c.events, evAcc: g.evAcc, evAvg: c.evAvg, evSets: g.evSets, weekStart: 3 }, {}); };

for (const hub of ['', '상당A']) {
  test('거점 ' + (hub || '공통') + ': 수락률 75% → 처리비만, 초과 수당 0원', () => {
    const c = api._bsC(hub), r = api._bsCalc(rd, { done: 75, rej: 25 }, c);
    assert.strictEqual(r.off, true);
    assert.strictEqual(r.gross, r.fee);
    assert.strictEqual(run(c, r).total, 0);
  });
  test('거점 ' + (hub || '공통') + ': 수락률 85% → 초과 수당 지급', () => {
    const c = api._bsC(hub), r = api._bsCalc(rd, { done: 85, rej: 15 }, c);
    assert.strictEqual(r.off, false);
    assert.strictEqual(run(c, r).total, 40 * 500);
  });
}
test('이벤트 기준이 더 높으면 그 기준 유지 (90%)', () => {
  assert.strictEqual(api._bsEvGate({ acc: 80, evAcc: 90, evSets: [{ from: '2026-12-16', evAcc: 0 }] }).evAcc, 90);
  assert.strictEqual(api._bsEvGate({ acc: 80, evAcc: 90, evSets: [{ from: '2026-12-16', evAcc: 0 }] }).evSets[0].evAcc, 80);
});
test('거점 수락률 칸이 비어 저장돼도 기본 80%', () => {
  win._bsCfg.hubs.서원A = { acc: NaN };
  assert.strictEqual(api._bsC('서원A').acc, 80);
});
test('거점 전용 설정에 이벤트가 없으면 공통 이벤트를 씀, 있으면 거점 것 (2026-12-17)', () => {
  const p2 = { id: 'q', type: 'per', name: '301건부터', from: 301, amt: 1000 };
  win._bsCfg.hubs.서원A = { tiers: [{ min: 1, rate: 3200 }], events: [], evAcc: 0 };
  assert.deepStrictEqual(api._bsC('서원A').events.map(e => e.id), ['p']);
  win._bsCfg.hubs.서원A = { events: [p2], evAcc: 0 };
  assert.deepStrictEqual(api._bsC('서원A').events.map(e => e.id), ['q']);
});
