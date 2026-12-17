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
const names = ['_accCol', '_clF', '_clAcc', '_clLive', '_blHm', '_blBotCss', '_blSitesOf', '_homeAccJ', '_homeAccCp', '_homeAccRows', '_homeAccRing', '_homeAccHtml'];
const api = new Function('var esc=function(s){return String(s==null?"":s).replace(/[&<>"]/g,function(c){return {"&":"&amp;","<":"&lt;",">":"&gt;","\\"":"&quot;"}[c];});},_blBotAnim=function(){};'
  + names.map(fn).join('\n') + '\nreturn {' + names.join(',') + '};')();
const now = new Date().toISOString();
const cp = (o) => Object.assign({ autoAt: now, vals: JSON.stringify({ today: { pct: 70.5, asg: 220, proc: 155, left: 95.8, rejN: 11.6, canB: 10.6, canA: 1 }, hubs: [{ n: '동래중앙(Z)', rejP: 5 }, { n: '수영중앙', rejP: 7 }] }),
  siteVals: JSON.stringify({ 수영중앙: { today: { proc: 90, rejN: 12, canB: 3, canA: 0 } } }) }, o || {});
module.exports = { api, cp };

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
});
test('색: 이츠 90 · 배민 80 미만 빨강, 미달 표시', () => {
  const h = api._homeAccHtml({ cp: cp(), bm: { siteVals: JSON.stringify({ 상당A: { at: now, v: { acc: 78.3, done: 40, rej: 9 } } }) } });
  assert.ok(h.includes('쿠팡이츠 실시간 수락률') && h.includes('배민 실시간 수락률'));
  assert.ok(h.includes('90% 미달') && h.includes('80% 미달'));
  assert.ok(h.includes('LIVE'));
});
test('수집이 멈췄거나 자료가 없으면 그대로 보임', () => {
  const old = api._homeAccHtml({ cp: cp({ autoAt: new Date(Date.now() - 5 * 3600e3).toISOString(), needLogin: true }), bm: null });
  assert.ok(old.includes('멈춤 · 5시간 전') && old.includes('로그인이 풀려'));
  assert.ok(api._homeAccHtml({ cp: null, bm: null }).includes('아직 들어온 실시간 수락률이 없어요'));
});
test('대시보드: 배달대행 전용이면 정산 현황·연동 현황 대신 수락률', () => {
  const home = fn('pageHome');
  const i = home.indexOf('_homeAccOn()'), j = home.indexOf('정산 현황');
  assert.ok(i > 0 && i < j && /_homeAccInit\(did\);return;/.test(home));
});
