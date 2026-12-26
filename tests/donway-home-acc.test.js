// 대시보드 실시간 수락률 (배달대행 전용 대리점, 2026-12-17): 인사말 아래는 수락률만
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const src = fs.readFileSync(path.join(__dirname, '..', 'donway-pages', 'index.html'), 'utf8');
function fn(name) {
  const i = src.indexOf('\nfunction ' + name + '(');
  assert.ok(i >= 0, name + ' 없음');
  let d = 0, j = src.indexOf('{', src.indexOf(')', i));
  for (let k = j; k < src.length; k++) { const c = src[k]; if (c === '{') d++; else if (c === '}') { d--; if (!d) return src.slice(i, k + 1); } }
  throw new Error(name);
}
const names = ['_accCol', '_clF', '_clAcc', '_clCss', '_clLive', '_clPkTm', '_clPeaksHtml', '_blHm', '_blBotCss', '_blSitesOf', '_clRdSt', '_clAttHtml', '_homeAccJ', '_homeAccCp', '_homeAccBmPk', '_homeAccRows', '_homeAccRing', '_homeAccRidersHtml', '_homeAccHtml'];
const win = {};
const api = new Function('window', 'var _BL_BOTN=["아침점심피크","오후 논피크","저녁 피크","심야 논피크"];' + src.match(/\nvar _BL_SLOTS=.*;/)[0] + src.match(/\nvar _CL_PK_TM=\{.*?\};/)[0] + 'var esc=function(s){return String(s==null?"":s).replace(/[&<>"]/g,function(c){return {"&":"&amp;","<":"&lt;",">":"&gt;","\\"":"&quot;"}[c];});},_blBotAnim=function(){};'
  + names.map(fn).join('\n') + '\nreturn {' + names.join(',') + '};')(win);
const now = new Date().toISOString();
const PK = [['아침', 6, 5], ['점심 피크', 35, 34.2], ['점심 논피크', 40, 31.6], ['저녁 피크', 85, 81.6], ['저녁 논피크', 54, 2.6]].map(([n, tg, done], i) => ({ n, tg, done, left: Math.round((tg - done) * 10) / 10, pct: Math.round(done / tg * 1000) / 10, st: i === 4 ? '진행중' : '종료' }));
const bmSites = JSON.stringify({ 서원A: { at: now, v: { acc: 96.9, done: 120, otDone: 4, rej: 3, can: 1, slots: [{ tg: 40, done: 41 }, { tg: 30, done: 28 }, { tg: 50, done: 44 }, { tg: 20, done: 7 }] } }, 상당A: { at: now, v: { acc: 78.3, done: 40, rej: 9, can: 2 } } });
const RD = [['김가나', '수영중앙', 31, 1, 0], ['이다라', '수영중앙', 22.4, 4.8, 1], ['박마바', '동래중앙(Z)', 18, 0, 0], ['최사아', '수영중앙', 12, 0, 2], ['정자차', '동래중앙(Z)', 9.6, 2, 0], ['한카타', '수영중앙', 0, 0, 0]].map(([n, h, done, rej, can]) => ({ n, h, done, rej, can }));
const bmRiders = JSON.stringify({ 서원A: { at: now, list: [{ n: '오파하', done: 28, rej: 1, can: 1, acc: 96.6, st: '운행중' }, { n: '유거너', done: 9, rej: 4, can: 0, acc: 69.2 }] } });
const cp = (o) => Object.assign({ autoAt: now, riders: JSON.stringify({ at: now, list: RD }), vals: JSON.stringify({ peaks: PK, today: { pct: 70.5, asg: 220, proc: 155, left: 95.8, rejN: 11.6, canB: 10.6, canA: 1 }, hubs: [{ n: '동래중앙(Z)', rejP: 5 }, { n: '수영중앙', rejP: 7 }] }),
  siteVals: JSON.stringify({ 수영중앙: { peaks: PK.map((p) => Object.assign({}, p, { tg: Math.round(p.tg / 2), done: Math.round(p.done / 2), left: null, pct: null })), today: { proc: 90, rejN: 12, canB: 3, canA: 0 } } }) }, o || {});
module.exports = { api, cp, win, bmSites, bmRiders };

test('이츠: 전체 = 처리 ÷ (처리 + 거절), 거점은 거점 값 · 없으면 100 − 거절율', () => {
  const [P] = api._homeAccRows({ cp: cp(), bm: null });
  assert.strictEqual(P.plat, 'cpe');
  assert.strictEqual(P.all.acc, 93); // 155 / 166.6
  assert.strictEqual(P.all.can, 11.6);
  assert.deepStrictEqual(P.hubs.map((h) => [h.n, h.acc]), [['수영중앙', 88.2], ['동래중앙(Z)', 95]]);
});
test('배민: 거점별 배민 수락률 그대로, 완료 = 일일 + 시간 외', () => {
  const [P] = api._homeAccRows({ cp: null, bm: { siteVals: JSON.stringify({ 서원A: { at: now, v: { acc: 96.9, done: 120, otDone: 4, rej: 3, can: 1 } }, 상당A: { at: now, v: { acc: 78.3, done: 40, rej: 9, can: 2 } } }) } });
  assert.strictEqual(P.plat, 'bm');
  assert.strictEqual(P.all, null);
  assert.deepStrictEqual(P.hubs.map((h) => [h.n, h.acc, h.done]), [['서원A', 96.9, 124], ['상당A', 78.3, 40]]);
  assert.strictEqual(P.hubs[0].pk.length, 0);
});
test('탭: 쿠팡이츠 | 배민, 그 아래 전체 · 거점, 고른 곳의 수락률과 시간대별 현황', () => {
  const d = { cp: cp(), bm: { siteVals: bmSites } };
  win._homeAccSt = null;
  let h = api._homeAccHtml(d);
  assert.ok(h.includes("_homeAccTab('cpe')") && h.includes("_homeAccTab('bm')"));
  assert.ok(h.includes('전체 수락률') && h.includes('>전체</button>') && h.includes('>수영중앙</button>'));
  assert.ok(h.includes('시간대별 현황') && ['아침', '점심 피크', '점심 논피크', '저녁 피크', '저녁 논피크'].every((n) => h.includes('<span>' + n)));
  assert.ok(h.includes('LIVE') && !h.includes('미달'));
  win._homeAccSt.hub.cpe = '수영중앙';
  h = api._homeAccHtml(d);
  assert.ok(h.includes('수영중앙 수락률') && h.includes('90% 미달') && h.includes('43 / 41'));
  win._homeAccSt.plat = 'bm';
  h = api._homeAccHtml(d);
  assert.ok(h.includes('서원A 수락률') && !h.includes('>전체</button>') && h.includes('아침점심피크') && h.includes('40 / 41'));
  win._homeAccSt.hub.bm = '상당A';
  h = api._homeAccHtml(d);
  assert.ok(h.includes('80% 미달') && h.includes('시간대별 현황이 아직 안 들어왔어요'));
});
test('기사별 탭: 고른 플랫폼·거점의 기사별 수락률, 완료 많은 순', () => {
  const d = { cp: cp(), bm: { siteVals: bmSites, siteRiders: bmRiders } };
  win._homeAccSt = { plat: 'cpe', hub: {}, view: 'rider' };
  let h = api._homeAccHtml(d);
  assert.ok(h.includes("_homeAccView('rider')") && h.includes('전체 · 6명') && h.includes('90% 미달 2명'));
  assert.ok(h.indexOf('김가나') < h.indexOf('이다라') && h.indexOf('이다라') < h.indexOf('박마바'));
  assert.ok(h.includes('82.4%') && !h.includes('시간대별 현황'));
  win._homeAccSt.hub.cpe = '동래중앙(Z)';
  h = api._homeAccHtml(d);
  assert.ok(h.includes('박마바') && h.includes('정자차') && !h.includes('김가나') && h.includes('2명'));
  win._homeAccSt = { plat: 'bm', hub: {}, view: 'rider' };
  h = api._homeAccHtml(d);
  assert.ok(h.includes('오파하') && h.includes('96.6%') && h.includes('80% 미달 1명'));
  win._homeAccSt.hub.bm = '상당A';
  assert.ok(api._homeAccHtml(d).includes('상당A 거점에 아직 들어온 기사별 현황이 없어요'));
});
test('수집이 멈췄거나 자료가 없으면 그대로 보임', () => {
  win._homeAccSt = null;
  const old = api._homeAccHtml({ cp: cp({ autoAt: new Date(Date.now() - 5 * 3600e3).toISOString(), needLogin: true }), bm: null });
  assert.ok(old.includes('멈춤 · 5시간 전') && old.includes('로그인이 풀려'));
  win._homeAccSt = null;
  assert.ok(api._homeAccHtml({ cp: null, bm: null }).includes('아직 들어온 쿠팡이츠 실시간 수락률이 없어요'));
  win._homeAccSt = { plat: 'bm', hub: {} };
  assert.ok(api._homeAccHtml({ cp: cp(), bm: null }).includes('아직 들어온 배민 실시간 수락률이 없어요'));
});
test('대시보드: 배달대행 전용이면 정산 현황·연동 현황 대신 수락률', () => {
  const home = fn('pageHome');
  const i = home.indexOf('_homeAccOn()'), j = home.indexOf('정산 현황');
  assert.ok(i > 0 && i < j && /_homeAccInit\(did\);return;/.test(home));
});

test('시간대 칸에 몇 시~몇 시 (이츠 5칸 · 배민 4칸)', () => {
  const h = api._clPeaksHtml({ peaks: PK });
  ['06:00~10:59', '11:00~12:59', '13:00~16:59', '17:00~19:59', '20:00~05:59'].forEach((t) => assert.ok(h.includes('>' + t + '<'), t));
  assert.ok(api._clPeaksHtml({ peaks: [{ n: '아침', tm: '07~10시', tg: 1, done: 1 }] }).includes('>07~10시<'));
  assert.strictEqual(api._clPkTm({ n: '밤 논피크' }), '');
  const [B] = api._homeAccRows({ cp: null, bm: { siteVals: bmSites } });
  assert.deepStrictEqual(B.hubs[0].pk.map((x) => x.tm), ['9~13시', '13~17시', '17~20시', '20~24시']);
});

test('이츠 현황에 오늘 출근 칸 (출근·미출근·지금 접속), 배민에는 없음', () => {
  win._homeAccSt = { hub: {} };
  const h = api._homeAccHtml({ cp: cp(), bm: null });
  assert.ok(h.includes('오늘 출근') && h.includes('미출근 1명') && h.includes('>한카타<'));
  win._homeAccSt = { hub: {}, plat: 'bm' };
  assert.ok(!api._homeAccHtml({ cp: null, bm: { autoAt: now, siteVals: bmSites, siteRiders: bmRiders } }).includes('오늘 출근'));
  win._homeAccSt = { hub: {} };
});
