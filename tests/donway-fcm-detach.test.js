// 다른 기사 계정으로 시험 로그인한 폰에 그 기사 알림이 계속 가던 문제 (사용자 2026-12-10)
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const src = fs.readFileSync(path.join(__dirname, '..', 'donway-pages', 'index.html'), 'utf8');
const cut = (a, b) => { const i = src.indexOf(a), j = src.indexOf(b, i); if (i < 0 || j < 0) throw new Error('not found ' + a); return src.slice(i, j); };

function mkDb(docs) {
  const ref = (col, id) => ({ id, update: async (u) => { Object.assign(docs[col][id], u); } });
  const snap = (col, id) => ({ exists: !!docs[col][id], ref: ref(col, id), data: () => docs[col][id] });
  return {
    collection: (col) => ({
      doc: (id) => ({ get: async () => snap(col, id) }),
      where: (f, op, v) => ({ get: async () => ({ docs: Object.keys(docs[col]).filter((k) => docs[col][k][f] === v).map((k) => snap(col, k)) }) }),
    }),
  };
}

test('로그아웃하면 이 폰 토큰만 그 기사 계정에서 빠지고 다른 폰 토큰은 남음', async () => {
  const fn = cut('function _fcmDetachThisDevice(', 'function doLogout(');
  const docs = {
    users: { U1: { fcmToken: 'MINE', fcmTokens: [{ token: 'HIS' }, { token: 'MINE' }] } },
    drivers: { D1: { userId: 'U1', fcmToken: 'MINE', fcmTokens: [{ token: 'HIS' }, { token: 'MINE' }] }, D2: { userId: 'X', fcmToken: 'MINE', fcmTokens: [{ token: 'MINE' }] } },
  };
  const localStorage = { getItem: () => 'MINE' };
  const run = new Function('localStorage', '_auth', '_db', fn + '\nreturn _fcmDetachThisDevice();');
  await run(localStorage, { currentUser: { uid: 'U1' } }, mkDb(docs));
  assert.deepStrictEqual(docs.users.U1.fcmTokens, [{ token: 'HIS' }]);
  assert.strictEqual(docs.users.U1.fcmToken, 'HIS');
  assert.deepStrictEqual(docs.drivers.D1.fcmTokens, [{ token: 'HIS' }]);
  assert.strictEqual(docs.drivers.D2.fcmTokens.length, 1, '다른 기사 문서는 안 건드림');
});

test('기사 정보 수정에 알림 폰 초기화 버튼이 있고, 기사 계정은 못 누름', () => {
  assert.ok(src.includes('onclick="_ddPushReset('));
  const f = cut('window._ddPushReset=function', 'window._ddRestore=function');
  assert.ok(f.includes('_dwIsDriverAcct()'));
  assert.ok(f.includes("collection('drivers').doc(id).update(clear)"));
});
