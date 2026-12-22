// 쿠팡이츠 기사 현황: 같은 이름 기사 문서가 여럿이어도 한 명으로 연결 (2026-12-22 신우철4978 '미매칭')
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');

const src = fs.readFileSync(path.join(__dirname, '..', 'donway-pages', 'index.html'), 'utf8');
const code = src.slice(src.indexOf('function _bmNormName('), src.indexOf('\n', src.indexOf('function _bmNormName(')))
  + '\n' + src.slice(src.indexOf('function _bmMatchDriver('), src.indexOf('function _bmFindRiderKey('));
const make = (all, list) => new Function('window', code + '\nreturn {_cpMatchDriver,_bmMatchDriver};')({ _cpaDrvAll: all, _daDrivers: list || all });
const D = (uid, name, phone, o) => Object.assign({ uid, name, camp: '', phone, del: false, plat: 'coupang' }, o || {});

test('삭제한 문서와 살아 있는 문서가 같이 있으면 살아 있는 기사로 연결', () => {
  const all = [D('old', '신우철', '010-2131-4978', { del: true }), D('new', '신우철', '010-2131-4978', { camp: '동래중앙' })];
  const m = make(all);
  assert.strictEqual(m._bmMatchDriver({ name: '신우철4978' }), null); // 예전 방식은 미매칭
  assert.strictEqual(m._cpMatchDriver({ name: '신우철4978' }).uid, 'new');
});
test('같은 계정 중복 문서는 하나로', () => {
  assert.strictEqual(make([D('u1', '신우철', '010-2131-4978'), D('u1', '신우철', '010-2131-4978')])._cpMatchDriver({ name: '신우철4978' }).uid, 'u1');
});
test('동명이인은 연락처 끝 4자리로 고르고, 못 고르면 연결 안 함', () => {
  const m = make([D('a', '김철수', '010-1111-2222'), D('b', '김철수', '010-3333-4444')]);
  assert.strictEqual(m._cpMatchDriver({ name: '김철수4444' }).uid, 'b');
  assert.strictEqual(m._cpMatchDriver({ name: '김철수9999' }), null);
  assert.strictEqual(m._cpMatchDriver({ name: '김철수' }), null);
});
test('배민만 소속인 같은 이름은 뒤로, 한 명뿐이면 그대로', () => {
  assert.strictEqual(make([D('bm', '박민', '010-0000-0001', { plat: 'baemin' }), D('cp', '박민', '010-0000-0002', { plat: '쿠팡이츠' })])._cpMatchDriver({ name: '박민' }).uid, 'cp');
  assert.strictEqual(make([D('x', '정교현', '010-7710-6776')])._cpMatchDriver({ name: '정교현6776' }).uid, 'x');
  assert.strictEqual(make([D('x', '정교현', '010-7710-6776')])._cpMatchDriver({ name: '없는사람' }), null);
});
test('탈퇴했다가 다시 등록: 화면에서 읽을 때 탈퇴·퇴직 문서도 빠지는 기사로 표시', () => {
  assert.ok(/del:!!d\.dlvDeleted\|\|d\.is_active===false\|\|\['탈퇴','퇴직','거부'\]\.indexOf\(d\.status\|\|''\)>=0/.test(src));
});
