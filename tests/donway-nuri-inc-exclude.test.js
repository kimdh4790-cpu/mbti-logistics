// DONWAY AI정산 — 누리 전용 인센 제외(부산1·부산5·창원1 주간, 제주1 심야) (사용자 2026-12-12)
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const src = fs.readFileSync(path.join(__dirname, '..', 'donway-pages', 'index.html'), 'utf8');
const body = src.slice(src.indexOf('var _NURI_INC_EXCLUDE='), src.indexOf('function _getIncSetting(driver,route){'));
const f = new Function(body + '\nreturn {ex:_nuriIncExcluded,cnt:_incCntOf};')();
const NURI = '주식회사 누리로직스';

test('누리: 정해진 캠프·시간대만 제외', () => {
  assert.strictEqual(f.ex(NURI, '부산1', '주간'), true);
  assert.strictEqual(f.ex(NURI, '부산5', '주간'), true);
  assert.strictEqual(f.ex(NURI, '창원1', '주간'), true);
  assert.strictEqual(f.ex(NURI, '제주1', '심야'), true);
  assert.strictEqual(f.ex(NURI, '부산5', '심야'), false);
  assert.strictEqual(f.ex(NURI, '창원1', '심야'), false);
  assert.strictEqual(f.ex(NURI, '울산2', '심야'), false);
  assert.strictEqual(f.ex(NURI, '청주1', '주간'), false);
  assert.strictEqual(f.ex(NURI, '부산1캠프', '주간'), true);
});
test('다른 업체 엑셀은 절대 제외 안 함', () => {
  assert.strictEqual(f.ex('유한회사 엠비티아이', '부산1', '주간'), false);
  assert.strictEqual(f.ex('', '제주1', '심야'), false);
  assert.strictEqual(f.ex(undefined, '부산5', '주간'), false);
});
test('인센 건수 = 배송건수 − 제외 건수', () => {
  assert.strictEqual(f.cnt({ cnt: 100 }), 100);
  assert.strictEqual(f.cnt({ cnt: 100, incExCnt: 40 }), 60);
  assert.strictEqual(f.cnt({ cnt: 10, incExCnt: 40 }), 0);
});

const g = new Function(body + '\nreturn {sh:_nuriShiftNote,split:_nuriIncSplitNote};')();
test('주간/심야 나눠 보이기 (누리 데이터만)', () => {
  const rd = { route: '302C', cnt: 500, shift: { 주간: { cnt: 200, ret: 3, ex: 0 }, 심야: { cnt: 300, ret: 0, ex: 300 } } };
  assert.strictEqual(g.sh(rd), '주간 200건·반품 3 / 심야 300건 (인센 제외)');
  assert.strictEqual(g.split([rd]), '주간 인센 200건 · 심야 인센 0건 · 인센 제외 300건');
  assert.strictEqual(g.sh({ route: '320C', cnt: 10 }), '');
  assert.strictEqual(g.split([{ route: '320C', cnt: 10 }]), '');
});

const sb = src.slice(src.indexOf("var _settle_shift='all';"), src.indexOf('function filterSettleShift('));
const has = new Function(sb + '\nreturn _settleHasShift;')();
test('정산서 관리 주간/심야 버튼 필터', () => {
  const x = { routeDetails: [{ route: '302C', shift: { 주간: { cnt: 5, ret: 0 }, 심야: { cnt: 0, ret: 0 } } }] };
  assert.strictEqual(has(x, '주간'), true);
  assert.strictEqual(has(x, '심야'), false);
  assert.strictEqual(has({ routeDetails: [{ route: '320C', cnt: 3 }] }, '주간'), false);
});
