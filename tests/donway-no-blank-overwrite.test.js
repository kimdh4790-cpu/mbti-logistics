// 읽기 실패 때 빈 값·기본값으로 덮어쓰지 않기 (2026-12-11, 스레드 "배달대행 코드 점검하고 배민·이츠 분리")
//  - 기사 앱 자료(dw_driver_stats): 서버가 읽기 실패를 '자료 없음'으로 답하면 배민 발송이 메모·읽음 표시·선정산 줄을 지움
//  - 배민 설정(bm_cfg)·이츠 설정(companies.dwEatsCfg): 못 불러온 채로 저장하면 이벤트·거점 단가·기사 연결이 기본값으로 바뀜
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const src = fs.readFileSync(path.join(__dirname, '..', 'donway-pages', 'index.html'), 'utf8');
const worker = fs.readFileSync(path.join(__dirname, '..', '_worker.js'), 'utf8');
const cut = (a, b) => { const i = src.indexOf(a), j = src.indexOf(b, i); if (i < 0 || j < 0) throw new Error('not found ' + a); return src.slice(i, j); };

test('서버: 문서 없음(404)만 자료 없음, 다른 읽기 실패는 ok:false', () => {
  const i = worker.indexOf("if (path === '/api/delivery-driver-stats')"), blk = worker.slice(i, worker.indexOf("if (method === 'POST')", i));
  assert.ok(blk.includes("if (res.status === 404) return new Response(JSON.stringify({ok:true,data:null})"));
  assert.ok(blk.includes("if (!res.ok) return new Response(JSON.stringify({ok:false"));
});
test('화면: 기사 앱 자료 읽기 실패면 멈춤, 없으면 빈 값', () => {
  const f = new Function(cut('function _dwStatsCur(', 'function _dwStatsPost(') + '\nreturn _dwStatsCur;')();
  assert.throws(() => f({ ok: false, error: 'read 503' }), /읽지 못했어요/);
  assert.throws(() => f(null));
  assert.deepStrictEqual(f({ ok: true, data: null }), {});
  assert.deepStrictEqual(f({ ok: true, data: { memo: 'x' } }), { memo: 'x' });
});
test('읽은 값을 다시 저장하는 곳은 모두 _dwStatsCur를 거침 (빈 값 대체 금지)', () => {
  assert.ok(!/_dwStatsGet\([^)]*\)\.then\(function\(res\)\{\s*var cur=\(res&&res\.data\)\|\|\{\}/.test(src));
  assert.ok(!src.includes('var cur=res&&res.data;if(!cur||!cur.bmDays)return;'));
  assert.ok((src.match(/_dwStatsCur\(res\)/g) || []).length >= 5);
});
test('배민 설정을 못 불러왔으면 저장하지 않음', async () => {
  const win = { _bsCfgErr: 1, _bsCfg: null };
  let wrote = 0;
  const save = new Function('window', '_bsC', '_bsCfgRef', cut('function _bsSaveCfgObj(', 'window._bsSaveCfg=') + '\nreturn _bsSaveCfgObj;')(win, () => ({ tiers: [], map: {}, plat: {} }), () => ({ set() { wrote++; return Promise.resolve(); } }));
  await assert.rejects(save({ map: { a: 'u1' } }), /불러오지 못해/);
  assert.strictEqual(wrote, 0);
  win._bsCfgErr = 0;
  await save({ map: { a: 'u1' } });
  assert.strictEqual(wrote, 1);
  assert.strictEqual((src.match(/window\._bsCfgErr=1;/g) || []).length, 2, '설정 불러오는 두 곳 모두 실패 표시');
});
test('이츠 설정 저장 3곳은 회사 문서를 새로 읽은 뒤 고침', () => {
  for (const a of ['window._dwEatsInlineSave=', 'function _dwRefSaveEvs(', 'window._dwEvRefSave=']) {
    const blk = cut(a, '\n}');
    assert.ok(blk.includes('_dwEatsCfgSync(did).then('), a);
  }
});
test("이츠 '그 날부터 마진 %'가 주석에 묻히지 않고 저장됨", () => {
  assert.ok(src.includes("\n  var nfp=document.getElementById('dw-in-nfp');if(nfp)nc.nfPct="));
  assert.ok(!src.includes('(2026-12-11)var nfp='));
});
