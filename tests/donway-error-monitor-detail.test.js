// 오류 감시 알림: 건수만이 아니라 어느 주소·어떤 오류인지 같이 보내고, 30분에 한 번만 (사용자 2026-12-27 "알림이 왜 오지")
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');

const src = fs.readFileSync(path.join(__dirname, '..', '_worker.js'), 'utf8');
function fn(name) {
  const i = src.indexOf('async function ' + name + '(');
  assert.ok(i >= 0, name);
  let d = 0;
  for (let j = src.indexOf('{', i); ; j++) { if (src[j] === '{') d++; if (src[j] === '}' && --d === 0) return src.slice(i, j + 1); }
}
function make(rows, kv) {
  const sent = [];
  const env = { DONWAY_ASSETS: { get: async k => kv[k] || null, put: async (k, v, o) => { kv[k] = v; kv.__ttl = o.expirationTtl; } } };
  const f = new Function('getAccessToken', 'fetch', 'notifyAdmins', 'FS_BASE', 'console', fn('runErrorMonitorJob') + '; return runErrorMonitorJob;')(
    async () => 't', async () => ({ json: async () => rows }), async (e, t, m) => { sent.push(m); }, 'x', { log() {}, error() {} });
  return { run: () => f(env), sent };
}
const doc = (p, m) => ({ document: { fields: { ts: { stringValue: 'a' }, source: { stringValue: 'worker' }, path: { stringValue: p }, message: { stringValue: m } } } });

test('알림에 많이 난 주소와 최근 오류 글이 들어감', async () => {
  const kv = {}, x = make([doc('/api/a', 'boom is not defined'), doc('/api/a', 'boom is not defined'), doc('/api/b', 'other')], kv);
  await x.run();
  assert.strictEqual(x.sent.length, 1);
  assert.strictEqual(x.sent[0].title, '오류 3건 감지');
  assert.match(x.sent[0].body, /worker:3건/);
  assert.match(x.sent[0].body, /\/api\/a 2건, \/api\/b 1건/);
  assert.match(x.sent[0].body, /boom is not defined/);
  assert.strictEqual(kv.__ttl, 1800);
});

test('건수가 바뀌어도 30분 안에는 다시 안 보냄', async () => {
  const kv = {}, a = make([doc('/api/a', 'e')], kv);
  await a.run();
  const b = make([doc('/api/a', 'e'), doc('/api/a', 'e')], kv);
  await b.run();
  assert.strictEqual(a.sent.length, 1);
  assert.strictEqual(b.sent.length, 0);
});

test('오류가 없으면 안 보냄', async () => {
  const x = make([], {});
  await x.run();
  assert.strictEqual(x.sent.length, 0);
});
