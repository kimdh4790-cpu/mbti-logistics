// DONWAY — 이츠 주 정산서 기사별 [알림 보내기] (사용자 2026-12-17 "익일은 알림보내기 있는데 주정산은 없네")
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const src = fs.readFileSync(path.join(__dirname, '..', 'donway-pages', 'index.html'), 'utf8');
const body = src.slice(src.indexOf('function _cpWkNotiBtn(name){'), src.indexOf('function _cpNotiBtn(name,kind,ds,lbl){'));

function env(o) {
  o = o || {};
  const log = { posts: [], notify: [], sets: [], bank: [], toasts: [], rerender: 0 };
  const window = { _cpWkSel: 'wk' in o ? o.wk : '2026-12-09', _dwSettleYm: '2026-12', _cpDayNoti: o.noti || {},
    _dwDeliveryResults: [{ name: '윤동진8127', net: 236869 }, { name: '류근복8921', net: 100000 }] };
  const docRef = (id) => ({ set: (v, m) => { log.sets.push({ id, v, m }); return Promise.resolve(); }, get: () => Promise.resolve({ exists: false, data: () => ({}) }) });
  const ctx = {
    window, log,
    _dwIsDriverAcct: () => !!o.driver, _dwIsMoidam: () => true, _CU: { uid: 'D1' }, esc: (s) => String(s), _DP_CHK: '[v]', _bsWhen: () => '방금',
    _bsW: (n) => Math.round(n).toLocaleString(), _cpWkLbl: () => '12.09(수)~12.15(화)', confirm: () => o.confirm !== false, toast: (m) => log.toasts.push(m),
    _db: { collection: (c) => c === 'drivers' ? { where: () => ({ get: () => Promise.resolve({ forEach: () => {} }) }) } : { doc: docRef } },
    _dwCpeTargets: (rs) => ({ list: (o.noAcct ? [] : rs.map((r, i) => ({ au: 'U' + i, name: r.name, stmt: { name: r.name, net: r.net, pay: r.net } }))), miss: [], dup: [] }),
    _dwStatsGet: () => Promise.resolve({ ok: true, data: { cpeStmt: JSON.stringify({ daily: [{ date: '2026-12-10' }] }) } }),
    _dwStatsCur: (res) => res.data, _dwRefMerge: (a) => a, _dwPeriodStr: () => '2026-12',
    _dwStatsPost: (b) => { log.posts.push(b); return Promise.resolve({ ok: true }); },
    _auth: { currentUser: { getIdToken: () => Promise.resolve('tok') } },
    fetch: (u, q) => { log.notify.push(JSON.parse(q.body)); return Promise.resolve({ json: () => Promise.resolve({ ok: true }) }); },
    _shRef: (id) => docRef('D1_' + id), _bkAutoWeekly: (...a) => { log.bank.push(a); }, _cpRerender: () => { log.rerender++; },
  };
  const names = Object.keys(ctx);
  const fn = new Function(...names, body + '\nreturn {btn:_cpWkNotiBtn,send:window._cpWkNotify};')(...names.map((k) => ctx[k]));
  return Object.assign(fn, { log, window });
}
const wait = () => new Promise((r) => setTimeout(r, 20));

test('주를 골랐을 때만 버튼이 나오고, 보낸 기사는 알림 보냄으로 바뀜', () => {
  assert.strictEqual(env({ wk: '' }).btn('윤동진8127'), '');
  assert.strictEqual(env({ driver: true }).btn('윤동진8127'), '');
  assert.match(env().btn('윤동진8127'), /알림 보내기/);
  assert.match(env({ noti: { 'w:2026-12-09|윤동진8127': '2026-12-17T00:00:00Z' } }).btn('윤동진8127'), /알림 보냄/);
});
test('누른 기사 한 명에게만 주 정산서 저장 + 알림, 전체 보내기 기록은 안 건드림', async () => {
  const e = env();
  e.send('윤동진8127');await wait();
  assert.strictEqual(e.log.posts.length, 1);
  const st = JSON.parse(e.log.posts[0].cpeStmt);
  assert.strictEqual(e.log.posts[0].driverUid, 'U0');
  assert.strictEqual(st.wk, '2026-12-09');assert.strictEqual(st.wkEnd, '2026-12-15');assert.ok(st.sentAt);
  assert.deepStrictEqual(st.daily, [{ date: '2026-12-10' }]); // 이미 보낸 익일 정산서 유지
  assert.strictEqual(e.log.posts[0].cpeReadAt, '');
  assert.deepStrictEqual(e.log.notify[0].uids, ['U0']);
  assert.ok(e.window._cpDayNoti['w:2026-12-09|윤동진8127']);
  assert.ok(!e.log.sets.some((s) => s.v && s.v.cpeSentW));
  assert.strictEqual(e.log.bank[0][2].length, 1);assert.strictEqual(e.log.bank[0][2][0].amt, 236869);
  assert.strictEqual(e.log.rerender, 1);
});
test('취소하거나 앱 가입이 없는 기사는 아무것도 안 보냄', async () => {
  const a = env({ confirm: false });a.send('윤동진8127');await wait();
  assert.strictEqual(a.log.posts.length, 0);assert.strictEqual(a.log.notify.length, 0);
  const b = env({ noAcct: true });b.send('윤동진8127');await wait();
  assert.strictEqual(b.log.posts.length, 0);assert.strictEqual(b.log.notify.length, 0);
  assert.match(b.log.toasts.join(), /가입이 안 돼/);
});
