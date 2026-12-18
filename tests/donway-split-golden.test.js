// 배민·쿠팡이츠 분리 작업용 '숫자 고정' 점검 (2026-12-11, 스레드 "배달대행 코드 점검하고 배민·이츠 분리")
//  - 코드를 나누거나 옮길 때 정산 숫자가 1원도 안 바뀌는지 확인하는 용도. 규칙이 바뀌어 숫자가 달라져야 할 때만 기대값을 고칠 것.
//  - 배민 계산이 이츠 설정(주 시작 요일·이벤트)에 끌려가지 않는지, 이츠 계산이 배민 설정에 끌려가지 않는지도 봄.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');

const src = fs.readFileSync(path.join(__dirname, '..', 'donway-pages', 'index.html'), 'utf8');
const cut = (a, b) => { const i = src.indexOf(a), j = src.indexOf(b, i); if (i < 0 || j < 0) throw new Error('not found ' + a); return src.slice(i, j); };

// 이츠 계산 묶음(이벤트 엔진 포함) + 이츠 익일 정산 + 배민 계산 묶음을 한 곳에 올림. 회사 설정(_COMPANY_CFG)은 바꿔 가며 넣음
const eats = cut('var _DW_EATS_DEFAULT=', '// ── 정산 방식 설정 모달 ──');
const day = cut('function _cpCi(', 'function _cpDayLbl(');
const bs = cut('var _BS_DEF=', 'function _bsMatch(');
const load = (company, bsCfg) => {
  const win = { _bsCfg: bsCfg, _dpAll: [] };
  return new Function('window', '_COMPANY_CFG', '_dpMatch', '_dpPrevDay',
    eats + day + bs + '\nreturn {_dwEatsCfg,_dwEatsCalcDriver,_cpDayCalc,_cpRpAdj,_bsC,_bsCalc,_bsEvGate,_dwEatsEvents};')(win, company, () => false, (d) => d);
};

// ── 배민 ──────────────────────────────────────────────────────────────
const bmEvents = [
  { id: 'p1', type: 'per', name: '201건부터', from: 201, amt: 500 },
  { id: 'p2', type: 'per', name: '251건부터', from: 251, amt: 800 },
  { id: 'a1', type: 'att', name: '출근 단계', min: 0, steps: [{ d: 4, a: 10000 }, { d: 5, a: 30000 }, { d: 6, a: 50000 }] },
  { id: 'd1', type: 'dow', name: '토·일 30건', dows: [6, 0], min: 30, amt: 20000 },
  { id: 'w1', type: 'week', name: '주6일+200건', days: 6, min: 200, amt: 100000 },
];
const bmCfg = () => ({ events: bmEvents, evAcc: 0, acc: 80, wh: 3.3, emp: 0.8, ind: 0.88, bkT: 'won', bkV: 200,
  hubs: { 상당A: { mode: 'over', ovMin: 200, ovAmt: 700, acc: 80, events: [bmEvents[0]] } } });
// 수(12/2)~화(12/8) 한 주: 하루 45건 × 6일 = 270건, 처리비는 3,300원·3,800원 섞음
const bmDays = {};
['2026-12-02', '2026-12-03', '2026-12-04', '2026-12-05', '2026-12-06', '2026-12-07'].forEach((d) => {
  bmDays[d] = { done: 45, cancel: 1, fee: 30 * 3300 + 15 * 3800, fb: { 3300: 30, 3800: 15 } };
});
const rd = { name: '테스트기사', days: bmDays };
// _bsWeekCalc 안의 이벤트 호출과 같은 모양 (거기서 weekStart:3을 넘김)
const bmRun = (api, hub, sla) => {
  const c = api._bsC(hub), r = api._bsCalc(rd, sla, c);
  let wd = 0; const dN = {};
  r.days.forEach((d) => { if (d.done > 0) wd++; dN[d.date] = (dN[d.date] || 0) + d.done; });
  const ga = api._bsEvGate(c);
  const E = api._dwEatsEvents([{ week: '2026-12-02', weekEnd: '2026-12-08', count: r.n, rej: 0, workDays: wd, dayN: dN, acc: r.na ? 0 : r.acc == null ? null : Math.round(r.acc * 1000) / 10, accLenient: !r.na }],
    { events: c.events, evAcc: ga.evAcc, evAvg: c.evAvg, evSets: ga.evSets, weekStart: 3 }, {}, ['k1', r.name], {});
  r.ev = E.total; r.margin -= r.ev;
  r.grossAll = r.gross + r.ev; api._bsDed(r, c);
  return { n: r.n, fee: r.fee, rate: r.rate, gross: r.gross, ev: r.ev, evOk: E.items.filter((x) => x.ok).map((x) => x.id + ':' + x.amt).sort().join(','), inc: r.inc, emp: r.emp, ind: r.ind, bk: r.bk, net: r.net, margin: r.margin, off: r.off };
};
// _bsDed는 묶음 안에 있지만 return에 안 넣었으므로 따로 꺼냄
const withDed = (api) => Object.assign(api, { _bsDed: new Function('window', '_COMPANY_CFG', bs + '\nreturn _bsDed;')({}, null) });

test('배민 공통 설정: 270건·수락률 90% → 숫자 고정', () => {
  const api = withDed(load(null, bmCfg()));
  assert.deepStrictEqual(bmRun(api, '', { done: 90, rej: 10 }), {
    // 270건 × 4,000원(200건 구간) / 이벤트: 건수 초과 구간별 둘 다(2026-12-17, 201~250건 50건×500 + 251건부터 20건×800), 출근 6일 5만, 토·일 각 45건 2만, 주6일+200건 10만
    // 공제는 세전+이벤트 1,291,000원 기준 3.3%·0.8%·0.88%, 기장비 270건×200원
    n: 270, fee: 936000, rate: 4000, gross: 1080000, ev: 211000, evOk: 'a1:50000,d1:20000,p1:25000,p2:16000,w1:100000',
    inc: 42603, emp: 10328, ind: 11361, bk: 54000, net: 1172708, margin: -355000, off: false,
  });
});
test('배민 거점(상당A, 초과 방식): 270건·수락률 90% → 숫자 고정', () => {
  const api = withDed(load(null, bmCfg()));
  assert.deepStrictEqual(bmRun(api, '상당A', { done: 90, rej: 10 }), {
    // 처리비 936,000 + 201건째부터 70건×700 = 985,000 / 거점 이벤트 201건부터 70건×500 = 35,000
    n: 270, fee: 936000, rate: 0, gross: 985000, ev: 35000, evOk: 'p1:35000',
    inc: 33660, emp: 8160, ind: 8976, bk: 54000, net: 915204, margin: -84000, off: false,
  });
});
test('배민 수락률 75%(미달) → 처리비만, 이벤트 0원', () => {
  const api = withDed(load(null, bmCfg()));
  const r = bmRun(api, '', { done: 75, rej: 25 });
  assert.strictEqual(r.off, true);
  assert.strictEqual(r.gross, r.fee);
  assert.strictEqual(r.ev, 0);
});
test('배민 숫자는 이츠 설정(주 시작 요일·이벤트·공제)을 바꿔도 그대로', () => {
  const base = bmRun(withDed(load(null, bmCfg())), '', { done: 90, rej: 10 });
  const eatsOdd = { dwEatsCfg: { weekStart: 0, dedV: 2, events: [{ id: 'x', type: 'per', from: 1, amt: 99999 }], evAcc: 99, empRate: 0.5, overMin: 1, overAmt: 9999 } };
  assert.deepStrictEqual(bmRun(withDed(load(eatsOdd, bmCfg())), '', { done: 90, rej: 10 }), base);
});

// ── 쿠팡이츠 ──────────────────────────────────────────────────────────
const eatsCompany = (extra) => ({ companyName: '테스트대리점', dwEatsCfg: Object.assign({ dedV: 2, weekStart: 3, marginType: 'pct', marginVal: 9, overMin: 150, overAmt: 1700,
  events: [{ id: 'ev6d200', type: 'week', name: '주 6일 + 200건', days: 6, min: 200, amt: 100000 }], evAcc: 0, bkType: 'won', bkVal: 200 }, extra || {}) });
// 수(12/2)~화(12/8) 6일 × 35건 = 210건, 쿠팡 지급(부가세 포함) 건당 3,300원
const eDays = ['2026-12-02', '2026-12-03', '2026-12-04', '2026-12-05', '2026-12-06', '2026-12-07'].map((d) => ({ date: d, orders: 35, amount: 35 * 3300, rejected: 1 }));
const eRun = (api) => {
  const c = api._dwEatsCfg();
  const r = api._dwEatsCalcDriver(eDays, 210 * 3300, 210, c, null, { rider: '테스트기사' });
  return { gross: r.gross, base: r.base, over: r.over, ev: r.ev, tax: r.tax, emp: r.emp, ind: r.ind, bk: r.bk, net: r.net, margin: r.margin, vat: r.vat, company: r.company };
};
test('이츠 마진 9%: 210건 → 숫자 고정', () => {
  assert.deepStrictEqual(eRun(load(eatsCompany(), null)), {
    // 쿠팡 지급 630,000(부가세 제외) − 마진 9% 56,700 = 573,300 / 151건째부터 60건×1,700 / 주6일+200건 10만
    gross: 775300, base: 573300, over: 102000, ev: 100000, tax: 25585, emp: 6202, ind: 6823, bk: 42000, net: 694690, margin: 56700, vat: 63000, company: -82300,
  });
});
test('이츠 숫자는 배민 설정(공제·이벤트·거점)을 바꿔도 그대로', () => {
  const base = eRun(load(eatsCompany(), null));
  assert.deepStrictEqual(eRun(load(eatsCompany(), Object.assign(bmCfg(), { wh: 10, emp: 5, ind: 5, evAcc: 100 }))), base);
});
test('이츠 익일 정산서(하루치): 정산 예정금액 기준 → 숫자 고정', () => {
  const api = load(eatsCompany({ noFeeFrom: '2026-12-09', nfPct: 0 }), null);
  const c = api._dwEatsCfg();
  const d = api._cpRpAdj(c, { date: '2026-12-10', orders: 40, amount: 40 * 3300, rp: 118000, se: 120000 });
  const x = api._cpDayCalc({ name: '테스트기사' }, d, c);
  assert.deepStrictEqual({ g: x.g, tax: x.tax, emp: x.emp, ind: x.ind, bk: x.bk, pay: x.pay }, { g: 120000, tax: 3960, emp: 960, ind: 1056, bk: 8000, pay: 106024 });
});

// ── 배민 → 이츠 설정 숨은 연결 끊기 (2026-12-11) ─────────────────────────
test('배민 설정(_bsC)은 주 시작 요일 수요일을 직접 들고 있음 → 이벤트 기간 계산이 이츠 주 시작 요일을 안 읽음', () => {
  const mk = (eatsWs) => new Function('window', '_COMPANY_CFG', eats + bs + '\nreturn {_bsC,_dwEvPeriods};')({ _bsCfg: Object.assign(bmCfg(), { evSets: [{ from: '2026-12-07', events: [bmEvents[0]] }] }) }, { dwEatsCfg: { weekStart: eatsWs, dedV: 2 } });
  for (const ws of [0, 1, 3, 6]) {
    const api = mk(ws), c = api._bsC();
    assert.strictEqual(c.weekStart, 3);
    assert.strictEqual(api._dwEvPeriods(c)[1].key, '2026-12-02', '12/7(월)이 든 배민 주는 12/2(수) 시작 — 이츠 주 시작 ' + ws);
    assert.strictEqual(api._bsC('상당A').weekStart, 3);
  }
});
