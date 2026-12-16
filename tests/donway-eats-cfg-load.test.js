// 쿠팡이츠 정산: 대리점 로그인은 _COMPANY_CFG가 비어 있어, 정산 화면이 서버 설정(친구 초대 등록 포함)을 먼저 읽어야 함 (2026-12-17)
//  증상: '초대 등록'은 "이미 등록된 초대예요"인데 정산서 이벤트 4는 '해당 없음', 새로고침하면 등록이 안 보임
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const src = fs.readFileSync(path.join(__dirname, '..', 'donway-pages', 'index.html'), 'utf8');
const a = src.indexOf('var _DW_EATS_DEFAULT=');
const b = src.indexOf('// ── 정산 방식 설정 모달 ──');
const fa = src.indexOf('var _DW_FLYER_OLD='), fb = src.indexOf('window._dwFlyerFill=');

function mk(doc) {
  return new Function('DOC', 'var window={};var _CU={companyName:"모이담/MOIDAM",dealerId:"d1"};var _COMPANY_CFG=null;'
    + 'var _db={collection:function(){return {doc:function(){return {get:function(){return Promise.resolve({exists:true,data:function(){return DOC;}});}};}};}};'
    + src.slice(a, b) + '\n' + src.slice(fa, fb)
    + '\nreturn {cfg:_dwEatsCfg,sync:_dwEatsCfgSync,calc:_dwEatsCalcDriver,off:_cpMarginOff,co:function(){return _COMPANY_CFG;}};')(doc);
}
// 12.09(수)~12.15(화)
const D = ['2026-12-09', '2026-12-10', '2026-12-11', '2026-12-12', '2026-12-13', '2026-12-14', '2026-12-15'];
const days = (arr) => arr.map((n, i) => ({ date: D[i], orders: n, amount: 0, rejected: 0 }));
const A = days([49, 36, 44, 38, 36, 13, 47]); // 최충연 263건
const WK = { '최충연8448': { '2026-12-09': 263 }, '이도현3864': { '2026-12-09': 200 } };
const DOC = { companyName: '모이담/MOIDAM', dwEatsCfg: { marginVal: 0, noFeeFrom: '2026-12-09', nfPct: 0, dedV: 2 }, dwRefPairs: [{ id: 'evinv200', by: '최충연8448', to: '이도현3864', d: '2026-12-08', at: 'x' }] };
const ref = (api) => api.calc(A, 0, 263, api.cfg(), 947451, { manual: {}, rider: '최충연8448', wkCnt: WK }).evItems.filter(x => x.type === 'ref' && x.ok).reduce((s, x) => s + x.amt, 0);

test('서버 설정을 읽기 전: 등록이 있어도 계산에 안 들어감 (고치기 전 화면 상태)', () => {
  const api = mk(DOC);
  assert.strictEqual(ref(api), 0);
});
test('서버 설정을 읽은 뒤: 최충연 → 이도현 12.08 초대가 12.09 주에 각 10만 원', async () => {
  const api = mk(DOC);
  await api.sync('d1');
  assert.strictEqual(api.co().dwRefPairs.length, 1);
  assert.strictEqual(api.co().companyName, '모이담/MOIDAM');
  assert.strictEqual(ref(api), 100000);
  assert.strictEqual(api.off(api.cfg()), true); // 모이담 = 마진 줄 없음
});
test('정산 화면은 그리기 전에 서버 설정을 읽고, 결과에 마진 숨김 표시(mOff)를 실어 보냄', () => {
  const i = src.indexOf('function _dwDeliveryLoad(did, ym){'), body = src.slice(i, src.indexOf('function _dwYmShift(', i));
  assert.ok(body.indexOf('_dwEatsCfgSync(did)') > 0 && body.indexOf('_dwEatsCfgSync(did)') < body.indexOf('_dwCpGet(did,ym)'));
  const j = src.indexOf('function _dwDeliveryRender('), rb = src.slice(j, src.indexOf('var dpAll=', j));
  assert.ok(/return\{mOff:_cpMarginOff\(ECFG\)/.test(rb));
});
