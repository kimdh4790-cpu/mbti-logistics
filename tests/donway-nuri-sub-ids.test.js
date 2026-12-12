// DONWAY AI정산 — 누리 전용 서브 아이디 → 본 아이디 합산 (사용자 2026-12-12)
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const src = fs.readFileSync(path.join(__dirname, '..', 'donway-pages', 'index.html'), 'utf8');
const body = src.slice(src.indexOf('function _nuriSubIdMap(drivers){'), src.indexOf('// 인센 계산용 건수'));
const f = new Function(body + '\nreturn {map:_nuriSubIdMap,parse:_parseSubIds};')();

test('서브 아이디 표', () => {
  const m = f.map([{ userId: 'MainA', subIds: ['subA1@df', 'SubA2'] }, { userId: 'b', subIds: [] }, { userId: 'c' }]);
  assert.deepStrictEqual(m, { suba1: 'MainA', suba2: 'MainA' });
  assert.deepStrictEqual(f.map([{ userId: 'x', subIds: ['X'] }]), {});
  assert.deepStrictEqual(f.map(undefined), {});
});
test('입력 칸 나누기', () => {
  assert.deepStrictEqual(f.parse('abc@df, def  ghi,abc'), ['abc', 'def', 'ghi']);
  assert.deepStrictEqual(f.parse(''), []);
});
