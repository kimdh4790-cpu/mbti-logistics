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
const i0 = src.indexOf('var _DW_FLYER_OLD='), i1 = src.indexOf('window._dwFlyerFill=');
const RM = src.slice(src.indexOf('var _DW_FLYER_START='), src.indexOf('function _dwEvPeriods('));
const F = new Function(RM + src.slice(i0, i1) + '\nreturn {START:_DW_FLYER_START,OLD:_DW_FLYER_OLD,NEW:_DW_FLYER_EVENTS};')();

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
test('12/16 주(새 전단): 출근 단계 + 요일, 주 210건 미만이면 이벤트 없음, 추가지급(이벤트 1)은 151건부터 그대로 (2026-12-23)', () => {
  const r = run(week('2026-12-16', [40, 40, 40, 40, 40, 40, 0]), cfg());
  assert.strictEqual(got(r, 'fl-att'), 50000); // 새 전단 주 6일 5만 (2026-12-16)
  assert.strictEqual(got(r, 'fl-dow3'), 30000);
  assert.strictEqual(got(r, 'ev6d200'), 0);
  const r2 = run(week('2026-12-16', [34, 34, 34, 34, 34, 34, 0]), cfg());
  assert.strictEqual(r2.ev, 30000); // 6일 출근·204건 → 6일 단계(210건)는 미달, 5일 단계(175건) 3만 (2026-12-23 단계별 건수 기준)
  assert.strictEqual(r2.over, (204 - 150) * 1700);
});
test('두 주가 한 달 정산에 같이 있어도 주마다 자기 기간 규칙', () => {
  const days = week('2026-12-09', [34, 34, 34, 34, 34, 34, 0]).concat(week('2026-12-16', [34, 34, 34, 34, 34, 34, 0]));
  const r = run(days, cfg());
  assert.strictEqual(got(r, 'ev6d200', '2026-12-09'), 100000);
  assert.strictEqual(got(r, 'fl-dow3', '2026-12-09'), 30000);
  assert.strictEqual(got(r, 'fl-att', '2026-12-16') + got(r, 'fl-dow3', '2026-12-16'), 30000); // 새 전단 주 204건: 출근은 5일 단계(175건) 3만, 주말은 34건이라 미달
  assert.strictEqual(r.over, (204 - 150) * 1700 * 2); // 추가지급은 두 주 모두 (이벤트 1은 주 건수만, 2026-12-23)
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
test('새 전단 친구 초대(12/16부터 초대): 4주 합계 각각 1,000건이면 4주째 주에 각자 40만, 그 전 주엔 없음 (2026-12-16)', () => {
  const c = cfg();
  c.evSets[0].evAcc = 0; c.evSets[0].evAvg = 0;
  c.events.find(e => e.id === 'evinv200').pairs = [{ by: '테스트', to: '친구', d: '2026-12-17' }];
  const last = week('2027-01-06', [50, 50, 50, 50, 50, 0, 0]); // 250
  const wk = (f) => ({ '테스트': { '2026-12-16': 250, '2026-12-23': 250, '2026-12-30': 250 }, '친구': { '2026-12-16': 260, '2026-12-23': 260, '2026-12-30': 260, '2027-01-06': f } });
  assert.strictEqual(got(run(last, c, { wkCnt: wk(260) }), 'evinv200', '2027-01-06'), 400000);
  assert.strictEqual(got(run(last, c, { wkCnt: wk(200) }), 'evinv200', '2027-01-06'), 0); // 친구 4주 980건 → 둘 다 0
  assert.strictEqual(run(last, c, { rider: '친구', wkCnt: Object.assign(wk(260), {}) }).evItems.filter(x => x.id === 'evinv200').length, 1);
  // 3주째 주는 지급 없이 진행 상황만 (2026-12-17 '몇 건을 해야 받을 수 있는지')
  const mid = week('2026-12-30', [50, 50, 50, 50, 50, 0, 0]);
  const pi = run(mid, c, { wkCnt: wk(260) }).evItems.filter(x => x.id === 'evinv200');
  assert.strictEqual(pi.length, 1);
  assert.deepStrictEqual([pi[0].ok, pi[0].amt, pi[0].prog, pi[0].tot], [false, 0, 1, 750]);
  assert.match(pi[0].hint, /나 250건 · 친구 220건 더/);
  assert.match(pi[0].hint, /01\.15 지급/);
});
test('바뀌기 전(12/15까지) 초대는 예전 규칙: 주마다 둘 다 200건이면 10만, 새 기간 조건(수락률·일평균)도 안 받음 (2026-12-16 최충연·이도현)', () => {
  const c = cfg(); // 새 기간 evAcc 90 · evAvg 35
  c.events.find(e => e.id === 'evinv200').pairs = [{ by: '테스트', to: '친구', d: '2026-12-12' }];
  const d = week('2026-12-09', [30, 30, 30, 30, 30, 30, 30]); // 210건, 일평균 30
  assert.strictEqual(got(run(d, c, { wkCnt: { '테스트': { '2026-12-09': 210 }, '친구': { '2026-12-09': 205 } } }), 'evinv200', '2026-12-09'), 100000);
  const d2 = week('2026-12-16', [30, 30, 30, 30, 30, 30, 30]); // 새 기간 주지만 초대는 예전 → 주 200건 판정, 조건 없음
  assert.strictEqual(got(run(d2, c, { wkCnt: { '테스트': { '2026-12-16': 210 }, '친구': { '2026-12-16': 205 } } }), 'evinv200', '2026-12-16'), 100000);
});
test('저장된 새 전단 값(주 200건·10만, 6일 10만, 각 30건)은 전단대로 읽음 (2026-12-16)', () => {
  const s2 = src.slice(src.indexOf('var _DW_EATS_DEFAULT='), src.indexOf('// ── 정산 방식 설정 모달 ──'));
  const ev = [{ id: 'fl-att', type: 'att', steps: [{ d: 4, a: 10000 }, { d: 5, a: 30000 }, { d: 6, a: 100000 }], amt: 100000 }, { id: 'fl-dow2', type: 'dow', name: '토·일 각 30건', dows: [6, 0], min: 30, amt: 20000 },
    { id: 'evinv200', type: 'ref', weeks: 4, min: 200, amt: 100000, pairs: [{ by: 'a', to: 'b', d: '2026-12-17' }] }];
  const f = new Function('var _COMPANY_CFG={dwEatsCfg:{dedV:2,events:[],evSets:[{from:"2026-12-16",events:' + JSON.stringify(ev) + ',evAcc:90}]}};' + s2 + '\nreturn _dwEatsCfg();')();
  const E = f.evSets[0].events;
  assert.deepStrictEqual(E[0].steps.map(x => x.a), [10000, 30000, 50000]);
  assert.deepStrictEqual([E[1].min, E[1].name], [35, '토·일 각 35건']);
  assert.deepStrictEqual([E[2].sum, E[2].min, E[2].amt, E[2].pairs.length], [1, 1000, 400000, 1]);
});
test('모이담: 저장된 이벤트에 주말·새 전단 세트가 없으면 전단대로 채워 읽음 (2026-12-16 이벤트 1~4)', () => {
  const s2 = src.slice(src.indexOf('var _DW_EATS_DEFAULT='), src.indexOf('// ── 정산 방식 설정 모달 ──'));
  const fl = src.slice(src.indexOf('var _DW_FLYER_OLD='), src.indexOf('window._dwFlyerFill='));
  const mk = (co) => new Function('var _COMPANY_CFG={companyName:"' + co + '",dwEatsCfg:{dedV:2,events:[{id:"ev6d200",type:"week",name:"주 6일 + 200건 달성",days:6,min:200,amt:100000},{id:"evinv200",type:"ref",weeks:4,min:200,amt:100000,pairs:[{by:"a",to:"b",d:"2026-12-05"}]}]}};' + s2 + fl + '\nreturn _dwEatsCfg();')();
  const o = mk('모이담');
  assert.deepStrictEqual(o.events.map(e => e.id), ['ev6d200', 'evinv200', 'fl-dow2', 'fl-dow3']);
  assert.strictEqual(o.evSets.length, 1);
  assert.deepStrictEqual([o.evSets[0].from, o.evSets[0].evAcc, o.evSets[0].evAvg, o.evSets[0].overGate], ['2026-12-16', 90, 35, true]);
  assert.deepStrictEqual(o.evSets[0].events.map(e => e.id), ['fl-att', 'fl-dow2', 'fl-dow3', 'evinv200']);
  assert.strictEqual(o.evSets[0].events[3].sum, 1);
  const x = mk('다른대리점');
  assert.deepStrictEqual([x.events.length, x.evSets.length], [2, 0]);
});
test('모이담: 이름 없는 친구 초대 줄(3만)이 따로 생기고 금·토·일이 빠지면 친구 초대 하나로 합치고 금·토·일 다시 넣음 (2026-12-16 최충연)', () => {
  const s2 = src.slice(src.indexOf('var _DW_EATS_DEFAULT='), src.indexOf('// ── 정산 방식 설정 모달 ──'));
  const fl = src.slice(src.indexOf('var _DW_FLYER_OLD='), src.indexOf('window._dwFlyerFill='));
  const ev = [{ id: 'ev6d200', type: 'week', name: '주 6일 + 200건 달성', days: 6, min: 200, amt: 100000 },
    { id: 'fl-dow2', type: 'dow', name: '토·일 각 30건', dows: [6, 0], min: 30, amt: 20000 },
    { id: 'fl-dow3', type: 'ref', weeks: 4, min: 200, amt: 30000, pairs: [{ by: '최충연', to: '이도현', d: '2026-12-10' }] },
    { id: 'evinv200', type: 'ref', name: '친구 초대 200건 달성', weeks: 4, min: 200, amt: 100000, pairs: [{ by: '최충연', to: '이도현', d: '2026-12-09' }] }];
  const o = new Function('var _COMPANY_CFG={companyName:"모이담",dwRefPairs:[{id:"fl-dow3",by:"김",to:"박",d:"2026-12-11"}],dwEatsCfg:{dedV:2,events:' + JSON.stringify(ev) + '}};' + s2 + fl + '\nreturn _dwEatsCfg();')();
  assert.deepStrictEqual(o.events.map(e => e.id + ':' + e.type), ['ev6d200:week', 'fl-dow2:dow', 'evinv200:ref', 'fl-dow3:dow']);
  assert.strictEqual(o.events[3].amt, 30000);
  const ref = api._dwEvAll(o).filter(e => e.type === 'ref');
  assert.strictEqual(ref.length, 1);
  assert.deepStrictEqual(ref[0].pairs.map(p => p.by + '>' + p.to + ' ' + p.d), ['최충연>이도현 2026-12-09', '김>박 2026-12-11']); // 없는 이벤트 아이디로 저장된 등록도 붙음 (2026-12-17)
});
test('친구 초대: 설정 안 예전 등록은 dwRefPairs로 옮기고, 없는 이벤트 아이디로 저장된 등록도 친구 초대에 붙음 (2026-12-17)', async () => {
  const s2 = src.slice(src.indexOf('var _DW_EATS_DEFAULT='), src.indexOf('// ── 정산 방식 설정 모달 ──'));
  const fl = src.slice(src.indexOf('var _DW_FLYER_OLD='), src.indexOf('window._dwFlyerFill='));
  const a = src.indexOf('// 예전 방식(이벤트 설정 안 pairs)에 남아'), b = src.indexOf('window._dwRefDel=function');
  const cfg = { dedV: 2, events: [{ id: 'eX', type: 'ref', amt: 30000, pairs: [{ by: '최근우', to: '김정수', d: '2026-12-16' }] }, { id: 'evinv200', type: 'ref', name: '친구 초대 200건 달성', weeks: 4, min: 200, amt: 100000 }],
    evSets: [{ from: '2026-12-16', events: [{ id: 'evinv200', type: 'ref', weeks: 4, min: 200, amt: 100000, pairs: [{ by: '신우철4978', to: '정교현', d: '2026-12-16' }] }] }] };
  let up = null;
  const db = { collection: () => ({ doc: () => ({ update: (o) => { up = o; return Promise.resolve(); } }) }) };
  const FB = { firestore: { FieldValue: { arrayUnion: (...x) => x } } };
  const f = new Function('window', 'firebase', '_db', 'toast', '_CU', 'var _COMPANY_CFG={companyName:"모이담",dwRefPairs:[],dwEatsCfg:' + JSON.stringify(cfg) + '};' + s2 + fl + src.slice(a, b) +
    ';_dwRefMigrate("D");return new Promise(r=>setTimeout(()=>{_COMPANY_CFG.dwEatsCfg={dedV:2,events:[],evSets:[]};r(_dwEvAll(_dwEatsCfg()).filter(e=>e.type==="ref").map(e=>e.pairs.map(p=>p.by+">"+p.to)));},10));');
  const r = await f({}, FB, db, () => {}, {});
  assert.strictEqual(up.dwRefPairs.length, 2);
  // 설정이 통째로 비워져도(예전 화면 저장) dwRefPairs에 옮겨 둔 등록은 남음
  assert.deepStrictEqual(r, [['최근우>김정수', '신우철4978>정교현']]);
});
test('모이담: 친구 초대 등록 없는 기사도 이벤트 4 줄이 해당 없음으로 나옴 (2026-12-17)', () => {
  const s2 = src.slice(src.indexOf('var _DW_EATS_DEFAULT='), src.indexOf('// ── 정산 방식 설정 모달 ──'));
  const mk = (co) => new Function('var _COMPANY_CFG={companyName:"' + co + '",dwEatsCfg:{dedV:2,events:[{id:"evinv200",type:"ref",name:"친구 초대",weeks:4,min:200,amt:100000}]}};' + s2 + '\nreturn {c:_dwEatsCfg(),calc:_dwEatsCalcDriver};')();
  const d = week('2026-12-09', [30, 30, 30, 30, 30, 30, 30]);
  const m = mk('모이담'), r = m.calc(d, 0, 210, m.c, 1000000, { manual: {}, rider: '테스트' });
  const it = r.evItems.filter(x => x.id === 'evinv200');
  assert.deepStrictEqual([it.length, it[0].na, it[0].ok], [1, 1, false]);
  const o = mk('다른대리점'), r2 = o.calc(d, 0, 210, o.c, 1000000, { manual: {}, rider: '테스트' });
  assert.strictEqual(r2.evItems.filter(x => x.id === 'evinv200').length, 0);
});

test('12/15까지 초대한 짝은 12/16 주 정산서에서도 예전 규칙 이름으로 나옴 (2026-12-23 최충연 "4주 1,000건 적용 +10만")', () => {
  const c = cfg();
  c.events.find(e => e.id === 'evinv200').pairs = [{ by: '테스트', to: '친구', d: '2026-12-08' }];
  const r = run(week('2026-12-16', [30, 30, 30, 30, 30, 30, 30]), c, { wkCnt: { '친구': { '2026-12-16': 205 } } });
  const it = r.evItems.filter(x => x.id === 'evinv200');
  assert.strictEqual(it.length, 1);
  assert.deepStrictEqual([it[0].ok, it[0].amt], [true, 100000]);
  assert.strictEqual(it[0].name, F.OLD.find(e => e.id === 'evinv200').name);
  // 12/16부터 초대한 짝은 새 규칙 이름 그대로
  c.events.find(e => e.id === 'evinv200').pairs = [{ by: '테스트', to: '친구', d: '2026-12-16' }];
  const n = run(week('2026-12-16', [30, 30, 30, 30, 30, 30, 30]), c, { wkCnt: { '친구': { '2026-12-16': 205 } } }).evItems.filter(x => x.id === 'evinv200');
  assert.strictEqual(n[0].name, '친구 초대 4주 1,000건');
});

test('일평균 35건 = 주 210건(35 × 6일) 기준: 7일 나와 210건이면 통과, 209건이면 미달 (사용자 2026-12-23 "35*6일=210건 안되면 미달")', () => {
  const c = cfg();
  const ok = run(week('2026-12-16', [11, 26, 35, 8, 17, 30, 83]), c, { acc: 95 }); // 최충연 210건·7일
  assert.strictEqual(got(ok, 'fl-att', '2026-12-16'), 50000); // 6일 이상 5만
  assert.strictEqual(ok.weeks[0].overPay, 60 * 1700);
  const no = run(week('2026-12-16', [11, 26, 35, 8, 17, 30, 82]), c, { acc: 95 }); // 209건
  assert.strictEqual(got(no, 'fl-att', '2026-12-16'), 30000); // 6일 단계(210건) 미달 → 5일 단계(175건) 3만
  assert.strictEqual(no.weeks[0].overPay, 59 * 1700); // 이벤트 1(151건부터)은 210건 조건 없음
  assert.strictEqual(run(week('2026-12-16', [30, 30, 30, 30, 30, 30, 0]), c, { acc: 80 }).weeks[0].overPay, 0); // 수락률 90% 조건은 그대로
});

test('주말 이벤트(요일)는 주 210건 조건 없이 그날 건수·수락률만 (사용자 2026-12-23 "주말프모잖아", 이창현 주 153건·토 53·일 40)', () => {
  const c = cfg();
  const d = week('2026-12-16', [22, 5, 0, 53, 40, 33, 0]); // 수·목·(금 0)·토 53·일 40·월
  const ok = run(d, c, { acc: 95 });
  const wkAmt = ok.evItems.filter(x => x.type === 'dow' && x.ok && x.week === '2026-12-16').reduce((s, x) => s + x.amt, 0);
  assert.strictEqual(wkAmt, 20000); // 토·일 각 35건 2만 (금·토·일 3만은 금 0건이라 미달)
  assert.strictEqual(got(ok, 'fl-att', '2026-12-16'), 10000); // 5일 출근·153건 → 5일 단계(175건) 미달, 4일 단계(140건) 1만
  const low = run(d, c, { acc: 80 });
  assert.strictEqual(low.evItems.filter(x => x.type === 'dow' && x.ok).length, 0); // 수락률 90%는 그대로
});

test('출근 이벤트: 단계마다 주 건수 기준 = 35건 × 출근일 (4일 140·5일 175·6일 210), 둘 다 채운 가장 높은 단계 (사용자 2026-12-23 "전기사모두 적용되게")', () => {
  const c = cfg();
  const A = (arr, acc) => got(run(week('2026-12-16', arr), c, { acc: acc == null ? 95 : acc }), 'fl-att', '2026-12-16');
  assert.strictEqual(A([55, 54, 37, 40, 0, 0, 0]), 10000); // 류근복 4일·186건 → 4일 단계
  assert.strictEqual(A([17, 14, 0, 24, 29, 20, 26]), 0); // 최정후 6일·130건 → 4일 단계(140건)도 미달
  assert.strictEqual(A([16, 34, 34, 43, 0, 34, 49]), 50000); // 이도현 6일·210건
  assert.strictEqual(A([40, 40, 40, 40, 40, 0, 0]), 30000); // 5일·200건
  assert.strictEqual(A([60, 60, 60, 0, 0, 0, 0]), 0); // 3일 출근은 단계 없음
  assert.strictEqual(A([55, 54, 37, 40, 0, 0, 0], 80), 0); // 수락률 90%는 그대로
});

test('주말 이벤트 합계 방식: 토·일 합계 70건·금·토·일 합계 105건, 해당 요일 모두 출근 (사용자 2026-12-23 "하루라도가 아닌 이틀이면 70건")', () => {
  const c = cfg();
  const W = (arr, acc) => { const r = run(week('2026-12-16', arr), c, { acc: acc == null ? 95 : acc }); return [got(r, 'fl-dow2', '2026-12-16'), got(r, 'fl-dow3', '2026-12-16')]; };
  // 수 목 금 토 일 월 화
  assert.deepStrictEqual(W([16, 34, 34, 43, 0, 34, 49]), [0, 0]); // 이도현: 일 0건 → 둘 다 미달
  assert.deepStrictEqual(W([11, 26, 35, 8, 17, 30, 83]), [0, 0]); // 최충연: 토·일 25건, 금·토·일 60건
  assert.deepStrictEqual(W([0, 0, 0, 50, 20, 0, 0]), [20000, 0]); // 토 50·일 20 = 70건 (각 35건이 아니어도 합계로 인정), 금 0건이라 삼일은 미달
  assert.deepStrictEqual(W([0, 0, 5, 60, 40, 0, 0]), [0, 30000]); // 금 5·토 60·일 40 = 105건 → 큰 금액 하나(3만)
  assert.deepStrictEqual(W([0, 0, 0, 69, 0, 0, 0]), [0, 0]); // 일요일 출근 없음
  assert.deepStrictEqual(W([0, 0, 0, 50, 20, 0, 0], 80), [0, 0]); // 수락률 90%는 그대로
  // 예전 전단(12/15까지)은 그대로 각 30건
  const old = run(week('2026-12-09', [0, 0, 0, 50, 20, 0, 0]), c, { acc: 95 });
  assert.strictEqual(got(old, 'fl-dow2', '2026-12-09'), 0);
});
