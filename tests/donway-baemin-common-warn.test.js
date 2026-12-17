// DONWAY 배민 정산 — 거점 단가를 따로 정했는데 '공통'(기본 3,200~5,000원) 단가로 계산된 기사를 화면에 알림
// (2026-12-17 배민 대리점 "설정에 없는 3,200원·5,000원이 정산서에 나와요")
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');

const src = fs.readFileSync(path.join(__dirname, '..', 'donway-pages', 'index.html'), 'utf8');
const cut = (a, b) => { const i = src.indexOf(a), j = src.indexOf(b, i); if (i < 0 || j < 0) throw new Error('not found ' + a); return src.slice(i, j); };
const code = 'var esc=function(x){return String(x);};' + cut('var _BS_DEF=', 'function _bsMatch(');
const mk = (cfg) => new Function('window', code + '\nreturn {_bsC,_bsCalc,_bsCommonWarn,_bsHubOwnAny};')({ _bsCfg: cfg });
const T = [{ min: 1, rate: 3500 }, { min: 200, rate: 3800 }, { min: 300, rate: 4200 }, { min: 400, rate: 4600 }];
const OK = { done: 100, rej: 0 };
const row = (api, name, n, camp) => { const c = api._bsC(camp); const r = api._bsCalc({ name, days: { d: { done: n, fee: n * 3000, fb: {} } } }, OK, c); r.camp = camp; r.cfgHub = c.hub || ''; return r; };

test('거점 단가만 넣은 대리점: 거점 미지정 기사는 공통 기본 단가(3,200·5,000)로 계산되고 경고에 나옴', () => {
  const api = mk({ hubs: { '서원A': { tiers: T }, '상당A': { tiers: T } } });
  const a = row(api, '가', 150, '서원A'), b = row(api, '나', 150, ''), c = row(api, '다', 420, '');
  assert.strictEqual(a.rate, 3500); assert.strictEqual(b.rate, 3200); assert.strictEqual(c.rate, 5000);
  const h = api._bsCommonWarn([a, b, c]);
  assert.ok(/기사 2명/.test(h)); assert.ok(h.includes('거점 미지정')); assert.ok(h.includes('3,200원')); assert.ok(h.includes('5,000원'));
  assert.ok(!/<td class="nm">가</.test(h));
});
test('따로 설정 안 한 거점 기사도 경고에 나옴', () => {
  const api = mk({ hubs: { '서원A': { tiers: T } } });
  const h = api._bsCommonWarn([row(api, '라', 150, '상당A')]);
  assert.ok(h.includes('상당A · 단가를 따로 정하지 않은 거점'));
});
test('거점 설정이 하나도 없거나 모두 거점 단가면 경고 없음', () => {
  const api = mk({});
  assert.strictEqual(api._bsCommonWarn([row(api, '마', 150, '')]), '');
  const api2 = mk({ hubs: { '서원A': { tiers: T } } });
  assert.strictEqual(api2._bsCommonWarn([row(api2, '바', 150, '서원A')]), '');
});
