'use strict';
const $ = id => document.getElementById(id);
// 상태 줄: [글자, 'ok'|'bad'|''] 목록을 안전하게 그림 (innerHTML 안 씀)
function lines(box, L) {
  box.textContent = '';
  L.forEach((x, i) => { if (i) box.appendChild(document.createElement('br')); const s = document.createElement('span'); s.textContent = x[0]; if (x[1]) s.className = x[1]; box.appendChild(s); });
}
const t = ms => { const d = new Date(ms + 9 * 3600e3); return (d.getUTCMonth() + 1) + '/' + d.getUTCDate() + ' ' + String(d.getUTCHours()).padStart(2, '0') + ':' + String(d.getUTCMinutes()).padStart(2, '0'); };
async function show() {
  const s = await chrome.storage.local.get(['key', 'lastAt', 'lastStatus', 'lastText', 'lastPct', 'lastRiders', 'needLogin']);
  if (s.key && !$('key').value) $('key').value = s.key;
  const L = [];
  if (!s.key) L.push(['연결 키를 넣어 주세요.', 'bad']);
  if (s.needLogin) L.push(['쿠팡이츠 로그인이 풀렸어요. 파트너 사이트에 다시 로그인해 주세요.', 'bad']);
  if (s.lastAt) {
    const ok = s.lastStatus >= 200 && s.lastStatus < 300;
    L.push(['마지막 전송: ' + t(s.lastAt) + ' ' + (ok ? '성공' : '실패 (' + (s.lastStatus || '연결 안 됨') + ')'), ok ? 'ok' : 'bad']);
    if (ok && s.lastPct != null) L.push(['오늘 달성 ' + s.lastPct + '%' + (s.lastRiders != null ? ' · 라이더 ' + s.lastRiders + '명' : ''), '']);
    if (!ok && s.lastText) L.push(['' + String(s.lastText).replace(/[<>&]/g, '') + '', 'bad']);
  } else if (s.key) L.push(['아직 보낸 적 없음', '']);
  lines($('st'), L);
}
$('eye').onclick = () => { const k = $('key'); k.type = k.type === 'password' ? 'text' : 'password'; $('eye').textContent = k.type === 'password' ? '보기' : '숨김'; };
$('save').onclick = async () => {
  const v = $('key').value.trim();
  if (v && !/^[^.\s\/?#]{1,80}\.[0-9a-f]{40,128}$/.test(v)) { lines($('st'), [['연결 키 모양이 아니에요. DONWAY 화면에서 다시 복사해 주세요.', 'bad']]); return; }
  await chrome.storage.local.set({ key: v });
  lines($('st'), [['저장했어요.', 'ok']]);
  setTimeout(show, 800);
};
$('now').onclick = async () => {
  $('st').textContent = '쿠팡이츠 화면을 새로 읽는 중… (1분쯤)';
  await chrome.runtime.sendMessage({ cmd: 'now' });
  setTimeout(show, 60000);
};
// 파이어폭스(폰)는 사이트 접근을 따로 허용해야 함
const ORIGINS = ['https://partner.coupangeats.com/*', 'https://donway.ai.kr/*'];
async function permCheck() {
  try { const ok = await chrome.permissions.contains({ origins: ORIGINS }); $('perm').style.display = ok ? 'none' : 'block'; } catch (e) {}
}
$('perm').onclick = async () => { try { await chrome.permissions.request({ origins: ORIGINS }); } catch (e) {} permCheck(); };
permCheck();
chrome.storage.onChanged.addListener(show);
show();
