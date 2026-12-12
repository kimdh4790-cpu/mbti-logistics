// DONWAY AI정산 — 누리 전용 캠프×시간대 미계약 단가 (사용자 2026-12-12)
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const src = fs.readFileSync(path.join(__dirname, '..', 'donway-pages', 'index.html'), 'utf8');
const body = src.slice(src.indexOf('function _nuriNocontW2(x){'), src.indexOf('// ★ 누리 전용: 기사들의 서브 아이디'));
const mk = (RPRICE) => new Function('window', 'RPRICE', body + '\nreturn {unit:_nocontUnitOf,cs:_NOCONT_CS,main:_nuriMainCS};')({}, RPRICE);
const sh = (d, n) => [{ route: '1A', cnt: d + n, shift: { 주간: { cnt: d, ret: 0 }, 심야: { cnt: n, ret: 0 } } }];

test('캠프×시간대 단가 우선, 없으면 주간/야간 기본', () => {
  const f = mk({ nocont_w1: 765, nocont_w2: 700 });
  f.cs['부산5|심야'] = 900;
  const a = { campFromRows: true, camp: '부산5', routeDetails: sh(0, 100), campShiftCnt: { '부산5|심야': 100 } };
  assert.strictEqual(f.unit(a), 900);
  const b = { campFromRows: true, camp: '창원1', routeDetails: sh(100, 0), campShiftCnt: { '창원1|주간': 100 } };
  assert.strictEqual(f.unit(b), 700);
  const c = { campFromRows: true, camp: '부산1', routeDetails: sh(10, 50), campShiftCnt: { '부산1|주간': 10, '부산5|심야': 50 } };
  assert.strictEqual(f.main(c), '부산5|심야');
  assert.strictEqual(f.unit(c), 900);
});
test('다른 업체는 예전 그대로', () => {
  const f = mk({ nocont_w1: 765, nocont_w2: 700 });
  f.cs['부산1|주간'] = 999;
  assert.strictEqual(f.unit({ camp: '부산1' }), 700);
  assert.strictEqual(f.unit({ camp: '진주M' }), 765);
});
