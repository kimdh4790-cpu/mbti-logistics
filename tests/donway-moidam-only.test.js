// DONWAY — 모이담 전단 버튼은 모이담만, 새 대리점은 이벤트 없이 시작 (사용자 2026-12-09)
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const src = fs.readFileSync(path.join(__dirname, '..', 'donway-pages', 'index.html'), 'utf8');
const body = src.slice(src.indexOf('var _DW_EATS_DEFAULT='), src.indexOf('// ── 정산 방식 설정 모달 ──'));
const load = (co) => new Function('var _CU={};var _COMPANY_CFG=' + JSON.stringify(co) + ';' + body + '\nreturn {cfg:_dwEatsCfg(),moidam:_dwIsMoidam()};')();

test('회사명에 모이담이 있어야 전단 버튼', () => {
  assert.strictEqual(load({ companyName: '모이담 이츠' }).moidam, true);
  assert.strictEqual(load({ companyName: '다른배달' }).moidam, false);
});
test('저장 안 한 기존 대리점은 확정 이벤트, 12/9 이후 가입은 이벤트 없음', () => {
  assert.strictEqual(load({ createdAt: { seconds: Date.parse('2026-11-01T00:00:00Z') / 1000 } }).cfg.events.length, 2);
  assert.strictEqual(load({}).cfg.events.length, 2);
  assert.strictEqual(load({ createdAt: { seconds: Date.parse('2026-12-10T00:00:00Z') / 1000 } }).cfg.events.length, 0);
});
test('저장한 이벤트가 있으면 가입일과 상관없이 그대로', () => {
  const ev = [{ id: 'a', type: 'week', days: 5, min: 100, amt: 30000 }];
  assert.strictEqual(load({ createdAt: { seconds: Date.parse('2026-12-10T00:00:00Z') / 1000 }, dwEatsCfg: { events: ev } }).cfg.events.length, 1);
});
