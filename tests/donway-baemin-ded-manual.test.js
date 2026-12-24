// DONWAY 배민 정산서 — 공제 직접 입력(원천징수·고용·산재·소득세) + 소득세 % 설정 (사용자 2026-12-24, 배민 대리점 요청)
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');

const src = fs.readFileSync(path.join(__dirname, '..', 'donway-pages', 'index.html'), 'utf8');
const cut = (a, b) => { const i = src.indexOf(a), j = src.indexOf(b, i); if (i < 0 || j < 0) throw new Error('not found ' + a); return src.slice(i, j); };
const code = cut('var _BS_DEF=', 'function _bsMatch(')
  + cut('function _bsDedRows(', '// 공제 직접 입력 저장')
  + 'function esc(s){return String(s);}';
const api = new Function('window', code + '\nreturn {_BS_DEF,_bsC,_bsCalc,_bsDed,_bsDedRows};')({});
const rd = { name: '테스트', userId: 't1', days: { '2026-12-16': { done: 326, cancel: 2, fee: 1202170, fb: {} } } };
const R = (a, b) => a + '=' + b + ';';

test('소득세 기본 0%: 금액 0, 기사용 줄 없음, 실지급 그대로', () => {
  const c = api._bsC(), r = api._bsCalc(rd, { done: 330, rej: 10 }, c);
  assert.strictEqual(api._BS_DEF.it2, 0);
  assert.strictEqual(r.it2, 0);
  assert.strictEqual(r.net, r.gross - r.inc - r.emp - r.ind);
  assert.ok(!/소득세/.test(api._bsDedRows(r, R)));
  assert.strictEqual(r.dm, undefined);
});
test('소득세 2% 설정: 세전의 2%를 빼고 줄에 2%로 표시', () => {
  const c = Object.assign(api._bsC(), { it2: 2 }), r = api._bsCalc(rd, { done: 330, rej: 10 }, c);
  assert.strictEqual(r.it2, Math.round(r.gross * 0.02));
  assert.strictEqual(r.net, r.gross - r.inc - r.emp - r.ind - r.it2);
  assert.ok(api._bsDedRows(r, R).includes('소득세 (2%)=−' + r.it2.toLocaleString() + '원'));
});
test('직접 입력: 넣은 항목만 그 금액, 나머지는 자동. 0도 직접 입력', () => {
  const c = api._bsC(), r = api._bsCalc(rd, { done: 330, rej: 10 }, c), auto = { inc: r.inc, emp: r.emp, ind: r.ind };
  r.dedMan = { inc: 40000, emp: 0, it2: 29340 }; api._bsDed(r, c);
  assert.deepStrictEqual([r.inc, r.emp, r.ind, r.it2], [40000, 0, auto.ind, 29340]);
  assert.deepStrictEqual(r.dm, { inc: 1, emp: 1, it2: 1 });
  assert.strictEqual(r.net, r.gross - 40000 - 0 - auto.ind - 29340);
  assert.strictEqual(r.a_inc, auto.inc); // 자동 금액은 칸의 안내 숫자로 남김
  const h = api._bsDedRows(r, R);
  assert.ok(h.includes('원천징수 (직접 입력)=−40,000원'));
  assert.ok(h.includes('고용보험 (직접 입력)=−0원'));
  assert.ok(h.includes('산재보험 (0.88%)'));
  assert.ok(h.includes('소득세 (직접 입력)=−29,340원'));
  assert.ok(!/원천징수 \(3\.3%\)/.test(h)); // 글자와 실제 금액이 다르면 안 됨
});
test('직접 입력을 지우면 자동으로 돌아감', () => {
  const c = api._bsC(), r = api._bsCalc(rd, null, c), inc = r.inc, net = r.net;
  r.dedMan = { inc: 1 }; api._bsDed(r, c); assert.strictEqual(r.inc, 1);
  delete r.dedMan; api._bsDed(r, c);
  assert.strictEqual(r.inc, inc); assert.strictEqual(r.net, net); assert.strictEqual(r.dm, undefined);
});
test('비율 직접 입력(대리점 정정 2026-12-24 저녁): 적은 %로 계산하고 그 %가 그대로 보임', () => {
  const c = api._bsC(), r = api._bsCalc(rd, { done: 330, rej: 10 }, c), auto = { emp: r.emp, ind: r.ind };
  r.dedMan = { incP: 5, it2P: 2 }; api._bsDed(r, c);
  assert.strictEqual(r.inc, Math.round(r.gross * 0.05));
  assert.strictEqual(r.it2, Math.round(r.gross * 0.02));
  assert.deepStrictEqual([r.emp, r.ind], [auto.emp, auto.ind]);
  assert.deepStrictEqual(r.pc, { inc: 5, it2: 2 });
  assert.strictEqual(r.net, r.gross - r.inc - r.emp - r.ind - r.it2);
  const h = api._bsDedRows(r, R);
  assert.ok(h.includes('원천징수 (5%)=−' + r.inc.toLocaleString() + '원'));
  assert.ok(h.includes('고용보험 (0.8%)') && h.includes('소득세 (2%)'));
  assert.ok(!/3\.3%/.test(h));
});
test('비율 0%도 직접 입력, 비율이 금액 값보다 우선', () => {
  const c = api._bsC(), r = api._bsCalc(rd, null, c);
  r.dedMan = { empP: 0, inc: 40000, incP: 3 }; api._bsDed(r, c);
  assert.strictEqual(r.emp, 0);
  assert.strictEqual(r.inc, Math.round(r.gross * 0.03));
  assert.strictEqual(r.dm, undefined);
  assert.ok(api._bsDedRows(r, R).includes('고용보험 (0%)=−0원'));
});
test('대리점 정산서: 네 줄 모두 괄호 안 % 칸, 비운 칸은 설정 %를 안내, 금액은 오른쪽에 그대로', () => {
  const c = api._bsC(), r = api._bsCalc(rd, null, c); r.key = "k'1";
  r.dedMan = { incP: 5 }; api._bsDed(r, c);
  const h = api._bsDedRows(r, R, true);
  assert.strictEqual((h.match(/_bsDedEdit\(/g) || []).length, 4);
  assert.ok(h.includes('value="5" placeholder="3.3"'));
  assert.ok(h.includes('value="" placeholder="0.8"'));
  assert.ok(h.includes("_bsDedEdit('k\\'1','it2'"));
  assert.ok(h.includes('=−' + r.inc.toLocaleString() + '원'));
});
test('예전에 보낸 정산서(소득세 값 없음)는 그대로', () => {
  const h = api._bsDedRows({ inc: 100, emp: 10, ind: 5, rates: { wh: 3.3, emp: 0.8, ind: 0.88 } }, R);
  assert.ok(h.includes('원천징수 (3.3%)=−100원') && !/소득세/.test(h));
});
