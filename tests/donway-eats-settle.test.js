// DONWAY 배달대행 정산 — 쿠팡이츠 마진 방식 테스트 (2026-12-03 단가 구간 방식 → 마진 방식으로 교체)
//  기사 세전 = 쿠팡 지급(부가세 제외) − 마진(% 또는 건당 원) + max(0, 주 건수 − 150) × 1,700 (+ 이벤트)
//  회사 수입 = 부가세(쿠팡 지급 × 10%) + 마진 − 추가지급 − 이벤트 (사용자 확정 2026-12-04)
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');

const src = fs.readFileSync(path.join(__dirname, '..', 'donway-pages', 'index.html'), 'utf8');
const a = src.indexOf('var _DW_EATS_DEFAULT=');
const b = src.indexOf('// ── 정산 방식 설정 모달 ──');
const api = new Function(src.slice(a, b) + '\nreturn {_DW_EATS_DEFAULT,_dwEatsWeekKey,_dwEatsCalcDriver,_dwEatsWeekMonth,_dwEatsMonthDays,_dwEatsWeekLabel,_dwEatsEvents,_dwMarginLabel,_dwOverLabel,_dwBdTxt,_DW_EATS_EVENTS,_dwDfLabel,_dwDfTxt};')();
const D = api._DW_EATS_DEFAULT;
const cfg = Object.assign({}, D, {weekStart:0}); // 일~토로 검증

test('주차 키: 일~토(ws=0)', () => {
  assert.strictEqual(api._dwEatsWeekKey('2026-11-16',0), '2026-11-15'); // 월 → 일요일
  assert.strictEqual(api._dwEatsWeekKey('2026-11-15',0), '2026-11-15');
  assert.strictEqual(api._dwEatsWeekKey('2026-11-21',0), '2026-11-15'); // 토
  assert.strictEqual(api._dwEatsWeekKey('2026-11-22',0), '2026-11-22');
});
test('월 걸친 주(일~토): 토요일이 속한 달로 귀속', () => {
  assert.strictEqual(api._dwEatsWeekMonth('2026-11-29',0), '2026-12'); // 11/29(일)~12/5(토)
  assert.strictEqual(api._dwEatsWeekMonth('2026-11-28',0), '2026-11');
  assert.strictEqual(api._dwEatsWeekMonth('2026-11-01',0), '2026-11'); // 11/1(일)~11/7(토)
  const cur = [{date:'2026-11-02',orders:10,amount:1},{date:'2026-11-30',orders:20,amount:2}];
  const adj = {'2026-10-31':{orders:5,amount:3},'2026-10-25':{orders:7,amount:4}};
  // 10/31(토) 주는 10월 귀속이므로 제외, 11/30 주는 12월 귀속이므로 제외
  assert.deepStrictEqual(api._dwEatsMonthDays(cur, adj, '2026-11', 0).map(d=>d.date), ['2026-11-02']);
  assert.deepStrictEqual(api._dwEatsMonthDays(cur, {'2026-12-03':{orders:1,amount:1}}, '2026-12', 0).map(d=>d.date), ['2026-11-30','2026-12-03']);
});

test('기본 설정: 퍼센트 9%, 151건째부터 건당 1,700원, 단가 구간 없음', () => {
  assert.strictEqual(D.marginType, 'pct'); assert.strictEqual(D.marginVal, 9);
  assert.strictEqual(D.overMin, 150); assert.strictEqual(D.overAmt, 1700);
  assert.ok(!('tiers' in D) && !('tierMode' in D));
  assert.strictEqual(api._dwMarginLabel(D), '9%');
  assert.strictEqual(api._dwMarginLabel({marginType:'won', marginVal:350}), '건당 350원');
  assert.strictEqual(api._dwOverLabel(D), '주 151건째부터 건당 1,700원');
  assert.ok(!/_dwEatsGross|_dwEatsBreakdown|_dwEatsTopRate|dw-tier-row|dw-in-mode/.test(src), '단가 구간 코드가 남아 있음');
});
test('퍼센트 마진: 한 주 200건, 쿠팡 1,000,000원(부가세 제외)', () => {
  const r = api._dwEatsCalcDriver([{date:'2026-11-16',orders:200}], 0, 200, cfg, 1000000);
  const margin = 90000, over = 50*1700;
  assert.strictEqual(r.margin, margin);
  assert.strictEqual(r.base, 1000000 - margin);
  assert.strictEqual(r.over, over);
  assert.strictEqual(r.gross, 1000000*0.91 + over);
  assert.strictEqual(r.vat, 100000);
  assert.strictEqual(r.company, 100000 + margin - over);
  assert.strictEqual(r.company, r.vat + r.coupang - r.gross);
  assert.strictEqual(r.weeks[0].over, 50);
  assert.strictEqual(r.weeks[0].breakdown.length, 2);
  assert.match(api._dwBdTxt(r.weeks[0].breakdown[1]), /151건째부터 50건 × 1,700원/);
});
test('건당 금액 마진: 350원 × 건수', () => {
  const c = Object.assign({}, cfg, {marginType:'won', marginVal:350});
  const r = api._dwEatsCalcDriver([{date:'2026-11-16',orders:180}], 0, 180, c, 800000);
  assert.strictEqual(r.margin, 180*350);
  assert.strictEqual(r.gross, 800000 - 180*350 + 30*1700);
  assert.strictEqual(r.company, 80000 + 180*350 - 30*1700);
});
test('추가지급 경계: 150건 = 0, 151건 = 1건 (max(0, 건수−150))', () => {
  const r150 = api._dwEatsCalcDriver([{date:'2026-11-16',orders:150}], 0, 150, cfg, 600000);
  assert.strictEqual(r150.over, 0); assert.strictEqual(r150.weeks[0].breakdown.length, 1);
  const r151 = api._dwEatsCalcDriver([{date:'2026-11-16',orders:151}], 0, 151, cfg, 600000);
  assert.strictEqual(r151.over, 1700);
});
test('주마다 따로: 추가지급은 주 건수 기준, 주별 쿠팡 지급(weekCp)으로 마진', () => {
  const days = [
    {date:'2026-11-16', orders:100}, {date:'2026-11-18', orders:100}, // 1주차 200건
    {date:'2026-11-23', orders:120},                                   // 2주차 120건
  ];
  const r = api._dwEatsCalcDriver(days, 0, 320, cfg, 1500000, {weekCp:{'2026-11-15':1000000,'2026-11-22':500000}});
  assert.strictEqual(r.weeks.length, 2);
  assert.strictEqual(r.weeks[0].margin, 90000); assert.strictEqual(r.weeks[1].margin, 45000);
  assert.strictEqual(r.over, 50*1700); // 2주차는 120건이라 추가지급 없음 (월 합 320건이어도)
  assert.strictEqual(r.gross, 1500000 - 135000 + 50*1700);
  assert.strictEqual(r.tax, Math.round(r.gross*0.033));
  assert.strictEqual(r.emp, Math.round(r.gross*0.008));
  assert.strictEqual(r.ind, Math.round(r.gross*0.0088));
  assert.strictEqual(r.net, r.gross - r.tax - r.emp - r.ind - r.bk);
});
test('주별 금액이 없으면 쿠팡 지급을 건수 비율로 나눠도 합은 같음', () => {
  const days = [{date:'2026-11-16', orders:200}, {date:'2026-11-23', orders:100}];
  const r = api._dwEatsCalcDriver(days, 0, 300, cfg, 900001);
  assert.strictEqual(r.weeks[0].cp + r.weeks[1].cp, 900001);
  assert.strictEqual(r.vat, r.weeks[0].vat + r.weeks[1].vat);
  assert.strictEqual(r.company, r.vat + r.coupang - r.gross);
});
test('부가세: 포함 금액만 주면 ÷1.1 공급가 기준', () => {
  const r = api._dwEatsCalcDriver([{date:'2026-06-17',orders:100}], 1840974, 100, D);
  assert.strictEqual(r.coupang, 1673613);
  assert.strictEqual(r.margin, Math.round(1673613*0.09));
});
test('세무 기장비: 건당 200원 / % / 0원', () => {
  const d=[{date:'2026-11-16',orders:100}];
  const rw = api._dwEatsCalcDriver(d, 0, 100, Object.assign({}, cfg, {bkVal:200}), 500000);
  assert.strictEqual(rw.bk, 100*200);
  assert.strictEqual(rw.net, rw.gross - rw.tax - rw.emp - rw.ind - 20000);
  const rp = api._dwEatsCalcDriver(d, 0, 100, Object.assign({}, cfg, {bkType:'pct',bkVal:2}), 500000);
  assert.strictEqual(rp.bk, Math.round(rp.gross*0.02));
  assert.strictEqual(api._dwEatsCalcDriver(d, 0, 100, cfg, 500000).bk, 0);
});
test('대리점 수수료: 금액(건당 원) / 퍼센트(세전 %) / 기본 0원, 회사 수입에 더함 (사용자 2026-12-07)', () => {
  const d=[{date:'2026-11-16',orders:100}];
  const r0 = api._dwEatsCalcDriver(d, 0, 100, cfg, 500000);
  assert.strictEqual(D.dfVal, 0);
  assert.strictEqual(r0.df, 0);
  const rw = api._dwEatsCalcDriver(d, 0, 100, Object.assign({}, cfg, {dfType:'won',dfVal:300}), 500000);
  assert.strictEqual(rw.df, 100*300);
  assert.strictEqual(rw.gross, r0.gross);
  assert.strictEqual(rw.net, r0.net - 30000);
  assert.strictEqual(rw.company, r0.company + 30000);
  const rp = api._dwEatsCalcDriver(d, 0, 100, Object.assign({}, cfg, {dfType:'pct',dfVal:3}), 500000);
  assert.strictEqual(rp.df, Math.round(rp.gross*0.03));
  assert.strictEqual(rp.net, rp.gross - rp.tax - rp.emp - rp.ind - rp.bk - rp.df);
  assert.strictEqual(api._dwDfTxt({dfType:'won',dfVal:300}, 100), '건당 300원 × 100건');
  assert.strictEqual(api._dwDfLabel({dfType:'pct',dfVal:3}), '세전의 3%');
});
test('기본 주 = 수~화', () => {
  assert.strictEqual(D.weekStart, 3);
  assert.strictEqual(api._dwEatsWeekKey('2026-06-17'), '2026-06-17');
  assert.strictEqual(api._dwEatsWeekKey('2026-06-23'), '2026-06-17');
  assert.strictEqual(api._dwEatsWeekLabel(3), '수~화');
  assert.strictEqual(api._dwEatsWeekMonth('2026-06-30'), '2026-06');
  assert.strictEqual(api._dwEatsWeekMonth('2026-07-01'), '2026-07');
});
test('이벤트는 추가지급과 별도로 더해지고 회사 마진에서 빠짐', () => {
  const days = [];
  for (let i = 0; i < 6; i++) days.push({date:'2026-11-'+(15+i), orders:30, rejected:0}); // 180건, 6일
  const c1 = Object.assign({}, cfg, {events:[{id:'b', type:'week', name:'주6일 170건', days:6, min:170, amt:50000},{id:'c', type:'manual', name:'친구 초대', amt:50000}]});
  const r = api._dwEatsCalcDriver(days, 0, 180, c1, 1000000, {manual:{c:1}});
  assert.strictEqual(r.over, 30*1700);
  assert.strictEqual(r.ev, 100000);
  assert.strictEqual(r.gross, 910000 + 30*1700 + 100000);
  assert.strictEqual(r.company, 100000 + 90000 - 30*1700 - 100000);
  const wk = r.evItems.filter(x => x.type==='week')[0];
  assert.strictEqual(wk.ok, true);
});

test('확정 기준(2026-12-04): 기본 이벤트 = 주6일+200건 10만, 친구 초대 200건 10만 (151건 1,700원은 이벤트 아님)', () => {
  const E = api._DW_EATS_EVENTS;
  assert.strictEqual(E.length, 2);
  assert.deepStrictEqual(E.map(e => [e.type, e.days||0, e.min||0, e.amt]), [['week',6,200,100000],['ref',0,200,100000]]); // 2026-12-08 친구 초대 = 초대 등록 방식
  assert.ok(!E.some(e => e.type === 'per'), '151건째 추가지급이 이벤트로 중복되면 안 됨');
});
test('확정 기준 예시: 주 6일 250건, 쿠팡 실지급 1,000,000원 + 친구 초대 1명(초대 등록)', () => {
  const days = [];
  for (let i = 0; i < 6; i++) days.push({date:'2026-11-'+(15+i), orders:i<5?42:40, rejected:0}); // 250건, 6일
  const c1 = Object.assign({}, cfg, {events: api._DW_EATS_EVENTS.map(e => e.type === 'ref' ? Object.assign({}, e, {pairs:[{by:'A', to:'B', d:'2026-11-16'}]}) : e)});
  const r = api._dwEatsCalcDriver(days, 0, 250, c1, 1000000, {manual:{}, rider:'A', wkCnt:{B:{'2026-11-11':250,'2026-11-12':250,'2026-11-13':250,'2026-11-14':250,'2026-11-15':250,'2026-11-16':250,'2026-11-17':250,'2026-11-18':250}}});
  assert.strictEqual(r.margin, 90000);
  assert.strictEqual(r.over, 100*1700);
  assert.strictEqual(r.ev, 200000);
  assert.strictEqual(r.gross, 910000 + 170000 + 200000);
  assert.strictEqual(r.vat, 100000);
  assert.strictEqual(r.company, 100000 + 90000 - 170000 - 200000);
});
