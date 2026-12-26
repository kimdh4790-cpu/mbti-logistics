// 기사·팀장 앱 스스로 새로고침 판단 (2026-12-26)
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const html = fs.readFileSync(path.join(__dirname, '..', 'donway-pages', 'index.html'), 'utf8');
const a = html.indexOf('function _dwStaleReload(o){'), b = html.indexOf('\n}', a) + 2;
const f = new Function(html.slice(a, b) + '\nreturn _dwStaleReload;')();
const M = 60000, base = { drv: true, age: 23 * M, hid: 20 * M, now: 1e12, last: 0 };

test('기사가 오래 내려 뒀다 다시 열면 새로 받음', () => { assert.strictEqual(f(base), true); });
test('대리점·관리자 계정은 안 함', () => { assert.strictEqual(f({ ...base, drv: false }), false); });
test('잠깐(5분 안) 나갔다 오면 안 함, 받은 지 10분 안이면 안 함', () => {
  assert.strictEqual(f({ ...base, hid: 4 * M }), false);
  assert.strictEqual(f({ ...base, age: 9 * M, hid: 6 * M }), false);
});
test('입력 중·사진 고르는 중·인터넷 끊김이면 안 함', () => {
  assert.strictEqual(f({ ...base, typing: true }), false);
  assert.strictEqual(f({ ...base, picking: true }), false);
  assert.strictEqual(f({ ...base, offline: true }), false);
});
test('10분 안에 두 번은 안 함', () => {
  assert.strictEqual(f({ ...base, last: base.now - 3 * M }), false);
  assert.strictEqual(f({ ...base, last: base.now - 11 * M }), true);
});
test('화면에 한 번만 걸려 있음', () => { assert.strictEqual(html.split("sessionStorage.setItem('dwStaleAt'").length - 1, 1); });
