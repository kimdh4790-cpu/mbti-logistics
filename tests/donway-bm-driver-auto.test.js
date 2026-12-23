// 배민 기사 앱 메인·배달정보를 자동 수집 숫자로 (2026-12-17, 사용자 '이 두 곳도 자동으로 들어오는 숫자로')
//  - 수집기: 라이더별 배달내역의 종류별·시간대별 상세를 6번째 칸으로 보냄 (tests/donway-bm-live-fetch.test.js)
//  - 서버: 월 누적(bmmonth)에 상세를 같이 쌓고, 기사에게는 본인 줄만 날짜별로 돌려줌 (/api/bm-live?days=1)
//  - 화면: 메인 = 시간대별 숫자가 있는 가장 최근 날, 배달정보 = 그 주(수~화) 합계
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const src = fs.readFileSync(path.join(__dirname, '..', 'donway-pages', 'index.html'), 'utf8');
const worker = fs.readFileSync(path.join(__dirname, '..', '_worker.js'), 'utf8');

const i0 = src.indexOf('function _bmAutoToday('), i1 = src.indexOf('function _dwHeadCount(', i0);
const ui = new Function(src.slice(i0, i1) + '\nreturn {_bmAutoToday,_bmAutoWeek,_bmAutoPeak,_bmAutoSum};')();
const at = (d, h) => Date.UTC(2026, 11, d, h - 9, 0);

test('화면: 오늘(06시 전은 전날)·주(수~화)', () => {
  assert.strictEqual(ui._bmAutoToday(at(17, 16)), '2026-12-17');
  assert.strictEqual(ui._bmAutoToday(at(17, 3)), '2026-12-16');
  assert.deepStrictEqual(ui._bmAutoWeek('2026-12-17'), ['2026-12-16', '2026-12-22']); // 목요일
  assert.deepStrictEqual(ui._bmAutoWeek('2026-12-16'), ['2026-12-16', '2026-12-22']); // 수요일 = 새 주 첫날
  assert.deepStrictEqual(ui._bmAutoWeek('2026-12-15'), ['2026-12-09', '2026-12-15']); // 화요일 = 주 마지막 날
  assert.deepStrictEqual(ui._bmAutoWeek('2026-12-17', -1), ['2026-12-09', '2026-12-15']);
});

const DAYS = [
  ['2026-12-14', 30, 5, 1, [25, 4, 1, 4, 1, 0, 1, 0, 0, 6, 8, 9, 7, 2]],
  ['2026-12-15', 10, 0, 0],
  ['2026-12-16', 56, 9, 2, [50, 5, 1, 8, 1, 0, 2, 0, 0, 12, 15, 17, 12, 3]],
  ['2026-12-17', 28, 1, 1, [26, 2, 0, 1, 0, 0, 1, 0, 0]], // 오늘: 실시간 수집이라 시간대별 없음
];
test('화면: 메인은 시간대별 숫자가 있는 가장 최근 날', () => {
  assert.deepStrictEqual(ui._bmAutoPeak(DAYS), { d: '2026-12-16', pc: { am: 12, pm: 15, eve: 17, ngt: 12, etc: 3 } });
  assert.strictEqual(ui._bmAutoPeak([DAYS[1], DAYS[3]]), null);
  assert.strictEqual(ui._bmAutoPeak(null), null);
});
test('화면: 배달정보는 그 주 합계, 종류별 구분 없는 날은 합계에만', () => {
  const w = ui._bmAutoSum(DAYS, '2026-12-16', '2026-12-22');
  assert.deepStrictEqual(w.completed, { total: 84, food: 76, store: 1, mart: 7 });
  assert.deepStrictEqual(w.rejected, { total: 10, food: 9, store: 0, mart: 1 });
  assert.deepStrictEqual(w.cancelled, { total: 3, food: 3, store: 0, mart: 0 });
  assert.strictEqual(w.n, 2); assert.strictEqual(w.last, '2026-12-17'); assert.strictEqual(w.part, false);
  const p = ui._bmAutoSum(DAYS, '2026-12-09', '2026-12-15');
  assert.strictEqual(p.completed.total, 40); assert.strictEqual(p.completed.food, 25); assert.strictEqual(p.part, true);
  assert.strictEqual(ui._bmAutoSum(DAYS, '2026-12-23', '2026-12-29').n, 0);
});
test('화면: 메인·배달정보가 자동 숫자를 읽고, 없으면 예전 값 그대로', () => {
  assert.ok(src.includes("var _ap=_bmAutoPeak(window._blMyDays),_apOn=!!(_ap&&(!_lt||_ap.d>_lt)),pcM=_apOn?_ap.pc:pc;"));
  assert.ok(src.includes("var _aD=completed,_aR=rejected,_aC=cancelled,_aNote='';"));
  assert.ok(src.includes("+detailBlock('SLA 거절',_aR)"));
  assert.ok(src.includes("(wantDays?'&days=1':'')"));
});

// ── 서버: 실제 처리 코드를 잘라 가짜 Firestore 로 돌림 ──
const fsVal = o => ({ fields: Object.fromEntries(Object.entries(o).map(([k, v]) => [k, { stringValue: typeof v === 'string' ? v : JSON.stringify(v) }])) });
const res = (st, j) => ({ ok: st < 300, status: st, json: async () => j });
function handler(a, b) {
  const i = worker.indexOf(a), j = worker.indexOf(b, i);
  assert.ok(i > 0 && j > i, 'not found ' + a);
  return new Function('path', 'method', 'url', 'request', 'env', 'verifyFirebaseToken', 'getAccessToken', 'requireDealerOf', 'fetch', 'Response', '_bmLiveSend',
    'return (async()=>{' + worker.slice(i, j) + '\nreturn null;})()');
}
class Resp { constructor(body, init) { this.body = body; this.status = (init && init.status) || 200; } }

test('서버: 기사에게는 본인 줄만, 지난 주 수요일~오늘, 두 거점은 합산', async () => {
  const realNow = Date.now; Date.now = () => at(17, 16);
  try {
    const month = { days: {
      '2026-12-08': { 서원A: [['me01', '박진수', 99, 9, 9]] }, // 범위 밖(지난 주 수요일 12/09 앞)
      '2026-12-14': { 서원A: [['me01', '박진수', 30, 5, 1, [25, 4, 1, 4, 1, 0, 1, 0, 0, 6, 8, 9, 7, 2]], ['other', '김다른', 70, 1, 0]] },
      '2026-12-16': { 서원A: [['ME01', '박진수', 40, 6, 1, [36, 3, 1, 5, 1, 0, 1, 0, 0, 9, 10, 12, 9, 2]]], 상당A: [['me01', '박진수', 16, 3, 1, [14, 2, 0, 3, 0, 0, 1, 0, 0, 3, 5, 5, 3, 1]], ['박진수', '박진수', 5, 0, 0]] },
      '2026-12-17': { 서원A: [['me01', '박진수', 28, 1, 1, [26, 2, 0, 1, 0, 0, 1, 0, 0]], ['other', '김다른', 12, 0, 0]] },
    } };
    const live = { vals: { slots: [] }, siteVals: {}, siteRiders: { 서원A: { at: 'x', list: [{ n: '박진수', id: 'me01', u: 'U1', done: 28, rej: 1, can: 1 }, { n: '김다른', id: 'other', u: 'U2', done: 12 }] } } };
    const nov = { days: { '2026-11-29': { 서원A: [['me01', '박진수', 100, 3, 0], ['other', '김다른', 44, 0, 0]] }, '2026-11-30': { 서원A: [['me01', '박진수', 50, 1, 0]] } } };
    let patched = null, meExtra = {}, readsAt = 0; const reads = [];
    const fetch = async (u, opt) => {
      if (opt && opt.method === 'PATCH') { patched = JSON.parse(opt.body).fields; readsAt = reads.length; return res(200, {}); }
      reads.push(u);
      if (/:runQuery$/.test(u)) return res(200, [{ document: { name: 'projects/x/databases/(default)/documents/drivers/drv1', fields: Object.assign({ dealerId: { stringValue: 'D1' }, uid: { stringValue: 'U1' }, name: { stringValue: '박진수' } }, meExtra) } }]);
      if (/D1_bmlive/.test(u)) return res(200, fsVal(live));
      if (/D1_bmmonth_2026-12/.test(u)) return res(200, fsVal(month));
      if (/D1_bmmonth_2026-11/.test(u)) return res(200, fsVal(nov));
      return res(404, {});
    };
    const run = handler("if (path === '/api/bm-live' && method === 'GET') {", "if (path === '/api/bm-live-push' && method === 'POST') {");
    const call = async (qs) => JSON.parse((await run('/api/bm-live', 'GET', new URL('https://x/api/bm-live?dealerId=D1' + qs), {}, {}, async () => ({ uid: 'U1' }), async () => 't', async () => null, fetch, Resp)).body);
    const r = await call('&days=1');
    assert.deepStrictEqual(r.days, [
      ['2026-12-14', 30, 5, 1, [25, 4, 1, 4, 1, 0, 1, 0, 0, 6, 8, 9, 7, 2]],
      ['2026-12-16', 61, 9, 2, [50, 5, 1, 8, 1, 0, 2, 0, 0, 12, 15, 17, 12, 3]], // 이름으로 적힌 줄(5건)도 본인 것(대리점 화면과 같은 기준)
      ['2026-12-17', 28, 1, 1, [26, 2, 0, 1, 0, 0, 1, 0, 0]],
    ]);
    assert.deepStrictEqual(r.mon, ['all', 218 + 150, 4 + 2], '이름 옆 총 건수 = 재직 중 전체: 12월(99 + 30 + 61 + 28) + 11월 150건(2일)');
    assert.deepStrictEqual(JSON.parse(patched.bmTotPrev.stringValue).n, 150, '지난 달들 합계는 기사 문서에 적어 둠');
    patched = null; meExtra = { bmTotPrev: { stringValue: JSON.stringify({ v: 2, f: '', m: '2026-11', n: 1000, d: 20, at: new Date(at(17, 10)).toISOString() }) } };
    assert.deepStrictEqual((await call('&days=1')).mon, ['all', 218 + 1000, 24], '하루 안에는 적어 둔 값을 쓰고 지난 달을 다시 읽지 않음');
    assert.strictEqual(patched, null);
    assert.ok(!reads.slice(readsAt).some(u => /2026-11/.test(u)));
    assert.ok(!JSON.stringify(r.days).includes('70') && !JSON.stringify(r).includes('김다른'), '다른 기사 숫자는 안 보냄');
    assert.strictEqual((await call('')).days, null, 'days=1 없으면 월 누적을 읽지 않음');
  } finally { Date.now = realNow; }
});

test('서버: 아이디가 없으면 같은 이름 기사가 한 명일 때만 이름으로 찾음', async () => {
  const realNow = Date.now; Date.now = () => at(17, 16);
  try {
    const month = { days: { '2026-12-16': { 서원A: [['박진수', '박진수', 20, 2, 0]] } } };
    const mk = same => async (u, opt) => {
      if (/:runQuery$/.test(u)) {
        const q = JSON.parse(opt.body).structuredQuery;
        if (q.where.compositeFilter) return res(200, Array.from({ length: same }, () => ({ document: { fields: {} } })));
        return res(200, [{ document: { fields: { dealerId: { stringValue: 'D1' }, uid: { stringValue: 'U1' }, name: { stringValue: '박진수' } } } }]);
      }
      if (/D1_bmlive/.test(u)) return res(200, fsVal({ vals: {}, siteRiders: {} }));
      if (/D1_bmmonth_2026-12/.test(u)) return res(200, fsVal(month));
      return res(404, {});
    };
    const run = handler("if (path === '/api/bm-live' && method === 'GET') {", "if (path === '/api/bm-live-push' && method === 'POST') {");
    const call = async f => JSON.parse((await run('/api/bm-live', 'GET', new URL('https://x/api/bm-live?dealerId=D1&days=1'), {}, {}, async () => ({ uid: 'U1' }), async () => 't', async () => null, f, Resp)).body);
    assert.deepStrictEqual((await call(mk(1))).days, [['2026-12-16', 20, 2, 0, null]]);
    assert.deepStrictEqual((await call(mk(2))).days, [], '동명이인이 있으면 이름으로는 안 줌');
  } finally { Date.now = realNow; }
});

test('서버: 지난 날짜 채우기 — 합계가 같아도 상세가 더 자세하면 바꿈, 작은 값으로는 안 덮음', async () => {
  const realNow = Date.now; Date.now = () => at(17, 16);
  try {
    const sec = 'a'.repeat(64);
    const hash = require('crypto').createHash('sha256').update(sec).digest('hex');
    let month = { days: {
      '2026-12-15': { 서원A: [['me01', '박진수', 30, 5, 1]] },
      '2026-12-16': { 서원A: [['me01', '박진수', 60, 9, 2, [50, 9, 1, 8, 1, 0, 2, 0, 0]]] },
    } };
    let saved = null;
    const fetch = async (u, opt) => {
      if (/D1_bmlive/.test(u)) return res(200, { fields: { pushKeyHash: { stringValue: hash } } });
      if (/D1_bmmonth_2026-12/.test(u)) { if (opt && opt.method === 'PATCH') { saved = JSON.parse(JSON.parse(opt.body).fields.days.stringValue); return res(200, {}); } return res(200, fsVal(month)); }
      return res(404, {});
    };
    const run = handler("if (path === '/api/bm-live-push' && method === 'POST') {", "if (path === '/api/bm-live-send' && method === 'POST') {");
    const det14 = [25, 4, 1, 4, 1, 0, 1, 0, 0, 6, 8, 9, 7, 2];
    const body = { hist: { site: '서원A', days: {
      '2026-12-15': [['me01', '박진수', 30, 5, 1, det14]],                              // 합계 같음 + 상세 생김 → 바꿈
      '2026-12-16': [['me01', '박진수', 40, 9, 2, det14]],                              // 합계가 더 작음 → 그대로
      '2026-12-17': [['me01', '박진수', 99, 0, 0, det14]],                              // 오늘 → 안 건드림
      '2026-12-14': [['me01', '박진수', 12, 1, 0, [1, 2, 'x']]],                         // 새 날, 이상한 상세는 버림
    } } };
    const request = { headers: { get: k => (k === 'X-Bm-Key' ? 'D1.' + sec : '') }, json: async () => body };
    const out = JSON.parse((await run('/api/bm-live-push', 'POST', new URL('https://x/api/bm-live-push'), request, {}, null, async () => 't', null, fetch, Resp)).body);
    assert.deepStrictEqual(out.filled, ['2026-12-14', '2026-12-15']);
    assert.deepStrictEqual(saved['2026-12-15'].서원A, [['me01', '박진수', 30, 5, 1, det14]]);
    assert.deepStrictEqual(saved['2026-12-16'], month.days['2026-12-16']);
    assert.deepStrictEqual(saved['2026-12-14'].서원A, [['me01', '박진수', 12, 1, 0]]);
    assert.ok(!saved['2026-12-17']);
  } finally { Date.now = realNow; }
});

test('서버: 실시간 수집도 종류별 상세를 그날 칸에 같이 쌓음', () => {
  assert.ok(worker.includes("if (Array.isArray(R.det) && R.det.length === 9) o.det = R.det.map("));
  assert.ok(worker.includes("if (Array.isArray(o.det)) x.push(o.det); return x; });"));
});

// ── 기사 이름 옆 총 건수·알림 켜고 끄기 (2026-12-17 '기사 이름 옆에 데이터상 총 건수만, 알림 ON,OFF 기능') ──
test('화면: 이름 옆 총 건수는 자동 수집 기록이 있을 때만', () => {
  const f = new Function(src.slice(src.indexOf('function _dwHeadCount('), src.indexOf('function _dwPushOn(')) + '\nreturn _dwHeadCount;')();
  assert.ok(f(['all', 1325, 9]).includes('>총 1,325건<'));
  assert.strictEqual(f(['all', 0, 0]), '');
  assert.strictEqual(f(null), '');
  assert.ok(src.includes("+(showBm?_dwHeadCount(window._blMyMon):'')+'</div>'+_dwPushSw()+'</div>'"));
});
test('서버: 알림 끄면 토큰을 비우고, 꺼 둔 동안 자동 재등록은 안 받고, 직접 켤 때만 다시 저장', async () => {
  const doc = { name: 'projects/x/databases/(default)/documents/drivers/a', fields: { uid: { stringValue: 'U1' }, fcmToken: { stringValue: 't'.repeat(30) } } };
  const fetch = async (u, opt) => {
    if (/:runQuery$/.test(u)) return res(200, [{ document: doc }]);
    if (opt && opt.method === 'PATCH') { Object.assign(doc.fields, JSON.parse(opt.body).fields); return res(200, {}); }
    return res(404, {});
  };
  const run = handler("if ((path === '/api/bm-statement-read' || path === '/api/driver-fcm-token'", "if (path === '/api/my-stmt-history' && method === 'GET') {");
  const call = async body => JSON.parse((await run('/api/driver-fcm-token', 'POST', new URL('https://x/api/driver-fcm-token'), { clone: () => ({ json: async () => body }) }, {}, async () => ({ uid: 'U1' }), async () => 't', async () => null, fetch, Resp)).body);
  const T2 = 'n'.repeat(30);
  assert.deepStrictEqual(await call({ state: true }), { ok: true, off: false, has: true });
  assert.strictEqual((await call({ off: true })).off, true);
  assert.strictEqual(doc.fields.fcmToken.stringValue, ''); assert.strictEqual(doc.fields.pushOff.booleanValue, true);
  assert.deepStrictEqual(await call({ token: T2 }), { ok: true, off: true, updated: 0 }); // 앱이 자동으로 보내는 재등록
  assert.strictEqual(doc.fields.fcmToken.stringValue, '', '꺼 둔 동안은 토큰이 다시 들어가지 않음');
  assert.deepStrictEqual(await call({ state: true }), { ok: true, off: true, has: false });
  assert.strictEqual((await call({ on: true, token: T2 })).off, false);
  assert.strictEqual(doc.fields.fcmToken.stringValue, T2); assert.strictEqual(doc.fields.pushOff.booleanValue, false);
  assert.strictEqual((await call({ token: 'x'.repeat(30) })).updated, 1); // 켜져 있으면 예전처럼 저장
  assert.strictEqual((await call({ on: true, token: 'short' })).ok, false);
  // 로그아웃하는 기기 토큰 떼기: 저장된 토큰과 같을 때만 비우고, 알림 켜짐 상태는 그대로
  const T3 = 'x'.repeat(30);
  assert.deepStrictEqual(await call({ detach: true, token: 'o'.repeat(30) }), { ok: true, detached: 0 });
  assert.strictEqual(doc.fields.fcmToken.stringValue, T3, '다른 기기 토큰이면 안 건드림');
  assert.deepStrictEqual(await call({ detach: true, token: T3 }), { ok: true, detached: 1 });
  assert.strictEqual(doc.fields.fcmToken.stringValue, ''); assert.strictEqual(doc.fields.pushOff.booleanValue, false);
});
test('서버: 알림은 drivers.fcmToken 이 있는 기사에게만 감(끄면 비워지므로 안 감)', () => {
  assert.ok(worker.includes("const t = f.fcmToken?.stringValue||'';\n    if (!t || seen.has(t)) continue;"));
  assert.ok(worker.includes("const _bnT = _bnF.fcmToken?.stringValue||'';\n          if (_bnT) _bnTokens[_bnU||_bnI] = _bnT;"));
});

// 대리점에서 기사별 알림 켜기·끄기 (사용자 2026-12-17): 기사 앱 스위치와 같은 값(drivers.pushOff)
test('대리점: 기사별 알림 스위치 — 끄면 pushOff+폰 떼기, 켜면 pushOff 만 풀기', async () => {
  const a = src.indexOf('function _ddPushOff('), b = src.indexOf('window._ddPushReset=function(id){');
  const upd = [], toasts = [];
  const window = { _ddAll: [{ _id: 'd1', name: '가', fcmToken: 'tok' }, { _id: 'd2', name: '나', pushOff: true }] };
  const doc = id => ({ update: u => { upd.push([id, u]); return Promise.resolve(); } });
  const env = { window, esc: x => String(x), toast: m => toasts.push(m), _ddEdit() {}, _db: { collection: () => ({ doc }) }, firebase: { firestore: { FieldValue: { delete: () => 'DEL' } } } };
  const f = new Function(...Object.keys(env), src.slice(a, b) + '\nreturn {_ddPushCard,_ddPushOff};')(...Object.values(env));
  assert.match(f._ddPushCard('d1', window._ddAll[0]), /aria-checked="true"[\s\S]*알림이 가고 있어요/);
  assert.match(f._ddPushCard('d2', window._ddAll[1]), /aria-checked="false"[\s\S]*가지 않아요/);
  assert.match(f._ddPushCard('d3', {}), /아직 알림을 허용한 폰이 없어요/);
  window._ddPushToggle('d1'); await new Promise(r => setTimeout(r, 5));
  assert.strictEqual(upd[0][1].pushOff, true); assert.strictEqual(upd[0][1].fcmToken, ''); assert.strictEqual(window._ddAll[0].pushOff, true);
  window._ddPushToggle('d2'); await new Promise(r => setTimeout(r, 5));
  assert.strictEqual(upd[1][1].pushOff, false); assert.ok(!('fcmToken' in upd[1][1]));
  assert.strictEqual(toasts.length, 2);
  assert.ok(!src.includes("+_ddPushCard(id,d)"), '기사 정보 안 카드는 뺌(이름 옆 스위치만)');
  assert.ok(src.includes("onclick=\"_ddPushToggle(\\''+esc(d._id)+'\\',1)\""), '목록 이름 옆 스위치');
});
test('수집기: --backfill 은 90일까지', () => {
  assert.ok(fs.readFileSync(path.join(__dirname, '..', 'bm-live-fetch', 'fetch.js'), 'utf8').includes('Math.min(90, +bfM[1])'));
});

// 대리점 '전체 기간(총 건수)' + 총 건수 직접 고치기 (사용자 2026-12-17)
test('서버: 대리점이 직접 고친 건수(bmtotadj)를 본인 총 건수에 더함, 다른 기사 것은 안 더함', async () => {
  const realNow = Date.now; Date.now = () => at(17, 16);
  try {
    const month = { days: { '2026-12-16': { 서원A: [['ME01', '박진수', 40, 6, 1], ['other', '김다른', 70, 1, 0]] } } };
    let adj = { me01: 300, other: 999 };
    const fetch = async (u, opt) => {
      if (opt && opt.method === 'PATCH') return res(200, {});
      if (/:runQuery$/.test(u)) return res(200, [{ document: { name: 'projects/x/databases/(default)/documents/drivers/drv1', fields: { dealerId: { stringValue: 'D1' }, uid: { stringValue: 'U1' }, name: { stringValue: '박진수' }, bmUserId: { stringValue: 'me01' } } } }]);
      if (/D1_bmlive/.test(u)) return res(200, fsVal(Object.assign({ vals: {}, siteVals: {}, siteRiders: {} }, adj ? { totAdj: adj } : {})));
      if (/D1_bmmonth_2026-12/.test(u)) return res(200, fsVal(month));
      return res(404, {});
    };
    const run = handler("if (path === '/api/bm-live' && method === 'GET') {", "if (path === '/api/bm-live-push' && method === 'POST') {");
    const call = async () => JSON.parse((await run('/api/bm-live', 'GET', new URL('https://x/api/bm-live?dealerId=D1&days=1'), {}, {}, async () => ({ uid: 'U1' }), async () => 't', async () => null, fetch, Resp)).body);
    assert.deepStrictEqual((await call()).mon, ['all', 340, 1]);
    adj = { me01: -100 }; assert.deepStrictEqual((await call()).mon, ['all', 0, 1], '0 아래로는 안 내려감');
    adj = null; assert.deepStrictEqual((await call()).mon, ['all', 40, 1]);
  } finally { Date.now = realNow; }
});
test('대리점: 전체 기간은 달마다 읽어 모으고, 고친 건수는 자동 합계에 더해 보여 줌', async () => {
  const a = src.indexOf('function _blMonSum('), b = src.indexOf('window._blAdjEdit=');
  const docs = { 'D1_bmmonth_2026-12': { days: JSON.stringify({ '2026-12-16': { 서원A: [['me01', '박진수', 40, 6, 1], ['other', '김다른', 70, 1, 0]] } }) },
    'D1_bmmonth_2026-10': { days: JSON.stringify({ '2026-10-03': { 서원A: [['me01', '박진수', 10, 0, 0]] } }) },
    'D1_bmmonth_2026-07': { days: JSON.stringify({ '2026-07-01': { 서원A: [['me01', '박진수', 500, 0, 0]] } }) } };
  const _db = { collection: () => ({ doc: id => ({ get: async () => ({ exists: !!docs[id], data: () => docs[id] }) }) }) };
  const realNow = Date.now; Date.now = () => at(17, 16);
  try {
    const f = new Function('_db', 'window', src.slice(a, b) + '\nreturn {_blMonSum,_blMonAll,_blAdjApply,_blMonNow};')(_db, {});
    assert.strictEqual(f._blMonNow(), '2026-12');
    const days = await f._blMonAll('D1');
    assert.deepStrictEqual(Object.keys(days).sort(), ['2026-10-03', '2026-12-16'], '11월 한 달 비어도 이어 읽고, 두 달 연속 비면 멈춤(7월은 안 읽음)');
    const R = f._blAdjApply(f._blMonSum(days, ''), { me01: 300 });
    assert.deepStrictEqual(R.list.map(o => [o.n, o.done, o.auto, o.adj || 0]), [['박진수', 350, 50, 300], ['김다른', 70, 70, 0]]);
    assert.strictEqual(R.tot.done, 420);
  } finally { Date.now = realNow; }
});

// 주별 기록 > 기사별 보기에 기사 앱과 같은 총 건수 + 고치기 (사용자 2026-12-17 '여기가 아니고?')
test('주별 기록 기사별 보기: 자동 수집 줄을 키·이름으로 맞춰 총 건수(고친 건수 포함)를 붙임', () => {
  const a = src.indexOf('function _blAdjKey('), a2 = src.indexOf('function _blAdjLoad(');
  const b = src.indexOf('function _bsTotMatch('), b2 = src.indexOf('window._bsTotEdit=');
  const f = new Function(src.slice(a, a2) + src.slice(b, b2) + '\nreturn _bsTotMatch;')();
  const ord = [{ nm: '박진수', wk: [{ x: { k: 'ME01' } }] }, { nm: '김다른', wk: [{ x: { k: 'zz' } }] }, { nm: '없는이', wk: [{ x: { k: 'q' } }] }];
  const list = [{ k: 'me01', n: '박진수', done: 800 }, { k: '박진수', n: '박진수', done: 54 }, { k: 'other', n: '김다른', done: 70 }];
  f(ord, list, { me01: 100, 박진수: 5 });
  assert.deepStrictEqual(ord[0].tot, { k: 'me01', auto: 854, adj: 105, n: 959, base: 859 });
  assert.deepStrictEqual(ord[1].tot, { k: 'other', auto: 70, adj: 0, n: 70, base: 70 });
  assert.strictEqual(ord[2].tot, null);
  assert.ok(src.includes('<th>총 건수</th><th>엑셀 주 합계</th>'));
});

// 총 건수는 처음 올린 주 정산 파일의 주부터 셈, 대리점이 고친 값·시작일은 실시간 문서에 둠 (사용자 2026-12-17)
test('서버: totFrom 앞 날짜는 총 건수에 안 넣고, 지난 날짜가 새로 채워지면 적어 둔 지난 달 합계를 다시 셈', async () => {
  const realNow = Date.now; Date.now = () => at(17, 16);
  try {
    const dec = { days: { '2026-12-16': { 서원A: [['me01', '박진수', 40, 6, 1]] } } };
    const nov = { days: { '2026-11-05': { 서원A: [['me01', '박진수', 500, 0, 0]] }, '2026-11-20': { 서원A: [['me01', '박진수', 100, 3, 0]] } } };
    let live = { vals: {}, siteVals: {}, siteRiders: {}, totFrom: '2026-11-11' }, me = {}, patched = null;
    const fetch = async (u, opt) => {
      if (opt && opt.method === 'PATCH') { patched = JSON.parse(JSON.parse(opt.body).fields.bmTotPrev.stringValue); return res(200, {}); }
      if (/:runQuery$/.test(u)) return res(200, [{ document: { name: 'projects/x/databases/(default)/documents/drivers/drv1', fields: Object.assign({ dealerId: { stringValue: 'D1' }, uid: { stringValue: 'U1' }, name: { stringValue: '박진수' }, bmUserId: { stringValue: 'me01' } }, me) } }]);
      if (/D1_bmlive/.test(u)) return res(200, fsVal(live));
      if (/D1_bmmonth_2026-12/.test(u)) return res(200, fsVal(dec));
      if (/D1_bmmonth_2026-11/.test(u)) return res(200, fsVal(nov));
      return res(404, {});
    };
    const run = handler("if (path === '/api/bm-live' && method === 'GET') {", "if (path === '/api/bm-live-push' && method === 'POST') {");
    const call = async () => JSON.parse((await run('/api/bm-live', 'GET', new URL('https://x/api/bm-live?dealerId=D1&days=1'), {}, {}, async () => ({ uid: 'U1' }), async () => 't', async () => null, fetch, Resp)).body);
    assert.deepStrictEqual((await call()).mon, ['all', 140, 2], '11/05(시작일 앞)는 빼고 11/20 + 12/16');
    assert.deepStrictEqual([patched.v, patched.f, patched.n], [2, '2026-11-11', 100]);
    // 예전 방식으로 적어 둔 값(v 없음)·시작일이 다른 값·채우기 전에 적어 둔 값은 버리고 다시 셈
    const old = at(17, 15);
    for (const c of [{ m: '2026-11', n: 0, d: 0 }, { v: 2, f: '', m: '2026-11', n: 0, d: 0 }]) { me = { bmTotPrev: { stringValue: JSON.stringify(Object.assign({ at: new Date(old).toISOString() }, c)) } }; assert.strictEqual((await call()).mon[1], 140); }
    me = { bmTotPrev: { stringValue: JSON.stringify({ v: 2, f: '2026-11-11', m: '2026-11', n: 7, d: 1, at: new Date(old).toISOString() }) } };
    assert.strictEqual((await call()).mon[1], 47, '멀쩡한 값은 그대로 씀');
    live = Object.assign({}, live, { histAt: new Date(at(17, 15) + 60000).toISOString() });
    assert.strictEqual((await call()).mon[1], 140, '그 뒤 지난 날짜가 채워졌으면 다시 셈');
  } finally { Date.now = realNow; }
});
test('대리점: 시작일 앞 날짜는 총 건수 계산에서 빼고, 고친 값은 실시간 문서 칸에 저장', () => {
  const a = src.indexOf('function _blTotDays('), b = src.indexOf('function _blAdjApply(');
  const window = { _blTotFrom: '2026-11-11' };
  const f = new Function('window', src.slice(a, b) + '\nreturn _blTotDays;')(window);
  assert.deepStrictEqual(Object.keys(f({ '2026-11-05': 1, '2026-11-11': 1, '2026-12-01': 1 })), ['2026-11-11', '2026-12-01']);
  window._blTotFrom = ''; assert.strictEqual(Object.keys(f({ '2026-11-05': 1 })).length, 1);
  assert.ok(src.includes("doc(did+'_bmlive').set({totAdj:JSON.stringify(adj)},{merge:true})"));
  assert.ok(!src.includes("_bmtotadj')"));
  assert.ok(worker.includes('fields:{histAt:{stringValue:_bpNow}}'));
});
