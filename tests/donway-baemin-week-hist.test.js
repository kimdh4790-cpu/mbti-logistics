// DONWAY 배민 — 주별 기록 (사용자 2026-12-17 "매주 주정산파일을 업로드시 대리점이 볼수있게 기사별로 건수랑 거절,취소 데이터 쌓이게")
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');

const src = fs.readFileSync(path.join(__dirname, '..', 'donway-pages', 'index.html'), 'utf8');
const cut = (a, b) => { const i = src.indexOf(a), j = src.indexOf(b, i); if (i < 0 || j < 0) throw new Error('not found ' + a); return src.slice(i, j); };
const code = cut('function _bsHistRow(', 'function _bsHistLoad(');
const api = new Function(code + '\nreturn {_bsHistRow,_bsHistKeep,_bsHistSum};')();

test('SLA를 넣은 기사: 건수는 엑셀, 거절·취소는 SLA 값', () => {
  const x = api._bsHistRow({ key: 'k1', name: '김기사', camp: '서원A', n: 210, can: 4, acc: 0.9, sla: { done: 180, rej: 20, can: 3 }, drv: { uid: 'U1' } });
  assert.deepStrictEqual(x, { k: 'k1', id: 'uU1', nm: '김기사', c: '서원A', n: 210, rj: 20, sd: 180, cn: 3, cs: 's', ac: 90, src: 's' });
});
test('SLA 취소 칸이 비면 엑셀 취소 건수', () => {
  const x = api._bsHistRow({ key: 'k1', name: '김기사', n: 100, can: 4, acc: 0.95, sla: { done: 95, rej: 5, can: null } });
  assert.strictEqual(x.cn, 4); assert.strictEqual(x.cs, 'x'); assert.strictEqual(x.id, 'kk1');
});
test('수락률 자료가 없으면 거절은 빈칸(null) — 0으로 꾸미지 않음', () => {
  const x = api._bsHistRow({ key: 'k2', name: '박기사', n: 190, can: 2, acc: null, sla: null });
  assert.strictEqual(x.rj, null); assert.strictEqual(x.ac, null); assert.strictEqual(x.src, ''); assert.strictEqual(x.cn, 2);
});
test('자동 수집·직접 % 표시', () => {
  assert.strictEqual(api._bsHistRow({ key: 'a', n: 1, acc: 1, auD: 5, sla: { done: 10, rej: 0, can: 0 } }).src, 'a');
  assert.strictEqual(api._bsHistRow({ key: 'a', n: 1, acc: 1, auD: 5, sla: { done: 10, rej: 0, can: 0 } }).ad, 5);
  const m = api._bsHistRow({ key: 'b', n: 1, acc: 0.85, sla: null });
  assert.strictEqual(m.src, 'm'); assert.strictEqual(m.rj, null); assert.strictEqual(m.ac, 85);
});
test('자동 수집 자료를 못 읽어 비면 예전에 남긴 자동 값은 지키고, 직접 넣었던 값은 지키지 않음', () => {
  const old = [{ k: 'a', rj: 7, sd: 93, cn: 1, cs: 's', ac: 93, src: 'a', ad: 6 }, { k: 'b', rj: 3, sd: 97, cn: 0, cs: 's', ac: 97, src: 's' }];
  const now = [{ k: 'a', n: 100, rj: null, sd: null, cn: 2, cs: 'x', ac: null, src: '' }, { k: 'b', n: 100, rj: null, sd: null, cn: 0, cs: 'x', ac: null, src: '' }];
  const out = api._bsHistKeep(now, old);
  assert.strictEqual(out[0].rj, 7); assert.strictEqual(out[0].ac, 93); assert.strictEqual(out[0].cn, 1); assert.strictEqual(out[0].src, 'a');
  assert.strictEqual(out[1].rj, null);
});
test('합계: 수락률은 거절 자료가 있는 기사만', () => {
  const T = api._bsHistSum([{ n: 200, rj: 10, sd: 190, cn: 2 }, { n: 100, rj: null, sd: null, cn: 1 }]);
  assert.strictEqual(T.n, 300); assert.strictEqual(T.rj, 10); assert.strictEqual(T.cn, 3); assert.strictEqual(T.has, 1); assert.strictEqual(T.ac, 95);
  assert.strictEqual(api._bsHistSum([{ n: 5, rj: null, cn: 0 }]).ac, null);
});
