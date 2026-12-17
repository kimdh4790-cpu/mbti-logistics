// DONWAY — 쿠팡이츠 주민소득세 0.3% 줄 (사용자 2026-12-17 "주민소득세(0.3%) 항목 넣어서 주정산 및 익일정산 낼부터", "계산은 3.6%")
//  원천징수 3.3% 줄은 그대로, 주민소득세 줄을 따로 더 뗌. 2026-12-18 지급분부터 (익일 = 근무 다음 날, 주 정산 = 주 마지막 날 + 3일)
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const src = fs.readFileSync(path.join(__dirname, '..', 'donway-pages', 'index.html'), 'utf8');
const body = src.slice(src.indexOf('var _DW_EATS_DEFAULT='), src.indexOf('// ── 정산 방식 설정 모달 ──'));
const cut = (name) => { const i = src.indexOf('function ' + name + '('); let d = 0, j = src.indexOf('{', i); for (let k = j; k < src.length; k++) { if (src[k] === '{') d++; else if (src[k] === '}' && --d === 0) return src.slice(i, k + 1); } };
const load = (co) => new Function('var window={};var _DP_CHK=String();var _CU={};var esc=function(x){return String(x);};var _dpMatch=function(){return false;};var _dpPrevDay=function(x){return x;};var _COMPANY_CFG=' + JSON.stringify(co) + ';' + body + '\n' + cut('_cpCi') + cut('_cpDayCalc') + cut('_dpEatsSplit') + cut('_dsRowsCore')
  + '\nreturn {cfg:_dwEatsCfg(),calc:_dwEatsCalcDriver,day:_cpDayCalc,split:_dpEatsSplit,rows:_dsRowsCore,dayOn:_cpLtDayOn,wkOn:_cpLtWkOn};')();
const wk = (start, n, amt) => Array.from({ length: n }, (_, i) => { const t = new Date(start + 'T00:00:00Z'); t.setUTCDate(t.getUTCDate() + i); return { date: t.toISOString().slice(0, 10), orders: 20, amount: amt }; });

test('모이담: 기본 0.3%, 2026-12-18 지급분부터', () => {
  const m = load({ companyName: '모이담' });
  assert.strictEqual(m.cfg.ltRate, 0.003);
  assert.strictEqual(m.cfg.ltFrom, '2026-12-18');
  assert.strictEqual(m.dayOn(m.cfg, '2026-12-16'), false); // 12/17 지급
  assert.strictEqual(m.dayOn(m.cfg, '2026-12-17'), true);  // 12/18 지급
  assert.strictEqual(m.wkOn(m.cfg, '2026-12-08'), false);  // 12/11(금) 지급
  assert.strictEqual(m.wkOn(m.cfg, '2026-12-15'), true);   // 12/18(금) 지급
});
test('다른 대리점은 안 뗌 (설정에 넣으면 뗌)', () => {
  const o = load({ companyName: '다른배달' });
  assert.strictEqual(o.cfg.ltRate, 0);
  const r = o.calc(wk('2026-12-09', 7, 110000), 770000, 140, o.cfg, 700000, {});
  assert.strictEqual(r.lt, 0);
  const s = load({ companyName: '다른배달', dwEatsCfg: { dedV: 2, ltRate: 0.003, ltFrom: '2026-12-18' } });
  assert.ok(s.calc(wk('2026-12-09', 7, 110000), 770000, 140, s.cfg, 700000, {}).lt > 0);
});
test('주 정산: 12/09~12/15 주(12/18 지급)는 세전의 0.3%를 더 뗌, 그 전 주는 그대로', () => {
  const m = load({ companyName: '모이담' });
  const a = m.calc(wk('2026-12-09', 7, 110000), 770000, 140, m.cfg, 700000, {});
  assert.strictEqual(a.tax, Math.round(a.gross * 0.033)); // 원천징수 줄은 3.3% 그대로
  assert.strictEqual(a.lt, Math.round(a.gross * 0.003));
  assert.strictEqual(a.deduct, a.tax + a.lt + a.emp + a.ind);
  assert.strictEqual(a.net, a.gross - a.deduct - a.bk - a.df);
  const b = m.calc(wk('2026-12-02', 7, 110000), 770000, 140, m.cfg, 700000, {});
  assert.strictEqual(b.lt, 0);
  assert.strictEqual(b.deduct, b.tax + b.emp + b.ind);
});
test('한 달 보기: 대상 주의 세전에만', () => {
  const m = load({ companyName: '모이담' });
  const r = m.calc(wk('2026-12-02', 14, 110000), 1540000, 280, m.cfg, 1400000, {});
  const on = r.weeks.filter((w) => w.week === '2026-12-09')[0];
  assert.ok(r.ltB >= on.gross && r.ltB < r.gross);
  assert.strictEqual(r.lt, Math.round(r.ltB * 0.003));
});
test('익일 정산: 12/17 근무분(12/18 지급)부터, 12/16 근무분은 그대로', () => {
  const m = load({ companyName: '모이담' });
  const c = Object.assign({}, m.cfg);
  const a = m.day({ name: 'A' }, { date: '2026-12-16', orders: 30, rp: 100000 }, c);
  assert.strictEqual(a.lt, undefined);
  assert.strictEqual(a.pay, 100000 - 3300 - 800 - 880);
  const b = m.day({ name: 'A' }, { date: '2026-12-17', orders: 30, rp: 100000 }, c);
  assert.strictEqual(b.tax, 3300);
  assert.strictEqual(b.lt, 300);
  assert.strictEqual(b.ltP, 0.3);
  assert.strictEqual(b.pay, 100000 - 3300 - 300 - 800 - 880);
});
test('일정산 기사 주 정산 추가분: 캡처 예(추가분 세전 422,100원) → 주민소득세 1,266원 줄', () => {
  const m = load({ companyName: '모이담' });
  const r = { preTax: 1000000, ltB: 1000000, base: 577900, over: 192100, ev: 230000, orders: 100, days: [{ date: '2026-12-15', orders: 47, rp: 577900 }], dp: [{ date: '2026-12-15', amt: 549121, paid: '2026-12-16' }] };
  m.split(r, m.cfg);
  assert.strictEqual(r.ds.g, 422100);
  assert.strictEqual(r.ds.tax, 13929);
  assert.strictEqual(r.ds.lt, 1266);
  assert.strictEqual(r.ds.net, 401080 - 1266);
  const h = m.rows(r.ds, (a, b) => a + '=' + b + '|', { wh: 3.3, emp: 0.8, ind: 0.88 }, false, '', '');
  assert.ok(h.includes('원천징수 (3.3%)=−13,929원|주민소득세 (0.3%)=−1,266원|고용보험'));
  const r0 = Object.assign({}, r, { ltB: 0 }); m.split(r0, m.cfg);
  assert.strictEqual(r0.ds.lt, undefined);
  assert.strictEqual(r0.ds.net, 401080);
});
