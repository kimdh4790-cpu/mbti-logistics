// 쿠팡이츠 수집이 조용히 멈췄을 때 서버가 알림을 보냄 (runCpStaleJob)
// 실행: node --test tests/donway-cp-stale-alert.test.js
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');

const worker = fs.readFileSync(path.join(__dirname, '..', '_worker.js'), 'utf8');
const a = worker.indexOf('async function _cpLoginPush('), b = worker.indexOf('async function getAccessToken(', a);
const src = worker.slice(a, b);

// 2026-12-26 21:35 KST (12:35 UTC)
const NOW = Date.UTC(2026, 11, 26, 12, 35, 0);
const iso = min => new Date(NOW - min * 60e3).toISOString();

function load(docs, companyTokens) {
  const calls = [];
  const fetch = async (url, opt) => {
    opt = opt || {};
    const body = opt.body ? JSON.parse(opt.body) : null;
    calls.push({ url, method: opt.method || 'GET', body });
    if (/:runQuery$/.test(url)) return { ok: true, json: async () => docs.map((f, i) => ({ document: { name: 'projects/p/databases/(default)/documents/delivery_sessions/D' + i + '_cplive', fields: f } })) };
    if (/\/companies\//.test(url)) return { ok: true, json: async () => ({ fields: { companyName: { stringValue: '시험' }, fcmTokens: { arrayValue: { values: (companyTokens || ['t'.repeat(30)]).map(v => ({ stringValue: v })) } } } }) };
    return { ok: true, status: 200, json: async () => ({}) };
  };
  const m = new Function('fetch', 'getAccessToken', src + '\nreturn { _cpStaleDue, runCpStaleJob };')(fetch, async () => 'TOK');
  return { m, calls };
}
const doc = o => {
  const f = { dealerId: { stringValue: o.did || 'DID' } };
  ['autoAt', 'needLoginAt', 'pushRes', 'pushAt', 'staleFor'].forEach(k => { if (o[k]) f[k] = { stringValue: o[k] }; });
  if (o.needLogin) f.needLogin = { booleanValue: true };
  return f;
};

test('서버 파일 문법이 맞고 크론에 붙어 있다', () => {
  assert.ok(a > 0 && b > a);
  assert.ok(/runCpStaleJob\(env\)\.catch/.test(worker));
  const tmp = path.join(os.tmpdir(), 'dw-worker-check-' + process.pid + '.mjs');
  fs.writeFileSync(tmp, worker);
  try { execFileSync(process.execPath, ['--check', tmp], { stdio: 'pipe' }); } finally { fs.unlinkSync(tmp); }
});

test('86분째 안 들어오면 알림 한 번, 같은 끊김에는 다시 안 보냄', async () => {
  const d = doc({ autoAt: iso(86) });
  const { m, calls } = load([d]);
  assert.strictEqual(await m.runCpStaleJob({}, NOW), 1);
  const push = calls.filter(c => /fcm\.googleapis/.test(c.url));
  assert.strictEqual(push.length, 1);
  assert.match(push[0].body.message.notification.title, /쿠팡이츠 수집 멈춤/);
  assert.match(push[0].body.message.notification.body, /86분째.*마지막 20:09/);
  const patch = calls.find(c => c.method === 'PATCH');
  assert.strictEqual(patch.body.fields.staleFor.stringValue, iso(86));
  assert.strictEqual(patch.body.fields.staleRes.stringValue, 'ok 1');
  assert.ok(patch.url.includes('updateMask.fieldPaths=staleFor') && !patch.url.includes('autoAt'));
  // 다음 차례: staleFor 가 같으면 안 보냄
  const again = load([doc({ autoAt: iso(86), staleFor: iso(86) })]);
  assert.strictEqual(await again.m.runCpStaleJob({}, NOW + 5 * 60e3), 0);
  assert.ok(!again.calls.some(c => /fcm\.googleapis/.test(c.url)));
});

test('20분이 안 됐거나 이틀 넘게 안 쓰는 곳은 안 보냄', async () => {
  const { m, calls } = load([doc({ autoAt: iso(19) }), doc({ autoAt: iso(49 * 60) }), doc({})]);
  assert.strictEqual(await m.runCpStaleJob({}, NOW), 0);
  assert.ok(!calls.some(c => c.method === 'PATCH'));
});

test('20분 넘으면 보냄 (수집 두 번 연속 빠짐)', async () => {
  const { m } = load([doc({ autoAt: iso(21) })]);
  assert.strictEqual(await m.runCpStaleJob({}, NOW), 1);
});

test('5분에 한 번만 돈다', async () => {
  const { m, calls } = load([doc({ autoAt: iso(86) })]);
  assert.strictEqual(await m.runCpStaleJob({}, NOW + 60e3), 0);
  assert.strictEqual(calls.length, 0);
});

test('밤 0~7시에는 안 울리고, 아침 7시 뒤에도 끊겨 있으면 그때 한 번', async () => {
  const at = new Date(Date.UTC(2026, 11, 26, 14, 0, 0)).toISOString(); // 23:00 KST 마지막 수집
  const { m } = load([]);
  const night = Date.UTC(2026, 11, 26, 18, 0, 0), morning = Date.UTC(2026, 11, 26, 22, 0, 0); // 03:00, 07:00 KST
  assert.strictEqual(m._cpStaleDue({ autoAt: at }, night), '');
  assert.strictEqual(m._cpStaleDue({ autoAt: at }, morning - 60e3), '');
  assert.strictEqual(m._cpStaleDue({ autoAt: at }, morning), 'send');
});

test('그 끊김에 로그인 풀림 알림이 이미 폰에 갔으면 또 보내지 않고 표시만 한다', async () => {
  const d = doc({ autoAt: iso(60), needLogin: true, needLoginAt: iso(50), pushRes: 'ok 1', pushAt: iso(50) });
  const { m, calls } = load([d]);
  assert.strictEqual(await m.runCpStaleJob({}, NOW), 0);
  assert.ok(!calls.some(c => /fcm\.googleapis/.test(c.url)));
  const patch = calls.find(c => c.method === 'PATCH');
  assert.ok(patch.body.fields.staleFor && !patch.body.fields.staleAt);
});

test('로그인 풀림 알림이 폰에 못 갔으면(등록 폰 없음·실패) 멈춤 알림을 보낸다', async () => {
  const d = doc({ autoAt: iso(60), needLogin: true, needLoginAt: iso(50), pushRes: 'fail 404', pushAt: iso(50) });
  const { m, calls } = load([d]);
  assert.strictEqual(await m.runCpStaleJob({}, NOW), 1);
  assert.match(calls.find(c => /fcm\.googleapis/.test(c.url)).body.message.notification.body, /로그인이 풀렸어요/);
});

test('기존 로그인 풀림·시험 알림 문구는 그대로', async () => {
  const { m, calls } = load([]);
  const f = new Function('fetch', src + '\nreturn _cpLoginPush;')(async (url, opt) => { calls.push({ url, body: opt && opt.body ? JSON.parse(opt.body) : null }); return /companies/.test(url) ? { ok: true, json: async () => ({ fields: { fcmToken: { stringValue: 'x'.repeat(30) } } }) } : { ok: true }; });
  assert.strictEqual(await f('T', 'DID', 'otp', false), 'ok 1');
  assert.match(calls.find(c => /fcm\.googleapis/.test(c.url)).body.message.notification.title, /쿠팡이츠 로그인 필요/);
  assert.ok(m);
});
