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
  const run = new Function('localStorage', '_auth', '_db', '_CU', fn + '\nreturn _fcmDetachThisDevice();');
  await run(localStorage, { currentUser: { uid: 'U1' } }, mkDb(docs), { role: 'driver' });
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

test('대리점 계정 로그아웃: 이 기기 토큰이 그 대리점 문서에서 빠지고 다른 기기는 남음 (사용자 2026-12-17)', async () => {
  const fn = cut('function _fcmDetachThisDevice(', 'function doLogout(');
  const docs = {
    users: {}, drivers: {},
    companies: { H1: { fcmToken: 'MINE', fcmTokens: ['BOSS', 'MINE'] }, M1: { fcmToken: 'OTHER', fcmTokens: [{ token: 'MINE' }, { token: 'OTHER' }] }, Z9: { fcmToken: 'MINE' } },
  };
  const run = new Function('localStorage', '_auth', '_db', '_CU', fn + '\nreturn _fcmDetachThisDevice();');
  await run({ getItem: () => 'MINE' }, { currentUser: { uid: 'H1' } }, mkDb(docs), { role: 'dealer', dealerId: 'M1' });
  assert.deepStrictEqual(docs.companies.H1.fcmTokens, ['BOSS']);
  assert.strictEqual(docs.companies.H1.fcmToken, 'BOSS');
  assert.deepStrictEqual(docs.companies.M1.fcmTokens, [{ token: 'OTHER' }]);
  assert.strictEqual(docs.companies.M1.fcmToken, 'OTHER');
  assert.strictEqual(docs.companies.Z9.fcmToken, 'MINE', '상관없는 대리점은 안 건드림');
});

test('로그아웃은 계정 종류와 상관없이 토큰을 떼고, 열람 중인 대리점에는 내 기기를 안 붙임', () => {
  const f = cut('function doLogout(', 'function _doLogoutNow(');
  assert.ok(f.includes('_fcmDetachThisDevice().then(_go,_go)') && !f.includes('_isDrv'));
  assert.ok(cut('async function _registerFCM(', '// ── 알림 소리 재생').includes('window._adminViewDealerId!==_auth.currentUser.uid'));
});

test('기사 로그아웃: 서버에 이 기기 토큰만 떼 달라고 요청 (사용자 2026-12-17 로그아웃해도 PC로 알림)', async () => {
  const fn = cut('function _fcmDetachThisDevice(', 'function doLogout(');
  const calls = [];
  const fetch = async (u, o) => { calls.push([u, JSON.parse(o.body), o.headers.Authorization]); return {}; };
  const run = new Function('localStorage', '_auth', '_db', '_CU', 'fetch', fn + '\nreturn _fcmDetachThisDevice();');
  await run({ getItem: () => 'MINE' }, { currentUser: { uid: 'U1', getIdToken: async () => 'IDT' } }, mkDb({ users: {}, drivers: {} }), { role: 'driver' }, fetch);
  assert.deepStrictEqual(calls, [['/api/driver-fcm-token', { detach: true, token: 'MINE' }, 'Bearer IDT']]);
});

test('기사 앱 자동 등록도 이 기기 토큰을 적어 둠', () => {
  assert.ok(cut('function _bsPushReg(', "body:JSON.stringify({token:t})").includes("localStorage.setItem('donway_fcm_token',t)"));
});
