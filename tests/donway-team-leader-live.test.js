// 팀장 관제 (사용자 2026-12-26 "기사정보에 팀장 등록된 인원은 실시간 시간대별 목표 수락률이랑 출근기사별 내용 볼 수 있게")
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const src = fs.readFileSync(path.join(__dirname, '..', 'donway-pages', 'index.html'), 'utf8');
const wk = fs.readFileSync(path.join(__dirname, '..', '_worker.js'), 'utf8');
function fn(name) {
  const i = src.indexOf('\nfunction ' + name + '(');
  assert.ok(i >= 0, name + ' 없음');
  let d = 0, j = src.indexOf('{', src.indexOf(')', i));
  for (let k = j; k < src.length; k++) { const c = src[k]; if (c === '{') d++; else if (c === '}') { d--; if (!d) return src.slice(i, k + 1); } }
  throw new Error(name);
}
const names = ['_accCol', '_clF', '_clAcc', '_clLive', '_clRdSt', '_clAttHtml', '_clTlHtml', '_ddLeader', '_ddLdSeg'];
const api = new Function('window', 'var esc=function(s){return String(s==null?"":s).replace(/[&<>"]/g,function(c){return {"&":"&amp;","<":"&lt;",">":"&gt;",\'"\':"&quot;"}[c];});};var _clTodayHtml=function(){return "[오늘]";},_clPeaksHtml=function(){return "[시간대]";};'
  + names.map(fn).join('\n') + '\nreturn {' + names.join(',') + '};')({});
const now = new Date().toISOString();
const TL = { at: now, hubs: ['수영중앙'], riders: [
  { n: '김가나', hs: ['수영중앙'], done: 31, rej: 1, can: 0, lp: 10, dp: 15, np: 6 },
  { n: '이다라', hs: ['수영중앙'], done: 22.4, rej: 4.8, can: 1 },
  { n: '한카타', hs: ['수영중앙'], done: 0, rej: 0, can: 0 }] };

test('팀장 화면: 거점 오늘·시간대별 + 오늘 나온 기사별(완료 많은 순), 기록 없는 기사는 아래 한 줄', () => {
  const h = api._clTlHtml(TL, { today: {} }, now);
  assert.ok(h.includes('[오늘]') && h.includes('[시간대]'));
  assert.ok(h.includes('출근 기사 2명') && h.includes('오늘 출근'));
  assert.ok(h.indexOf('김가나') < h.indexOf('이다라'));
  assert.ok(h.includes('90% 미달 1명')); // 이다라 22.4/(22.4+4.8)=82.4
  assert.ok(h.includes('82.4%') && h.includes('96.9%'));
  assert.ok(h.includes('점심 피크 10 · 저녁 피크 15 · 논피크 6'));
  assert.ok(h.includes('>한카타<i') && h.includes('>미출근</i>')); // 기록 없는 기사는 이름 옆에 미출근
  assert.ok(!h.includes('지금 상태')); // 상태 값이 없으면 지어내지 않음
  const hs = api._clTlHtml({ at: now, hubs: ['수영중앙'], riders: [{ n: '김가나', hs: ['수영중앙'], done: 3, rej: 0, can: 0, st: '배달 중' }, { n: '이다라', hs: ['수영중앙'], done: 2, rej: 0, can: 0, st: '온라인' }, { n: '한카타', hs: ['수영중앙'], done: 1, rej: 0, can: 0, st: '오프라인' }] }, null, now);
  assert.ok(hs.includes('지금 상태') && hs.includes('배달 중 1명') && hs.includes('대기 중 1명') && hs.includes('오프 1명'));
  // 구역 안에서 배달 중 · 대기 중 · 오프 줄로 따로 (사용자 2026-12-26 "제대로분리해 구역 배송중 대기중 오프")
  const at = api._clAttHtml([{ n: '가', hs: ['A'], st: '배달중' }, { n: '나', hs: ['B'], st: '온라인' }, { n: '다', hs: ['A', 'B'], st: '오프라인' }], [{ n: '라', hs: ['B'], st: '오프라인' }], 2);
  assert.ok(at.indexOf('>A<') < at.indexOf('>B<'));
  const bA = at.slice(at.indexOf('>A<'), at.indexOf('>B<')), bB = at.slice(at.indexOf('>B<'));
  assert.ok(bA.includes('배달 중 1') && bA.includes('대기 중 0') && bA.includes('오프 1') && bA.includes('가') && !bA.includes('나'));
  assert.ok(bB.includes('배달 중 0') && bB.includes('대기 중 1') && bB.includes('오프 2') && bB.includes('>라<i'));
  assert.ok(!h.includes('지금 접속'));
  const h2 = api._clTlHtml(TL, { today: {}, hubs: [{ n: '수영중앙', online: 2 }, { n: '동래중앙(Z)', online: 5 }] }, now);
  assert.ok(/지금 접속<\/div><b[^>]*>2</.test(h2));
});
test('수집이 멈췄으면 거점 카드 대신 안내, 기사별은 마지막 값', () => {
  const h = api._clTlHtml(TL, null, now);
  assert.ok(!h.includes('[오늘]') && h.includes('멈춰 있어요') && h.includes('김가나'));
});
test('거점이 없으면 안내만', () => {
  assert.ok(api._clTlHtml({ at: now, hubs: [], riders: [] }, null, now).includes('거점이 정해지지 않았어요'));
});
test('10명 넘으면 쪽 나눔', () => {
  const many = { at: now, hubs: ['수영중앙'], riders: Array.from({ length: 13 }, (_, i) => ({ n: '기사' + i, hs: ['수영중앙'], done: 20 - i, rej: 0, can: 0 })) };
  const h = api._clTlHtml(many, null, now);
  assert.ok(h.includes('1 / 2') && h.split('완료 <b').length - 1 === 10);
});
test('기사 정보: 팀장 칸', () => {
  assert.strictEqual(api._ddLeader({ dlvLeader: true }), true);
  assert.strictEqual(api._ddLeader({}), false);
  const h = api._ddLdSeg(true);
  assert.ok(/id="dd-ld-y" class="on"/.test(h) && /id="dd-ld-n" class=""/.test(h));
  assert.ok(src.includes("upd.dlvLeader=document.getElementById('dd-ld-y').classList.contains('on')"));
});
test('서버: 팀장에게만, 본인 거점 기사의 이름·건수만', () => {
  const i = wk.indexOf("path === '/api/cp-live' && method === 'GET'"), blk = wk.slice(i, wk.indexOf('\n    }\n', i));
  assert.ok(blk.includes('dlvLeader?.booleanValue === true'));
  assert.ok(blk.includes('if (!_clDealer && _clLead)'));
  assert.ok(blk.includes("return {n:_clBase0(x.o.n), hs:x.hs, done:x.o.done, rej:x.o.rej, can:x.o.can, lp:x.o.lp, dp:x.o.dp, np:x.o.np, st:x.o.st||''};"), '팀장에게 주는 칸이 이름·건수·상태뿐이어야 함');
  assert.ok(blk.includes('tlMy.includes(_clKey(h))'));
});
test('서버 팀장 묶음을 실제로 돌려 봄: 내 거점 기사만, 이름 끝 숫자·연락처·uid 없음, 팀장 아니면 없음', () => {
  const a = wk.indexOf('let _clTl = null;'), b = wk.indexOf('return new Response(JSON.stringify({ok:true,data:_clV', a);
  assert.ok(a > 0 && b > a);
  const run = new Function('_clDealer', '_clLead', '_clCamp', '_clMine', '_clR', '_clSites', '_clInReg',
    "const _clKey = x => String(x||'').replace(/\\([^)]*\\)/g,'').replace(/\\s+/g,''); const _clBase0 = n => String(n||'').replace(/\\d+$/,'').trim();\n" + wk.slice(a, b) + '\nreturn _clTl;');
  const R = { at: 'T', list: [
    { n: '김가나8206', u: 'uid1', p4: '8206', h: '수영중앙', hs: ['수영중앙'], done: 31, rej: 1, can: 0, lp: 10, dp: 15, np: 6 },
    { n: '박마바', u: 'uid2', h: '동래중앙(Z)', done: 18, rej: 0, can: 0 },
    { n: '정자차', hs: ['수영중앙', '동래중앙(Z)'], done: 9.6, rej: 2, can: 0 }] };
  const tl = run(false, true, '수영중앙', [], R, { 수영중앙: {} }, () => true);
  assert.deepStrictEqual(tl.hubs, ['수영중앙']);
  assert.deepStrictEqual(tl.riders.map((r) => r.n), ['김가나', '정자차']);
  assert.deepStrictEqual(Object.keys(tl.riders[0]).sort(), ['can', 'done', 'dp', 'hs', 'lp', 'n', 'np', 'rej', 'st']);
  assert.deepStrictEqual(tl.riders[1].hs, ['수영중앙']);
  assert.strictEqual(run(false, false, '수영중앙', [], R, {}, () => true), null); // 팀장 아님
  assert.strictEqual(run(true, true, '', [], R, {}, () => true), null); // 대리점 계정은 원래 화면
  assert.deepStrictEqual(run(false, true, '', [], R, {}, () => true), { at: 'T', hubs: [], riders: [] }); // 거점 모르는 팀장
});
test('기사 계정은 팀장 칸을 스스로 못 바꿈 (firestore.rules)', () => {
  const r = fs.readFileSync(path.join(__dirname, '..', 'firestore.rules'), 'utf8');
  assert.ok(r.includes("hasOnly(['fcmToken','fcmTokens','fcmUpdatedAt'])"));
});
test('팀장 앱 첫 화면에도 팀장 관제 자리', () => {
  assert.strictEqual(src.split('<div id="dw-tlmain">').length - 1, 2);
  assert.ok(src.includes("getElementById('dw-tlmain');if(tm)tm.innerHTML=_clTlMainHtml()"));
});
