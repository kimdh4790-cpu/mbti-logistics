// DONWAY 이츠 정산 위쪽 요약 (사용자 2026-12-24): 쿠팡 총지급(부가세 포함)·쿠팡이 뗀 보험료·통장에 들어온 돈·기사 금액(세금 떼기 전)·뗀 세금·보낸 돈(세금 뗀 뒤)·회사 마진
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');

const src = fs.readFileSync(path.join(__dirname, '..', 'donway-pages', 'index.html'), 'utf8');
const cut = (a, b) => src.slice(src.indexOf(a), src.indexOf(b));
const api = new Function(cut('function _cpBankCo(', '// 이츠 정산 위쪽 요약') + cut('function _cpSumCalc(', 'function _cpSumCard(') + '\nreturn {_cpBankCo,_cpSumCalc};')();

// 12.16 주: [이름, ①총 정산금액, 사업주 고용, 기사 고용, 사업주 산재, 기사 산재, 시간제, 익일로 보낸 돈, 주 지급, 추가지급, 이벤트[[type,amt]...], 주급 기사 세금[3.3,0.8,0.88]]
const D = [
  ['김정수', 1912637, 12270, 12270, 13490, 13490, 0, 0, 2403357, 588200, [['att', 50000], ['dow', 30000]], [83467, 20235, 22258]],
  ['최근우', 1193484, 10640, 10640, 8420, 8420, 0, 0, 1490449, 333200, [['att', 50000], ['dow', 30000]], [51763, 12549, 13803]],
  ['최충연', 747651, 20, 20, 5280, 5280, 0, 710418, 229378, 102000, [['att', 50000], ['ref', 100000]], null],
  ['이도현', 709570, 0, 0, 5010, 5010, 0, 674232, 229931, 102000, [['att', 50000], ['ref', 100000]], null],
  ['류근복', 671167, 0, 0, 4730, 4730, 15983, 622556, 58664, 61200, [['att', 10000]], null],
  ['이창현', 667680, 0, 0, 4720, 4720, 17626, 617682, 24382, 5100, [['att', 10000], ['dow', 20000]], null],
  ['최정후', 622231, 10640, 10640, 4390, 4390, 0, 590768, 0, 0, [], null],
  ['서민성', 529059, 10640, 10640, 3740, 3740, 0, 502710, 0, 0, [], null],
  ['신우철', 224251, 10640, 10640, 1580, 1580, 0, 213082, 0, 0, [], null],
  ['정교현', 102267, 0, 0, 720, 720, 0, 105271, 0, 0, [], null],
  ['윤동진', 63499, 0, 0, 450, 450, 0, 0, 59919, 0, [], [2081, 504, 555]],
  ['김준영', 54080, 0, 0, 380, 380, 0, 51386, 0, 0, [], null],
];
const WK = '2026-12-16';
const R = D.map(x => {
  const ev = x[10].reduce((s, e) => s + e[1], 0), tx = x[11];
  const r = { name: x[0], orders: 10, coupang: x[1], dpSum: x[7], pay: x[8], net: x[7] + x[8], over: x[9], ev,
    evItems: x[10].map(e => ({ type: e[0], ok: true, amt: e[1], name: e[0] })).concat([{ type: 'dow', ok: false, amt: 0, name: 'x' }]),
    weekDetail: { [WK]: [{ k: '①과세 항목', v: x[1] }, { k: '②사업주부담 고용보험', v: -x[2] }, { k: '③기사부담 고용보험', v: -x[3] }, { k: '④사업주부담 산재보험', v: -x[4] }, { k: '⑤기사부담 산재보험', v: -x[5] }, { k: '⑥시간제보험', v: -x[6] }] } };
  if (tx) { r.tax33 = tx[0]; r.taxEmp = tx[1]; r.taxWork = tx[2]; r.preTax = x[8] + tx[0] + tx[1] + tx[2]; }
  else { const g = Math.round((x[7] + x[8]) / 0.9502), t = Math.round(g * 0.033), e = Math.round(g * 0.008); r.ds = { whP: { t, e, i: g - (x[7] + x[8]) - t - e, x: 0 } }; r.preTax = g; }
  return r;
});
const BANK = [{ akey: 'cpeTax|' + WK, amount: 8164557 }];

test('12.16 주 요약: 총지급 8,413,686 = 통장 8,164,557 + 쿠팡 보험료 249,129, 회사 마진 −419,628', () => {
  const BK = api._cpBankCo(R, [WK], BANK), S = api._cpSumCalc(R, [WK], BK, 151230);
  assert.strictEqual(S.ins, 249129);
  assert.deepStrictEqual(S.cpI, { coE: 54850, drE: 54850, coI: 52910, drI: 52910, hr: 33609, retro: 0 });
  assert.strictEqual(S.tot, 8413686);
  assert.strictEqual(S.one, 7497576);
  assert.strictEqual(S.mg, 151230);
  assert.strictEqual(S.vat, 764880);
  assert.strictEqual(S.sent, 8584185);
  assert.strictEqual(S.dp, 4088105);
  assert.strictEqual(S.wp, 4496080);
  assert.strictEqual(S.co, -419628);
  // 세금 떼기 전 − 뗀 세금 = 보낸 돈, 배달비 + 프로모션 = 세금 떼기 전
  assert.strictEqual(S.gross - S.whT, S.sent);
  assert.strictEqual(S.wh.t + S.wh.e + S.wh.i + S.wh.x, S.whT);
  assert.strictEqual(S.base + S.promo, S.gross);
  assert.strictEqual(S.over, 1191700);
  assert.strictEqual(S.promo, 1691700);
  assert.deepStrictEqual(S.evG, [{ k: '출근 이벤트', v: 220000 }, { k: '주말 이벤트', v: 80000 }, { k: '친구 초대', v: 200000 }]);
  assert.deepStrictEqual(S.noDet, []);
});

test('관리비를 아직 못 읽었어도(주 파일 다시 안 올림) 총지급에서 거꾸로 구함', () => {
  const BK = api._cpBankCo(R, [WK], BANK), S = api._cpSumCalc(R, [WK], BK, 0);
  assert.strictEqual(S.mg, 151230);
  assert.strictEqual(S.vat, 764880);
});

test('받는 돈 파일이 없으면 총지급·마진은 비우고 나머지는 그대로, 주 파일 없는 기사는 따로 알림', () => {
  const R2 = R.map(r => r.name === '윤동진' ? Object.assign({}, r, { weekDetail: {} }) : r);
  const BK = api._cpBankCo(R2, [WK], []), S = api._cpSumCalc(R2, [WK], BK, 0);
  assert.strictEqual(S.tot, null);
  assert.strictEqual(S.co, null);
  assert.strictEqual(S.sent, 8584185);
  assert.strictEqual(S.ins, 249129 - 900);
  assert.deepStrictEqual(S.noDet, ['윤동진']);
});
