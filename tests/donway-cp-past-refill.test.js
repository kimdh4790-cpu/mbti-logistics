// 쿠팡이츠 지난 날짜 거절·취소 다시 읽기 (확장 1.1.34 → /api/cp-live-push 의 past·pick·scan)
// 실행: node --test tests/donway-cp-past-refill.test.js
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');

const file = path.join(__dirname, '..', '_worker.js');
const worker = fs.readFileSync(file, 'utf8');
const a = worker.indexOf('if (_cpB.past || _cpB.pick || _cpB.scan) {');
const b = worker.indexOf('if (_cpB.needLogin) {', a);
const blk = worker.slice(a, b);

const day = off => new Date(Date.now() + 3 * 3600e3 + off * 86400e3).toISOString().slice(0, 10);
const D1 = day(-1);

// 서버 블록을 가짜 Firestore 로 돌림
function run(body, store) {
  const calls = [];
  const fetch = async (url, opt) => {
    opt = opt || {};
    calls.push({ url: decodeURIComponent(url), method: opt.method || 'GET', body: opt.body ? JSON.parse(opt.body) : null });
    const u = decodeURIComponent(url);
    if (/:runQuery$/.test(u)) return { ok: true, json: async () => (store.drivers || []).map(f => ({ document: { fields: f } })) };
    if ((opt.method || 'GET') === 'GET') {
      if (/_cplive\?/.test(u)) return { ok: true, json: async () => ({ fields: store.cplive || {} }) };
      if (/_coupang_/.test(u)) return { ok: true, json: async () => ({ fields: store.month || {} }) };
    }
    return { ok: true, status: 200, json: async () => ({}) };
  };
  const fn = new Function('_cpB', '_cpDid', '_cpTok', '_cpBase', '_cpNow', '_cpH', '_cpErr', 'n', 't', '_cpPk', '_cpPkOf', 'fetch', 'Response',
    'return (async () => { ' + blk + ' return null; })();');
  const n = x => (x === null || x === undefined || x === '' || isNaN(+x)) ? null : Math.max(0, Math.min(1e6, Math.round(+x * 10) / 10));
  const t = (x, l) => String(x == null ? '' : x).replace(/[<>]/g, '').slice(0, l).trim();
  const _cpPk = () => null;
  const _cpPkOf = o => [['점심 피크', o.lp], ['저녁 피크', o.dp], ['논피크', o.np]];
  const R = function (bodyTxt, init) { this.body = JSON.parse(bodyTxt); this.status = (init && init.status) || 200; };
  const _cpErr = (st, m) => new R(JSON.stringify({ ok: false, error: m }), { status: st });
  return fn(body, 'DID', 'TOK', 'https://fs/documents', '2026-12-26T12:00:00.000Z', {}, _cpErr, n, t, _cpPk, _cpPkOf, fetch, R).then(res => ({ res, calls }));
}
const riders = [
  { h: '수영중앙', n: '김가나', ph: '01011112222', rej: 2, can: 1, done: 30.5, lp: 10, dp: 12, np: 8.5 },
  { h: '동래중앙(Z)', n: '이다라', ph: '01033334444', rej: 0, can: 0, done: 20 },
];

test('서버 블록이 있고 문법이 맞다', () => {
  assert.ok(a > 0 && b > a);
  const tmp = path.join(os.tmpdir(), 'dw-worker-check-' + process.pid + '.mjs');
  fs.writeFileSync(tmp, worker);
  try { execFileSync(process.execPath, ['--check', tmp], { stdio: 'pipe' }); } finally { fs.unlinkSync(tmp); }
});

test('기록 없는 지난 날: 그날 lvDays·cpRej·cpRejH 를 채우고 채운 날로 남긴다', async () => {
  const { res, calls } = await run({ past: { date: D1, riders } }, { drivers: [{ uid: { stringValue: 'U1' }, name: { stringValue: '김가나' }, phone: { stringValue: '010-1111-2222' } }] });
  assert.strictEqual(res.body.ok, true);
  assert.strictEqual(res.body.wrote, true);
  const mon = calls.find(c => c.method === 'PATCH' && /_coupang_/.test(c.url));
  assert.ok(mon.url.includes('DID_coupang_' + D1.slice(0, 7)));
  const rj = mon.body.fields.cpRej.mapValue.fields[D1].mapValue.fields;
  assert.deepStrictEqual(rj['김가나'].arrayValue.values.slice(0, 3).map(v => v.doubleValue), [2, 1, 30.5]);
  assert.ok(rj['김가나2222'], '이름+끝 4자리로도 저장');
  assert.ok(!JSON.stringify(mon.body).includes('01011112222'), '연락처는 저장 안 함');
  const live = calls.find(c => c.method === 'PATCH' && /_cplive/.test(c.url));
  assert.ok(live.url.includes('lvDays.`' + D1 + '`'));
  const pd = JSON.parse(live.body.fields.lvDays.mapValue.fields[D1].stringValue);
  assert.strictEqual(pd.riders[0].u, 'U1');
  assert.strictEqual(pd.riders[0].rej, 2);
  assert.strictEqual(pd.bf, 1);
  assert.ok(!JSON.stringify(live.body).includes('01011112222'));
  const log = JSON.parse(live.body.fields.bfLog.stringValue);
  assert.deepStrictEqual([log[D1].n, log[D1].rej, log[D1].can, log[D1].w], [2, 2, 1, 1]);
  assert.ok(!('vals' in live.body.fields), '오늘 실시간 값은 건드리지 않음');
});

test('그날 이미 더 많이 쌓인 기록이 있으면 덮지 않는다', async () => {
  const prev = { date: D1, riders: [{ n: '김가나', done: 80 }] };
  const { res, calls } = await run({ past: { date: D1, riders } }, { cplive: { lvDays: { mapValue: { fields: { [D1]: { stringValue: JSON.stringify(prev) } } } } } });
  assert.strictEqual(res.body.wrote, false);
  assert.ok(!calls.some(c => c.method === 'PATCH' && /_coupang_/.test(c.url)));
  const live = calls.find(c => c.method === 'PATCH' && /_cplive/.test(c.url));
  assert.ok(!live.body.fields.lvDays);
  assert.strictEqual(JSON.parse(live.body.fields.bfLog.stringValue)[D1].w, 0);
});

test('붙여넣기로 넣은 거점 합이 더 크면 덮지 않는다', async () => {
  const month = { cpRejH: { mapValue: { fields: { [D1]: { mapValue: { fields: { '수영중앙': { arrayValue: { values: [{ doubleValue: 1 }, { doubleValue: 0 }, { doubleValue: 99 }] } } } } } } } } };
  const { res } = await run({ past: { date: D1, riders } }, { month });
  assert.strictEqual(res.body.wrote, false);
});

test('오늘·앞날·형식이 틀린 날짜는 받지 않는다', async () => {
  for (const d of [day(0), day(1), '12-25', day(-70)]) {
    const { res } = await run({ past: { date: d, riders } }, {});
    assert.strictEqual(res.status, 400, d);
  }
});

test('날짜 고르기 진단·화면 구조는 연락처를 가리고 저장한다', async () => {
  const { res, calls } = await run({ pick: { found: true, opts: ['12.25 6:00 ~ 12.26 5:59'], from: '2026-12-19' }, scan: { pages: [{ path: '/page/rider-performance', btn: ['전체', '010-1234-5678'] }] } }, {});
  assert.strictEqual(res.body.ok, true);
  const live = calls.find(c => c.method === 'PATCH' && /_cplive/.test(c.url));
  assert.ok(live.url.includes('cpPick') && live.url.includes('cpScan'));
  assert.strictEqual(JSON.parse(live.body.fields.cpPick.stringValue).from, '2026-12-19');
  assert.ok(!live.body.fields.cpScan.stringValue.includes('1234-5678'));
  assert.ok(!live.url.includes('lvDays'));
});
