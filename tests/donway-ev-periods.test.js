// DONWAY 배달정산 — 이벤트 적용 기간 (사용자 2026-12-08 "두 방식 사용되게")
//  12/15까지의 주 = 지금 전단(기본 세트), 12/16이 든 주부터 = 새 전단(evSets). 지난 주는 그 주 기간 규칙으로 계산
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');

const src = fs.readFileSync(path.join(__dirname, '..', 'donway-pages', 'index.html'), 'utf8');
const a = src.indexOf('var _DW_EATS_DEFAULT=');
const b = src.indexOf('// ── 정산 방식 설정 모달 ──');
const api = new Function(src.slice(a, b) + '\nreturn {_DW_EATS_DEFAULT,_dwEatsCalcDriver,_dwEatsEvents,_dwEvPeriodOf,_dwEvAll};')();
const i0 = src.indexOf('var _DW_FLYER_START='), i1 = src.indexOf('window._dwFlyerFill=');
const F = new Function(src.slice(i0, i1) + '\nreturn {START:_DW_FLYER_START,OLD:_DW_FLYER_OLD,NEW:_DW_FLYER_EVENTS};')();

const cp = (L) => L.map(e => Object.assign({}, e));
const cfg = () => Object.assign({}, api._DW_EATS_DEFAULT, { weekStart: 3, marginType: 'pct', marginVal: 9,
  events: cp(F.OLD), evAcc: 0, evAvg: 0, overGate: false,
  evSets: [{ from: F.START, events: cp(F.NEW), evAcc: 90, evAvg: 35, overGate: true }] });
const week = (start, arr, rej) => arr.map((n, i) => { const d = new Date(start + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + i); return { date: d.toISOString().slice(0, 10), orders: n, amount: 0, rejected: i === 0 ? (rej || 0) : 0 }; }).filter(d => d.orders > 0);
const run = (days, c, opts) => api._dwEatsCalcDriver(days, 0, days.reduce((s, d) => s + d.orders, 0), c, 1000000, Object.assign({ manual: {}, rider: '테스트' }, opts || {}));
const got = (r, id, wk) => r.evItems.filter(x => x.id === id && x.ok && (!wk || x.week === wk)).reduce((s, x) => s + x.amt, 0);

test('12/9 주(지금 전단): 주 6일 200건 10만 + 금·토·일 3만, 수락률·일평균 조건 없음', () => {
  // 12/9(수)~12/15(화): 6일 × 34건 = 204건, 일평균 34, 거절 많아도 조건 없음
  const r = run(week('2026-12-09', [34, 34, 34, 34, 34, 34, 0], 40), cfg());
  assert.strictEqual(got(r, 'ev6d200'), 100000);
  assert.strictEqual(got(r, 'fl-dow3'), 30000);
  assert.strictEqual(got(r, 'fl-att'), 0);
  assert.strictEqual(r.over, (204 - 150) * 1700);
});
test('12/16 주(새 전단): 출근 단계 + 요일, 일평균 35 미만이면 이벤트·추가지급 모두 없음', () => {
  const r = run(week('2026-12-16', [40, 40, 40, 40, 40, 40, 0]), cfg());
  assert.strictEqual(got(r, 'fl-att'), 100000);
  assert.strictEqual(got(r, 'fl-dow3'), 30000);
  assert.strictEqual(got(r, 'ev6d200'), 0);
  const r2 = run(week('2026-12-16', [34, 34, 34, 34, 34, 34, 0]), cfg());
  assert.strictEqual(r2.ev, 0);
  assert.strictEqual(r2.over, 0);
});
test('두 주가 한 달 정산에 같이 있어도 주마다 자기 기간 규칙', () => {
  const days = week('2026-12-09', [34, 34, 34, 34, 34, 34, 0]).concat(week('2026-12-16', [34, 34, 34, 34, 34, 34, 0]));
  const r = run(days, cfg());
  assert.strictEqual(got(r, 'ev6d200', '2026-12-09'), 100000);
  assert.strictEqual(got(r, 'fl-dow3', '2026-12-09'), 30000);
  assert.strictEqual(got(r, 'fl-att', '2026-12-16') + got(r, 'fl-dow3', '2026-12-16'), 0); // 새 전단 주는 일평균 34 < 35
  assert.strictEqual(r.over, (204 - 150) * 1700); // 앞 주만 추가지급
});
test('친구 초대 등록은 두 기간이 함께 씀 (기본 세트에만 있어도 새 기간 주에 적용)', () => {
  const c = cfg();
  c.events.find(e => e.id === 'evinv200').pairs = [{ by: '테스트', to: '친구', d: '2026-12-10' }];
  const days = week('2026-12-16', [40, 40, 40, 40, 40, 40, 0]);
  const wkCnt = { '테스트': { '2026-12-16': 240 }, '친구': { '2026-12-16': 210 } };
  const r = run(days, c, { wkCnt });
  assert.strictEqual(got(r, 'evinv200', '2026-12-16'), 100000);
  assert.strictEqual(api._dwEvAll(c).find(e => e.id === 'evinv200').pairs.length, 1);
});
test('기간 고르기: 12/15 주는 기본, 12/16 주부터 새 세트', () => {
  const c = cfg();
  assert.strictEqual(api._dwEvPeriodOf(c, '2026-12-09').evAcc, 0);
  assert.strictEqual(api._dwEvPeriodOf(c, '2026-12-16').evAcc, 90);
  assert.strictEqual(api._dwEvPeriodOf(c, '2026-12-23').evAvg, 35);
});
test('저장된 설정을 읽을 때 기간 세트가 남아 있음', () => {
  const s2 = src.slice(src.indexOf('var _DW_EATS_DEFAULT='), src.indexOf('// ── 정산 방식 설정 모달 ──'));
  const f = new Function('var _COMPANY_CFG={dwEatsCfg:{dedV:2,events:[],evSets:[{from:"2026-12-16",events:[],evAcc:90}]}};' + s2 + '\nreturn _dwEatsCfg();')();
  assert.strictEqual(f.evSets.length, 1);
  assert.strictEqual(f.evSets[0].from, '2026-12-16');
});
