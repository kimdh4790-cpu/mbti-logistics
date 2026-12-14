'use strict';
const $ = id => document.getElementById(id);
const t = ms => { const d = new Date(ms + 9 * 3600e3); return (d.getUTCMonth() + 1) + '/' + d.getUTCDate() + ' ' + String(d.getUTCHours()).padStart(2, '0') + ':' + String(d.getUTCMinutes()).padStart(2, '0'); };
async function show() {
  const s = await chrome.storage.local.get(['key', 'lastAt', 'lastStatus', 'lastText', 'lastPct', 'lastRiders', 'needLogin']);
  if (s.key && !$('key').value) $('key').value = s.key;
  const L = [];
  if (!s.key) L.push('<span class="bad">연결 키를 넣어 주세요.</span>');
  if (s.needLogin) L.push('<span class="bad">쿠팡이츠 로그인이 풀렸어요. 파트너 사이트에 다시 로그인해 주세요.</span>');
  if (s.lastAt) {
    const ok = s.lastStatus >= 200 && s.lastStatus < 300;
    L.push('마지막 전송: ' + t(s.lastAt) + ' ' + (ok ? '<span class="ok">성공</span>' : '<span class="bad">실패 (' + (s.lastStatus || '연결 안 됨') + ')</span>'));
    if (ok && s.lastPct != null) L.push('오늘 달성 ' + s.lastPct + '%' + (s.lastRiders != null ? ' · 라이더 ' + s.lastRiders + '명' : ''));
    if (!ok && s.lastText) L.push('<span class="bad">' + String(s.lastText).replace(/[<>&]/g, '') + '</span>');
  } else if (s.key) L.push('아직 보낸 적 없음');
  $('st').innerHTML = L.join('<br>');
}
$('eye').onclick = () => { const k = $('key'); k.type = k.type === 'password' ? 'text' : 'password'; $('eye').textContent = k.type === 'password' ? '보기' : '숨김'; };
$('save').onclick = async () => {
  const v = $('key').value.trim();
  if (v && !/^[^.\s\/?#]{1,80}\.[0-9a-f]{40,128}$/.test(v)) { $('st').innerHTML = '<span class="bad">연결 키 모양이 아니에요. DONWAY 화면에서 다시 복사해 주세요.</span>'; return; }
  await chrome.storage.local.set({ key: v });
  $('st').innerHTML = '<span class="ok">저장했어요.</span>';
  setTimeout(show, 800);
};
$('now').onclick = async () => {
  $('st').textContent = '쿠팡이츠 화면을 새로 읽는 중… (1분쯤)';
  await chrome.runtime.sendMessage({ cmd: 'now' });
  setTimeout(show, 60000);
};
chrome.storage.onChanged.addListener(show);
show();
