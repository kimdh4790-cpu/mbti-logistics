// DONWAY 배달정산 — 모집 전단 이벤트 조건 (사용자 2026-12-08)
//  출근 일수 단계(높은 단계 1개) · 요일별 건수(큰 것 1개) · 친구 초대 N주 · 일평균 조건 · 기본 추가지급 조건(overGate)
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');

const src = fs.readFileSync(path.join(__dirname, '..', 'donway-pages', 'index.html'), 'utf8');
const a = src.indexOf('var _DW_EATS_DEFAULT=');
const b = src.indexOf('// ── 정산 방식 설정 모달 ──');
const api = new Function(src.slice(a, b) + '\nreturn {_DW_EATS_DEFAULT,_dwEatsCalcDriver,_dwEatsEvents};')();
const i0 = src.indexOf('var _DW_FLYER_OLD='), i1 = src.indexOf('window._dwFlyerFill=');
const RM = src.slice(src.indexOf('var _DW_REF_MONTH='), src.indexOf('function _dwEvPeriods('));
const FLY_ALL = new Function(RM + src.slice(i0, i1) + '\nreturn {n:_DW_FLYER_EVENTS,o:_DW_FLYER_OLD};')();
// 주마다 판정하는 친구 초대(예전 규칙)로 계산 규칙을 시험 — 새 전단의 4주 합계는 아래 따로 (2026-12-16)
const FLY = FLY_ALL.n.map(e => e.type === 'ref' ? FLY_ALL.o.find(x => x.type === 'ref') : e);

// 수~화 한 주: 2026-12-02(수) ~ 12-08(화)
const D = ['2026-12-02','2026-12-03','2026-12-04','2026-12-05','2026-12-06','2026-12-07','2026-12-08'];
const mk = (arr) => arr.map((n, i) => ({ date: D[i], orders: n, amount: 0, rejected: 0 })).filter(d => d.orders > 0);
const cfg = (x) => Object.assign({}, api._DW_EATS_DEFAULT, { weekStart: 3, events: FLY.map(e => Object.assign({}, e)), evAcc: 90, evAvg: 35, overGate: true, marginType: 'pct', marginVal: 9 }, x || {});
const run = (days, c, opts) => api._dwEatsCalcDriver(days, 0, days.reduce((s, d) => s + d.orders, 0), c, 1000000, Object.assign({ manual: {}, rider: '테스트' }, opts || {}));
const got = (r, id) => r.evItems.filter(x => x.id === id && x.ok).reduce((s, x) => s + x.amt, 0);

test('출근 6일·금토일 각 35건 이상·일평균 40: 출근 5만(최고 단계만) + 요일 3만(큰 것만) + 151건부터 1,700', () => {
  // 수 40, 목 40, 금 40, 토 40, 일 40, 월 40, 화 0 → 6일 240건
  const r = run(mk([40, 40, 40, 40, 40, 40, 0]), cfg());
  assert.strictEqual(got(r, 'fl-att'), 50000); // 새 전단 주 6일 5만 (2026-12-16)
  assert.strictEqual(got(r, 'fl-dow3'), 30000);
  assert.strictEqual(got(r, 'fl-dow2'), 0); // 토·일 2만은 금·토·일 3만에 밀림
  assert.strictEqual(r.over, (240 - 150) * 1700);
  assert.strictEqual(r.ev, 80000);
});
test('출근 5일·금요일 20건: 출근 3만 + 토·일 2만', () => {
  const r = run(mk([40, 40, 20, 40, 40, 0, 0]), cfg({ evAvg: 0 }));
  assert.strictEqual(got(r, 'fl-att'), 30000);
  assert.strictEqual(got(r, 'fl-dow2'), 20000);
  assert.strictEqual(got(r, 'fl-dow3'), 0);
});
test('주 210건(일평균 35 × 6일) 미만이면 이벤트 미적용, 기본 추가지급(이벤트 1)은 주 건수만 봄 (2026-12-23)', () => {
  // 6일 × 30 = 180건, 일평균 30
  const r = run(mk([30, 30, 30, 30, 30, 30, 0]), cfg());
  assert.strictEqual(r.ev, 30000); // 6일·180건 → 6일 단계(210건) 미달, 5일 단계(175건) 3만 (2026-12-23 단계별 건수 기준)
  assert.strictEqual(r.over, 30 * 1700);
  assert.ok(!r.weeks[0].overOff);
  // overGate 끄면 기본 추가지급은 조건 없이
  const r2 = run(mk([30, 30, 30, 30, 30, 30, 0]), cfg({ overGate: false }));
  assert.strictEqual(r2.over, 30 * 1700);
  assert.strictEqual(r2.ev, 30000);
});
test('수락률 90% 미만이면 미적용', () => {
  const days = mk([40, 40, 40, 40, 40, 40, 0]); days[0].rejected = 30; // 240/(270) = 88.9%
  const r = run(days, cfg());
  assert.strictEqual(r.ev, 0);
  assert.strictEqual(r.over, 0);
});
test('친구 초대: 초대일이 든 주부터 4주, 주 200건 이상이면 1명당 10만', () => {
  const c = cfg({ evAvg: 0 });
  c.events.find(e => e.id === 'evinv200').refs = { '테스트': '2026-11-12, 2026-12-03' }; // 11/12 주(11/11~)부터 4주 = 11/11·18·25·12/2 주 → 이번 주 포함, 12/3 초대도 포함
  const r = run(mk([40, 40, 40, 40, 40, 0, 0]), c);
  assert.strictEqual(got(r, 'evinv200'), 200000);
  c.events.find(e => e.id === 'evinv200').refs = { '테스트': '2026-11-05,2026-12-03' }; // 11/5 주(11/4~) 4주 = 11/4~12/1 → 이번 주(12/2) 범위 밖
  assert.strictEqual(got(run(mk([40, 40, 40, 40, 40, 0, 0]), c), 'evinv200'), 100000);
  const r3 = run(mk([30, 30, 30, 30, 30, 0, 0]), c); // 150건 → 미달
  assert.strictEqual(got(r3, 'evinv200'), 0);
  // 초대일 없는 기사는 줄 없음
  assert.strictEqual(run(mk([40, 40, 40, 40, 40, 0, 0]), c, { rider: '다른기사' }).evItems.filter(x => x.id === 'evinv200').length, 0);
});
test('두 명 초대 기간이 겹치면 2명 × 10만', () => {
  const c = cfg({ evAvg: 0 });
  c.events.find(e => e.id === 'evinv200').refs = { '테스트': '2026-11-20,2026-12-03' };
  assert.strictEqual(got(run(mk([40, 40, 40, 40, 40, 0, 0]), c), 'evinv200'), 200000);
});
test('회사 수입에서 이벤트·추가지급이 빠짐', () => {
  const r = run(mk([40, 40, 40, 40, 40, 40, 0]), cfg());
  assert.strictEqual(r.company, r.vat + r.margin - r.over - r.ev + r.df);
  assert.strictEqual(r.gross, r.base + r.over + r.ev);
});
test('초대 등록(pairs): 그 주에 둘 다 200건 이상이어야 둘 다 지급, 한 명이라도 미달이면 둘 다 0', () => {
  const c = cfg({ evAvg: 0 });
  c.events.find(e => e.id === 'evinv200').pairs = [{ by: '초대자', to: '신규', d: '2026-12-05' }];
  const W = (a, b) => ({ '초대자': { '2026-12-02': a }, '신규': { '2026-12-02': b } });
  const g = (rider, mine, wk) => got(run(mk(mine), c, { rider, wkCnt: wk }), 'evinv200');
  assert.strictEqual(g('초대자', [40, 40, 40, 40, 40, 0, 0], W(200, 210)), 100000);
  assert.strictEqual(g('신규', [42, 42, 42, 42, 42, 0, 0], W(200, 210)), 100000);
  assert.strictEqual(g('초대자', [40, 40, 40, 40, 40, 0, 0], W(200, 150)), 0); // 신규 미달 → 초대자도 0
  assert.strictEqual(g('신규', [30, 30, 30, 30, 30, 0, 0], W(200, 150)), 0);
  assert.strictEqual(g('초대자', [40, 40, 40, 40, 40, 0, 0], {}), 0); // 상대 자료 없음 → 미적용
  assert.strictEqual(run(mk([40, 40, 40, 40, 40, 0, 0]), c, { rider: '무관' }).evItems.filter(x => x.id === 'evinv200').length, 0);
});
test('예전 저장값(친구 초대 횟수 직접 입력)은 초대 등록 방식으로 읽음', () => {
  const g = new Function('_COMPANY_CFG', src.slice(a, b) + '\nreturn _dwEatsCfg();');
  const o = g({ dwEatsCfg: { dedV: 2, events: [{ id: 'evinv200', type: 'manual', name: '친구 초대 200건 달성', amt: 100000 }] } });
  assert.deepStrictEqual([o.events[0].type, o.events[0].weeks, o.events[0].min], ['ref', 4, 200]);
});
test('초대 등록: 손으로 넣은 새 기사 이름(숫자 없음)은 엑셀 키 이름+숫자4자리와 이어짐 (2026-12-16)', () => {
  const c = cfg({ evAvg: 0 });
  c.events.find(e => e.id === 'evinv200').pairs = [{ by: '신우철4978', to: '정교현', d: '2026-12-05' }];
  const W = (a, b) => ({ '신우철4978': { '2026-12-02': a }, '정교현1234': { '2026-12-02': b } });
  const g = (rider, mine, wk) => got(run(mk(mine), c, { rider, wkCnt: wk }), 'evinv200');
  assert.strictEqual(g('신우철4978', [40, 40, 40, 40, 40, 0, 0], W(200, 210)), 100000);
  assert.strictEqual(g('정교현1234', [42, 42, 42, 42, 42, 0, 0], W(200, 210)), 100000);
  assert.strictEqual(g('신우철4978', [40, 40, 40, 40, 40, 0, 0], W(200, 150)), 0);
  // 같은 이름 둘(정교현1234·정교현5678)이면 함부로 잇지 않음
  const W2 = Object.assign(W(200, 210), { '정교현5678': { '2026-12-02': 210 } });
  assert.strictEqual(g('신우철4978', [40, 40, 40, 40, 40, 0, 0], W2), 0);
  // 숫자 붙은 이름은 정확히 같을 때만
  c.events.find(e => e.id === 'evinv200').pairs = [{ by: '신우철4978', to: '정교현9999', d: '2026-12-05' }];
  assert.strictEqual(g('신우철4978', [40, 40, 40, 40, 40, 0, 0], W(200, 210)), 0);
});
test('기사 앱 친구 초대 칸 자료: 주마다 나·친구 건수, 둘 다 달성한 주만 금액 (2026-12-16)', () => {
  const g = new Function(src.slice(a, b) + '\nreturn {_dwRefStmt,_dwRefSt};')();
  const c = cfg({ evAvg: 0 });
  c.events.find(e => e.id === 'evinv200').pairs = [{ by: '신우철4978', to: '정교현', d: '2026-12-05' }];
  const wk = { '신우철4978': { '2026-12-02': 210, '2026-12-09': 150 }, '정교현1234': { '2026-12-02': 205, '2026-12-09': 220 } };
  const by = g._dwRefStmt({ name: '신우철4978', evItems: [] }, c, wk, []);
  assert.strictEqual(by.length, 1);
  assert.deepStrictEqual([by[0].role, by[0].fr, by[0].weeks.length], ['by', '정교현', 4]);
  assert.deepStrictEqual(by[0].weeks.slice(0, 2).map(x => [x.w, x.me, x.fr, x.amt]), [['2026-12-02', 210, 205, 100000], ['2026-12-09', 150, 220, 0]]);
  const to = g._dwRefStmt({ name: '정교현1234', evItems: [] }, c, wk, []);
  assert.deepStrictEqual([to[0].role, to[0].fr, to[0].weeks[0].me, to[0].weeks[0].fr], ['to', '신우철', 205, 210]);
  assert.strictEqual(g._dwRefSt(by[0].weeks[0], '2026-12-16'), 'ok');
  assert.strictEqual(g._dwRefSt(by[0].weeks[1], '2026-12-16'), 'miss');
  assert.strictEqual(g._dwRefSt(by[0].weeks[2], '2026-12-16'), 'now');
  assert.strictEqual(g._dwRefSt(by[0].weeks[3], '2026-12-16'), 'wait');
  assert.strictEqual(g._dwRefStmt({ name: '무관', evItems: [] }, c, wk, []).length, 0);
});
test('친구 초대 4주가 두 달에 걸치면 지난 정산서 값을 이어 씀 (2026-12-16)', () => {
  const g = new Function(src.slice(a, b) + '\nreturn {_dwRefStmt,_dwRefSt,_dwRefMerge};')();
  const c = cfg({ evAvg: 0 });
  c.events.find(e => e.id === 'evinv200').pairs = [{ by: '신우철4978', to: '정교현', d: '2026-12-16' }];
  const dec = g._dwRefStmt({ name: '신우철4978', evItems: [] }, c, { '신우철4978': { '2026-12-16': 210, '2026-12-23': 205 }, '정교현1234': { '2026-12-16': 220, '2026-12-23': 100 } }, []);
  assert.deepStrictEqual(dec[0].weeks.map(x => !!x.nd), [false, false, true, true]);
  assert.strictEqual(g._dwRefSt(dec[0].weeks[2], '2027-01-20'), 'nd');
  const jan = g._dwRefStmt({ name: '신우철4978', evItems: [] }, c, { '신우철4978': { '2026-12-30': 201, '2027-01-06': 230 }, '정교현1234': { '2026-12-30': 202, '2027-01-06': 240 } }, []);
  const m = g._dwRefMerge(jan, dec);
  assert.deepStrictEqual(m[0].weeks.map(x => [x.me, x.fr, x.amt]), [[210, 220, 100000], [205, 100, 0], [201, 202, 100000], [230, 240, 100000]]);
});
test('설정 저장 때 친구 초대 등록은 서버 최신 값 유지 (2026-12-16)', () => {
  const g = new Function(src.slice(a, b) + '\nreturn _dwRefKeep;')();
  const stale = { events: [{ id: 'evinv200', type: 'ref', min: 200, amt: 100000 }], evSets: [{ from: '2026-12-16', events: [{ id: 'evinv200', type: 'ref', min: 200, amt: 100000 }] }] };
  const fresh = { events: [{ id: 'evinv200', type: 'ref', pairs: [{ by: '신우철4978', to: '정교현', d: '2026-12-16' }] }] };
  const o = g(stale, fresh);
  assert.strictEqual(o.events[0].pairs.length, 1);
  assert.strictEqual(o.evSets[0].events[0].pairs[0].to, '정교현');
  assert.strictEqual(o.events[0].amt, 100000);
});
test('친구 초대 카드: 배달 기사 관리 기사도 줄로 (정산 자료 없음, 같은 이름·다른 플랫폼·삭제 제외) (2026-12-16)', () => {
  const b2 = src.indexOf('function _dwRefSaveEvs(');
  global.window = { _cpDrvs: [{ name: '정교현', platform: 'cpe' }, { name: '김정수' }, { name: '신우철' }, { name: '배민만', platform: 'bm' }, { name: '퇴사', dlvDeleted: true }], _dwRefKeys: ['신우철4978'] };
  global.esc = (x) => String(x); global._bsW = (n) => String(n);
  try {
    const card = new Function(src.slice(a, b2) + '\nreturn _dwRefCard;')();
    const c = { weekStart: 3, events: [{ id: 'evinv200', type: 'ref', weeks: 4, min: 200, amt: 100000, pairs: [{ by: '신우철4978', to: '정교현', d: '2026-12-16' }] }] };
    const h = card('dw', c, '수~화', [{ name: '신우철4978', evItems: [] }]);
    const rows = (h.match(/<b>[^<]*<\/b>/g) || []).filter(x => x !== '<b>두 기사 모두</b>');
    assert.deepStrictEqual(rows, ['<b>신우철4978</b>', '<b>김정수</b>', '<b>정교현</b>']);
    assert.ok(h.includes('신우철4978의 초대로 들어옴'));
  } finally { delete global.window; delete global.esc; delete global._bsW; }
});
test('기사 앱 친구 초대: 새 전단 초대는 4주 합계·4주째 금요일 지급 (2026-12-16)', () => {
  const g = new Function(src.slice(a, b) + '\nreturn {_dwRefStmt};')();
  const RM = new Function(src.slice(src.indexOf('var _DW_REF_MONTH='), src.indexOf('function _dwEvPeriods(')) + '\nreturn _DW_REF_MONTH;')();
  const c = cfg({ events: [{ id: 'evinv200', type: 'ref', weeks: 4, min: 200, amt: 100000, pairs: [{ by: '신우철4978', to: '정교현', d: '2026-12-17' }] }],
    evSets: [{ from: '2026-12-16', events: [Object.assign({ id: 'evinv200', type: 'ref' }, RM)] }] });
  const wk = { '신우철4978': { '2026-12-16': 300, '2026-12-23': 300, '2026-12-30': 300, '2027-01-06': 120 }, '정교현1234': { '2026-12-16': 250, '2026-12-23': 250, '2026-12-30': 250, '2027-01-06': 260 } };
  const s = g._dwRefStmt({ name: '신우철4978', evItems: [] }, c, wk, [])[0];
  assert.deepStrictEqual([s.sum, s.min, s.amt, s.pay, s.weeks.length], [1, 1000, 400000, '2027-01-15', 4]);
  assert.strictEqual(s.weeks[3].amt, 400000); // 1,020 / 1,010
  wk['정교현1234']['2027-01-06'] = 200;
  assert.strictEqual(g._dwRefStmt({ name: '신우철4978', evItems: [] }, c, wk, [])[0].weeks[3].amt, 0);
});
test('모이담 정산서 이벤트 줄 번호·순서: 1 추가지급 · 2 출근 · 3 주말 · 4 친구 초대 (2026-12-16)', () => {
  const code = src.slice(src.indexOf('function _cpEvNo('), src.indexOf('function _cpOverItems('));
  const g = (moi) => new Function('_dwIsMoidam', code + '\nreturn {_cpEvNo,_cpEvSort};')(() => moi);
  const L = [{ type: 'week', name: '주 6일' }, { type: 'ref', name: '친구' }, { type: 'dow', name: '토·일' }, { type: 'ov', name: '151건' }, { type: 'dow', name: '금·토·일' }];
  const m = g(true);
  assert.deepStrictEqual(m._cpEvSort(L).map(x => m._cpEvNo(x) + x.name), ['이벤트 1 · 151건', '이벤트 2 · 주 6일', '이벤트 3 · 토·일', '이벤트 3 · 금·토·일', '이벤트 4 · 친구']);
  assert.strictEqual(g(false)._cpEvNo(L[0]), ''); // 다른 대리점은 번호 없음
});
