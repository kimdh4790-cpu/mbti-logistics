// DONWAY AI정산 — 누리 전용 미계약건 단가: 캠프 이름이 아니라 기사 시간대(주간→W2, 심야→W1) (사용자 2026-12-12)
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const src = fs.readFileSync(path.join(__dirname, '..', 'donway-pages', 'index.html'), 'utf8');
const body = src.slice(src.indexOf('function _nuriNocontW2(x){'), src.indexOf('// 인센 계산용 건수'));
const f = new Function(body + '\nreturn {w2:_nuriNocontW2,of:_nocontIsW2Of};')();
const sh = (d, n) => [{ route: '1A', cnt: d + n, shift: { 주간: { cnt: d, ret: 0 }, 심야: { cnt: n, ret: 0 } } }];

test('누리: 부산5 심야 기사는 W1(야간), 창원1·청주1 주간 기사는 W2(주간)', () => {
  assert.strictEqual(f.of({ campFromRows: true, camp: '부산5', routeDetails: sh(0, 11053) }), false);
  assert.strictEqual(f.of({ campFromRows: true, camp: '창원1', routeDetails: sh(9333, 0) }), true);
  assert.strictEqual(f.of({ campFromRows: true, camp: '청주1', routeDetails: sh(6156, 0) }), true);
  assert.strictEqual(f.of({ campFromRows: true, camp: '제주1', routeDetails: sh(0, 500) }), false);
  assert.strictEqual(f.w2({ rowCampCnt: { 부산1: 1 }, routeDetails: sh(3905, 159) }), true);
});
test('다른 업체·시간대 기록 없음은 예전처럼 부산이면 W2', () => {
  assert.strictEqual(f.of({ camp: '부산1', routeDetails: sh(0, 100) }), true);
  assert.strictEqual(f.of({ camp: '진주M', routeDetails: sh(100, 0) }), false);
  assert.strictEqual(f.of({ campFromRows: true, camp: '부산5', routeDetails: [{ route: '1A', cnt: 5 }] }), true);
  assert.strictEqual(f.w2({ camp: '대구2' }), null);
});
