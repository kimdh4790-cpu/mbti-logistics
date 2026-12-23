// DONWAY 이츠 — 회사 수입 = 통장 기준 (사용자 2026-12-24 "회사마진도 정해 어떻게 계산할지", "그래")
//  쿠팡에서 통장에 들어온 돈(주 정산 파일 '총 실지급액') − 기사에게 보낸 돈(익일 + 주). 통장 관리 주 정산 요약과 같은 숫자
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');

const src = fs.readFileSync(path.join(__dirname, '..', 'donway-pages', 'index.html'), 'utf8');
const a = src.indexOf('function _cpBankCo('), b = src.indexOf('function _cpHtml(');
const _cpBankCo = new Function(src.slice(a, b) + '\nreturn _cpBankCo;')();

// 12.16 주 사용자 화면 금액: [이름, 익일로 보낸 돈, 주 지급, 쿠팡 지급]
const R = [['김정수', 0, 2403357, 1912637], ['최근우', 0, 1490449, 1193485], ['최충연', 710418, 229378, 747653], ['이도현', 674232, 229931, 709571],
  ['류근복', 622556, 58664, 671166], ['이창현', 617682, 24382, 667681], ['최정후', 590768, 0, 622232], ['서민성', 502710, 0, 529059],
  ['신우철', 213082, 0, 224251], ['정교현', 105271, 0, 111478], ['윤동진', 0, 59919, 63499], ['김준영', 51386, 0, 54080]]
  .map(x => ({ name: x[0], dpSum: x[1], pay: x[2], net: x[1] + x[2], coupang: x[3] }));
const BANK = [{ akey: 'cpeTax|2026-12-16', amount: 8164557 }, { akey: 'cpeTax|2026-12-09', amount: 1 }];

test('12.16 주: 들어온 돈 8,164,557 − 보낸 돈 8,584,185 = −419,628', () => {
  const k = _cpBankCo(R, ['2026-12-16'], BANK);
  assert.strictEqual(k.rcv, 8164557);
  assert.strictEqual(k.sent, 8584185);
  assert.strictEqual(k.co, -419628);
  // 기사별 = 들어온 돈을 쿠팡 지급 비율로 나눈 몫 − 보낸 돈, 합계는 전체와 같음(끝수 몇 원 안)
  const sum = R.reduce((s, r) => s + k.of(r), 0);
  assert.ok(Math.abs(sum - k.co) <= R.length);
  assert.ok(k.of(R[0]) < 0);
});

test('주 정산 파일(받는 돈)이 아직 없는 주가 있으면 회사 수입은 비움, 보낸 돈은 그대로', () => {
  const k = _cpBankCo(R, ['2026-12-16', '2026-12-23'], BANK);
  assert.strictEqual(k.co, null);
  assert.strictEqual(k.rcv, null);
  assert.deepStrictEqual(k.miss, ['2026-12-23']);
  assert.strictEqual(k.sent, 8584185);
  assert.strictEqual(k.of(R[0]), null);
});

test('주급 기사는 pay가 없으면 실지급(net)을 보낸 돈으로', () => {
  const k = _cpBankCo([{ name: 'a', net: 100, coupang: 50 }], ['2026-12-16'], [{ akey: 'cpeTax|2026-12-16', amount: 130 }]);
  assert.strictEqual(k.sent, 100);
  assert.strictEqual(k.co, 30);
});
