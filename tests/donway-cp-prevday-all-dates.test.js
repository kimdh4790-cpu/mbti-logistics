// 쿠팡이츠 날짜별 현황(pdHist): 정산 엑셀을 여러 날 한꺼번에 올려도 올린 날짜 전부 엑셀 값으로 저장 (2026-12-22)
//  예전엔 가장 늦은 날만 저장 → 앞 날짜가 폰 실시간 기록(실적, 소수)으로 남아 주별 총 건수가 엑셀 등록 표와 달랐음 (285건 ↔ 268.2건)
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');

const src = fs.readFileSync(path.join(__dirname, '..', 'donway-pages', 'index.html'), 'utf8');
const save = src.slice(src.indexOf('function _cpPrevDaySave('), src.indexOf('function _cpPrevDayLoadDrvs('));
const wr = src.slice(src.indexOf('function _cpPrevDayWrite('), src.indexOf('function _clPvDL('));
const make = (stored) => {
  const out = {};
  const ref = { id: 'D1_cplive', set: (up) => { out.up = up; return Promise.resolve(); } };
  const _db = { collection: () => ({ doc: () => ref, where() { return this; }, get: () => Promise.resolve({ forEach: (f) => f({ id: ref.id, data: () => stored || {} }) }) }) };
  const build = (drs, D) => ({ date: D, hubs: [], riders: drs.map((x) => ({ n: x.name, done: x.dailyRecords[D].orders })) });
  const api = new Function('_db', '_cpPrevDayLoadDrvs', '_cpPrevDayBuild', '_cpPrevDayFromPaste', 'window', '_clAdminRender',
    save + wr + '\nreturn {_cpPrevDaySave};')(_db, () => Promise.resolve(), build, null, {}, () => {});
  return { api, out };
};
const drivers = [{ name: '홍길동1234', dailyRecords: { '2026-12-19': { orders: 81 }, '2026-12-20': { orders: 33 }, '2026-12-21': { orders: 65 } } }];

test('세 날을 한꺼번에 올리면 세 날 모두 엑셀 값으로 저장', async () => {
  const live = { date: '2026-12-19', src: 'paste', live: 1, riders: [{ n: '홍길동', done: 70.4 }] };
  const { api, out } = make({ pdHist: JSON.stringify({ '2026-12-19': live }) });
  await api._cpPrevDaySave('D1', { '2026-12': drivers }, { '2026-12-19': 1, '2026-12-20': 1, '2026-12-21': 1 }, {}, null, {});
  const h = JSON.parse(out.up.pdHist);
  assert.deepStrictEqual(Object.keys(h).sort(), ['2026-12-19', '2026-12-20', '2026-12-21']);
  assert.deepStrictEqual(['2026-12-19', '2026-12-20', '2026-12-21'].map((d) => h[d].riders[0].done), [81, 33, 65]);
  assert.strictEqual(h['2026-12-19'].src, undefined);
  assert.strictEqual(JSON.parse(out.up.prevDay).date, '2026-12-21');
});
test('더 늦은 날이 이미 최근 날로 저장돼 있으면 prevDay는 그대로', async () => {
  const cur = { date: '2026-12-22', hubs: [], riders: [{ n: 'x', done: 1 }] };
  const { api, out } = make({ prevDay: JSON.stringify(cur), pdHist: '{}' });
  await api._cpPrevDaySave('D1', { '2026-12': drivers }, { '2026-12-19': 1, '2026-12-20': 1 }, {}, null, {});
  assert.strictEqual(out.up.prevDay, undefined);
  assert.deepStrictEqual(Object.keys(JSON.parse(out.up.pdHist)).sort(), ['2026-12-19', '2026-12-20', '2026-12-22']);
});
test('엑셀 없는 날짜만 있으면 아무것도 안 씀', async () => {
  const { api, out } = make({});
  await api._cpPrevDaySave('D1', { '2026-12': drivers }, { '2026-12-10': 1 }, {}, null, {});
  assert.strictEqual(out.up, undefined);
});
