// DONWAY 쿠팡이츠 — 입사부터 지금까지(전체 기간)·주별 요약 (사용자 2026-12-26 "1.실시간 금일 2.주 데이터 3.입사부터 지금까지")
//  달 문서(엑셀 주문 수 dailyRecords + 수집 거절·취소·실적 cpRej)를 기사별로 더함. 값 = [총 건수, 실적, 거절, 취소, 거절 자료 있는 날, 일수]
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');

const src = fs.readFileSync(path.join(__dirname, '..', 'donway-pages', 'index.html'), 'utf8');
const cut = (a, b) => src.slice(src.indexOf(a), src.indexOf(b, src.indexOf(a)));
const code = cut('function _cpRjGet(', '\n') + '\n' + cut('function _cpWkOf(', '\n') + '\n'
  + cut('function _cpSumBuild(', '// 달 문서를 전부 읽어');
const api = new Function('_bmAddDays', code + '\nreturn {_cpSumBuild,_cpSumAcc,_cpSumAdd};')(
  (d, n) => new Date(Date.parse(d) + n * 864e5).toISOString().slice(0, 10));

const M = {
  '2026-11': {drivers: [{name: '홍길동1234', dailyRecords: {'2026-11-28': {orders: 30, rejected: 0}}}], cpRej: {}},
  '2026-12': {
    drivers: [
      {name: '홍길동1234', dailyRecords: {'2026-12-23': {orders: 29}, '2026-12-24': {orders: 21}}},
      {name: '김철수5678', dailyRecords: {'2026-12-23': {orders: 10}}},
    ],
    cpRej: {
      '2026-12-23': {'홍길동': [2, 1, 26.4, 0, 0, 0], '홍길동1234': [2, 1, 26.4, 0, 0, 0], '김철수': [0, 0, 9, 0, 0, 0]},
      // 12.24: 수집이 끊겨 거절 자료 없음 (엑셀만)
      '2026-12-25': {'홍길동': [1, 0, 18, 0, 0, 0], '홍길동1234': [1, 0, 18, 0, 0, 0], '새기사': [0, 0, 5, 0, 0, 0]}, // 엑셀 전: 수집 값만
      '2026-12-26': {'홍길동': [3, 0, 9, 0, 0, 0]},                                                                  // 오늘: 빼 둠
    },
  },
};

test('기사별 전체 합계: 엑셀 주문 수 + 수집 거절·실적, 같은 사람 두 키는 한 번만, 오늘은 제외', () => {
  const S = api._cpSumBuild(M, '2026-12-26');
  assert.strictEqual(S.from, '2026-11-28'); assert.strictEqual(S.to, '2026-12-25');
  const h = S.p['홍길동1234'];
  assert.deepStrictEqual(h.t, [98, 95.4, 3, 1, 2, 4]); // 30+29+21+18 건, 실적 30+26.4+21+18, 거절 2+1, 자료 있는 날 2(12.23·12.25), 4일
  assert.strictEqual(h.f, '2026-11-28');
  assert.strictEqual(S.p['홍길동'], undefined);         // 이름만 있는 키는 같은 사람으로 합쳐짐
  assert.deepStrictEqual(S.p['김철수5678'].t, [10, 9, 0, 0, 1, 1]);
  assert.deepStrictEqual(S.p['새기사'].t, [5, 5, 0, 0, 1, 1]);
});
test('주(수~화)·달별로도 쌓임', () => {
  const h = api._cpSumBuild(M, '2026-12-26').p['홍길동1234'];
  assert.deepStrictEqual(h.w['2026-12-23'], [68, 65.4, 3, 1, 2, 3]);
  assert.deepStrictEqual(h.w['2026-11-25'], [30, 30, 0, 0, 0, 1]);
  assert.deepStrictEqual(h.m['2026-12'], [68, 65.4, 3, 1, 2, 3]);
});
test('수락률: 거절 자료가 하루도 없으면 미입력, 있으면 실적 ÷ (실적 + 거절)', () => {
  assert.strictEqual(api._cpSumAcc([30, 30, 0, 0, 0, 1]), null);
  assert.strictEqual(api._cpSumAcc([10, 9, 1, 0, 1, 1]), 90);
  assert.strictEqual(api._cpSumAcc([10, 9, 0, 0, 1, 1]), 100);
  assert.deepStrictEqual(api._cpSumAdd([1, 1.1, 0, 0, 1, 1], [2, 2.2, 1, 0, 0, 1]), [3, 3.3, 1, 0, 1, 2]);
});
