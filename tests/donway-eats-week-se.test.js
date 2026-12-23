// 쿠팡이츠: 주 정산 파일이 있으면 그 파일의 '정산 예정금액'이 기사 기본 지급 (사용자 2026-12-17 "기사지급이 897815지?")
//  최충연 12.09~12.15: 총 정산금액 931,995 − 회사·기사 고용 10,640×2 − 회사·기사 산재 6,450×2 = 정산 예정금액 897,815
//  익일로 이미 885,580원 지급 → 더 나간 만큼 주 정산 추가분(추가지급 192,100 + 이벤트 230,000)에서 뺌
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const src = fs.readFileSync(path.join(__dirname, '..', 'donway-pages', 'index.html'), 'utf8');
const fn = (name) => { const i = src.indexOf('function ' + name + '('); assert.ok(i > 0, name); let d = 0, j = src.indexOf('{', i); for (let k = j; k < src.length; k++) { if (src[k] === '{') d++; else if (src[k] === '}') { d--; if (!d) return src.slice(i, k + 1); } } };
const api = new Function('var window={};' + ['_dpEatsSplit', '_cpCi', '_dwBk', '_dwDf', '_cpWeekSeMap', '_cpSeIns'].map(fn).join('\n') + "\nvar _CP_SE_INS_DEF='on';return {split:_dpEatsSplit,seMap:_cpWeekSeMap,seIns:_cpSeIns,win:window};")();
const D = ['2026-12-09', '2026-12-10', '2026-12-11', '2026-12-12', '2026-12-13', '2026-12-14', '2026-12-15'];
const PAID = [182456, 136220, 152044, 133093, 102950, 30164, 148653]; // 익일 지급 합 885,580
const N = [49, 36, 44, 38, 36, 13, 47];
const RP = [192018, 143359, 160013, 140069, 108346, 31745, 156445]; // 하루치 정산 예정금액 합 931,995
const C = (seIns) => ({ taxRate: 0.033, empRate: 0.008, indRate: 0.0088, bkType: 'won', bkVal: 0, dfType: 'won', dfVal: 0, seIns });
const R = (seW, base) => ({ name: '최충연8448', orders: 263, base, preTax: base + 422100, over: 192100, ev: 230000, seW,
  days: D.map((d, i) => ({ date: d, orders: N[i], rp: RP[i] })), dp: D.map((d, i) => ({ date: d, amt: PAID[i], paid: d })) });

test('자료 확인: 하루치 합 931,995 · 익일 지급 합 885,580', () => {
  assert.strictEqual(RP.reduce((a, b) => a + b, 0), 931995);
  assert.strictEqual(PAID.reduce((a, b) => a + b, 0), 885580);
});
test('주 정산 파일 기준 + 고용·산재 또 안 뗌(off): 주 지급 383,687원', () => {
  const r = api.split(R(1, 897815), C('off'));
  assert.strictEqual(r.ds.g, 422100);
  assert.strictEqual(r.ds.tax + r.ds.emp + r.ds.ind, 13929 + 3377 + 3714); // 추가분 공제는 그대로
  assert.strictEqual(r.ds.back, 885580 - (897815 - 29628));
  assert.strictEqual(r.ds.net, 383687);
  assert.strictEqual(r.pay, 383687);
});
test('주 정산 파일 기준 + 0.8%·0.88% 계속 뗌(on): 주 지급 368,603원', () => {
  const r = api.split(R(1, 897815), C('on'));
  assert.strictEqual(r.ds.net, 368603);
});
test('주 정산 파일이 없는 주(예전 방식)는 그대로: 401,080원, 더 나간 금액은 참고만', () => {
  const r = api.split(R(0, 925575), C('on'));
  assert.strictEqual(r.ds.back, 0);
  assert.strictEqual(r.ds.net, 401080);
  assert.strictEqual(r.ds.diff, 6099);
});
test('더 나간 금액이 추가분보다 크면 0원까지만 뺌', () => {
  const x = R(1, 897815); x.over = 0; x.ev = 10000; x.preTax = 907815;
  const r = api.split(x, C('off'));
  assert.strictEqual(r.ds.net, 0);
  assert.ok(r.ds.back > 0 && r.ds.back < r.ds.diff);
});
test("예전에 올린 주 파일: 종합 시트 구성의 '정산 예정금액' 칸을 읽음 (거점 한 곳인 기사만)", () => {
  const det = { '2026-12-09': [{ k: '총 정산예정 금액', v: 991014 }, { k: '정산금액', v: 947450 }, { k: '정산 예정금액', v: 897815 }, { k: '라이더별 실지급액', v: 897597 }] };
  assert.strictEqual(api.seMap({ name: 'a', weekDetail: det })['2026-12-09'], 897815);
  assert.strictEqual(api.seMap({ name: 'a', weekDetail: det, weekPayHub: { h1: {}, h2: {} } })['2026-12-09'], undefined);
  assert.strictEqual(api.seMap({ name: 'a', weekDetail: det, weekSe: { '2026-12-09': 900000 } })['2026-12-09'], 900000);
});
// 주급 기사(익일 정산 안 함)도 같은 기준
const a0 = src.indexOf('var _DW_EATS_DEFAULT='), b0 = src.indexOf('// ── 정산 방식 설정 모달 ──');
const calc = new Function('var window={};var _CU={companyName:"모이담"};var _COMPANY_CFG=null;' + src.slice(a0, b0) + '\nreturn {d:_DW_EATS_DEFAULT,calc:_dwEatsCalcDriver};')();
const days = D.map((d, i) => ({ date: d, orders: N[i], amount: 0, rejected: 0 }));
const cfg = (seIns) => Object.assign({}, calc.d, { weekStart: 3, events: [], evSets: [], noFeeFrom: '2026-12-09', nfPct: 0, marginVal: 0, taxRate: 0.033, empRate: 0.008, indRate: 0.0088, overMin: 150, overAmt: 1700, seIns });
const run = (seIns, se) => calc.calc(days, 0, 263, cfg(seIns), 947451, { manual: {}, rider: '최충연8448', weekCp: { '2026-12-09': 947451 }, weekRp: { '2026-12-09': 897815 }, weekSe: se ? { '2026-12-09': 1 } : {} });
test('계산: 기본 지급 897,815 + 151건째부터 113건 × 1,700', () => {
  const r = run('on', true);
  assert.strictEqual(r.base, 897815);
  assert.strictEqual(r.over, 192100);
  assert.strictEqual(r.seW, 1);
  assert.strictEqual(r.emp, Math.round((897815 + 192100) * 0.008));
});
test('계산(off): 고용·산재는 추가지급 몫에만, 원천징수는 전체', () => {
  const r = run('off', true);
  assert.strictEqual(r.tax, Math.round((897815 + 192100) * 0.033));
  assert.strictEqual(r.emp, Math.round(192100 * 0.008));
  assert.strictEqual(r.ind, Math.round(192100 * 0.0088));
});
test('계산(off)이라도 주 정산 파일 기준이 아닌 주는 전체에 고용·산재', () => {
  const r = run('off', false);
  assert.strictEqual(r.emp, Math.round((897815 + 192100) * 0.008));
});

// 2026-12-23: 12.16~12.22 주 파일 — 정교현 오배달 차감 9,210원, 류근복 시간제보험 15,983원, 수영중앙 관리비 151,230원
const api2 = new Function('var window={_ddHubs:["수영중앙","동래중앙"]};' + ['_cpWkCuts', '_cpMgmtSum', '_cpHubName'].map(fn).join('\n') + '\nreturn {cuts:_cpWkCuts,mg:_cpMgmtSum,win:window};')();
test('주 정산 파일의 차감·시간제보험은 정산서 줄로 (주 파일 기준 주만)', () => {
  const det = { '2026-12-16': [{ k: '정산금액', v: 111477 }, { k: '차감내역', v: -9210 }, { k: '⑥시간제보험', v: 0 }, { k: '정산 예정금액', v: 100827 }] };
  assert.deepStrictEqual(api2.cuts({ week: '2026-12-16', seW: 1 }, det), [{ k: '쿠팡 차감 (오배달 등)', v: 9210 }]);
  assert.deepStrictEqual(api2.cuts({ week: '2026-12-16' }, det), []); // 주 파일 기준이 아닌 주는 기본 지급에 안 빠져 있으니 줄도 없음
  assert.deepStrictEqual(api2.cuts({ week: '2026-12-16', seW: 1 }, { '2026-12-16': [{ k: '⑥시간제보험', v: -15983 }] }), [{ k: '시간제보험', v: 15983 }]);
});
test('쿠팡 관리비는 보이는 주·고른 거점만 회사 수입에 더함', () => {
  api2.win._cpMgmt = { '수영중앙': { '2026-12-16': 151230, '2026-12-09': 1000 }, '동래중앙(Z)': { '2026-12-16': 0 } };
  const rows = [{ weeks: [{ week: '2026-12-16' }] }];
  assert.strictEqual(api2.mg(rows), 151230);
  api2.win._dlvHub = '동래중앙';
  assert.strictEqual(api2.mg(rows), 0);
  api2.win._dlvHub = '수영중앙';
  assert.strictEqual(api2.mg(rows), 151230);
});
