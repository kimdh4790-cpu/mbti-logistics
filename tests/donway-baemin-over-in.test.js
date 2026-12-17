// DONWAY 배민 배달정산 — 초과분을 실지급에 더함 (사용자 2026-12-17 "초과분 금액을 실지급에 녹여야 돼, 기사는 플러스 대리점은 마이너스")
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');

const src = fs.readFileSync(path.join(__dirname, '..', 'donway-pages', 'index.html'), 'utf8');
const cut = (a, b) => { const i = src.indexOf(a), j = src.indexOf(b, i); if (i < 0 || j < 0) throw new Error('not found ' + a); return src.slice(i, j); };
const code = cut('var _BS_DEF=', 'function _bsMatch(') + cut('function _bsOvRefNet(', '// 정산서 본문 (관리자·기사 공용)');
const api = new Function('window', code + '\nreturn {_bsC,_bsCalc,_bsDed,_bsOvRefNet};')({});

// 419건 · 처리비 1,580,560원 · 5,000원 넘는 54건 초과분 23,380원 (올려 주신 정산서와 같은 숫자)
const fb = { 3500: 265, 3600: 99, 3280: 1, 5400: 53, 7180: 1 };
const rd = { name: '예시', userId: 'x1', days: { '2026-12-10': { done: 419, cancel: 0, fee: 1580560, fb } } };
const OK = { done: 419, rej: 0 };

test('새 규칙 주(12/02~): 세전 = 건수 × 단가 + 초과분, 회사마진은 그만큼 줄어듦', () => {
  const c = api._bsC(), r = api._bsCalc(rd, OK, c, null, '2026-12-02');
  assert.strictEqual(r.over, 23380);
  assert.strictEqual(r.ovIn, 23380);
  assert.strictEqual(r.extra, 514440);
  assert.strictEqual(r.gross, 2095000 + 23380);
  assert.strictEqual(r.fee + r.over + r.extra, r.gross); // 기사 화면 줄을 더하면 세전
  assert.strictEqual(r.margin, 1580560 - 2118380);
  r.mission = 289500; api._bsDed(r, c);
  assert.strictEqual(r.net, 2287968);
});
test('그 전 주(11/25~)와 주 정보 없는 계산은 예전 그대로', () => {
  const c = api._bsC();
  [api._bsCalc(rd, OK, c, null, '2026-11-25'), api._bsCalc(rd, OK, c)].forEach((r) => {
    assert.strictEqual(r.ovIn, 0);
    assert.strictEqual(r.gross, 2095000);
    assert.strictEqual(r.extra, 514440);
    r.mission = 289500; api._bsDed(r, c);
    assert.strictEqual(r.net, 2265751);
  });
});
test('수락률 미달·미입력이면 초과분도 안 더함 (배달처리비만)', () => {
  const c = api._bsC();
  [{ done: 70, rej: 30 }, null].forEach((s) => {
    const r = api._bsCalc(rd, s, c, null, '2026-12-09');
    assert.strictEqual(r.ovIn, 0);
    assert.strictEqual(r.gross, 1580560);
  });
});
test('지난 주 확인용: 금액은 그대로 두고 초과분을 더했다면 늘어날 실지급만 알려 줌', () => {
  const c = api._bsC(), r = api._bsCalc(rd, OK, c, null, '2026-11-25');
  r.mission = 289500; api._bsDed(r, c);
  assert.strictEqual(r.ovRef, 23380);
  assert.strictEqual(r.net, 2265751);
  assert.strictEqual(api._bsOvRefNet(r), 2287968 - 2265751);
  const n = api._bsCalc(rd, OK, c, null, '2026-12-02');
  assert.strictEqual(n.ovRef, 0);
  assert.strictEqual(api._bsOvRefNet(n), 0);
});
