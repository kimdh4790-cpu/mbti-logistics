// DONWAY — 이츠 회사 수입에서 회사 마진(9%) 줄 삭제 (사용자 2026-12-14 "회사마진9%내용은 삭제해")
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const src = fs.readFileSync(path.join(__dirname, '..', 'donway-pages', 'index.html'), 'utf8');
const body = src.slice(src.indexOf('var _DW_EATS_DEFAULT='), src.indexOf('// ── 정산 방식 설정 모달 ──'));
const load = (co) => new Function('var _CU={};var _COMPANY_CFG=' + JSON.stringify(co) + ';' + body + '\nreturn {cfg:_dwEatsCfg(),calc:_dwEatsCalcDriver,off:_cpMarginOff,txt:_cpCoTxt};')();
const days = [{ date: '2026-12-03', orders: 100, amount: 330000 }];

test('모이담(정산 예정금액 기준)은 회사 수입에 마진 없음, 제목에도 마진 없음', () => {
  const m = load({ companyName: '모이담 이츠' });
  const r = m.calc(days, 330000, 100, m.cfg, 300000, {});
  assert.strictEqual(m.off(m.cfg), true);
  assert.ok(r.margin > 0);
  assert.strictEqual(r.company, r.vat - r.over - r.ev + (r.df || 0));
  assert.strictEqual(m.txt(m.cfg, 1, 0), '부가세 − 추가지급');
});
test('다른 대리점은 그대로 부가세 + 마진', () => {
  const m = load({ companyName: '다른배달' });
  const r = m.calc(days, 330000, 100, m.cfg, 300000, {});
  assert.strictEqual(m.off(m.cfg), false);
  assert.strictEqual(r.company, r.vat + r.margin - r.over - r.ev + (r.df || 0));
  assert.strictEqual(m.txt(m.cfg, 1, 1), '부가세 + 마진 − 추가지급 − 이벤트');
});
