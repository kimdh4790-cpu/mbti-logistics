'use strict';
const $ = id => document.getElementById(id);
// 상태 줄: [글자, 'ok'|'bad'|''] 목록을 안전하게 그림 (innerHTML 안 씀)
function lines(box, L) {
  box.textContent = '';
  L.forEach((x, i) => { if (i) box.appendChild(document.createElement('br')); const s = document.createElement('span'); s.textContent = x[0]; if (x[1]) s.className = x[1]; box.appendChild(s); });
}
const t = ms => { const d = new Date(ms + 9 * 3600e3); return (d.getUTCMonth() + 1) + '/' + d.getUTCDate() + ' ' + String(d.getUTCHours()).padStart(2, '0') + ':' + String(d.getUTCMinutes()).padStart(2, '0'); };
async function show() {
  const s = await chrome.storage.local.get(['key', 'lastAt', 'lastStatus', 'lastText', 'lastPct', 'lastRiders', 'needLogin', 'tryAt', 'tryHow', 'diag', 'step', 'stepAt', 'navInfo', 'scout', 'settleRes', 'settleSeen', 'settleAt', 'hist', 'keepAt', 'keepBeat', 'keepBack', 'pkTm', 'otpDiag', 'cpCred', 'credBad', 'ck', 'touchAt', 'touchN', 'pkInfo', 'pastInfo', 'scanAt', 'scanOk']);
  if (s.key && !$('key').value) $('key').value = s.key;
  const L = [['버전 ' + chrome.runtime.getManifest().version, '']];
  if (!s.key) L.push(['연결 키를 넣어 주세요.', 'bad']);
  if (s.needLogin) L.push(['쿠팡이츠 로그인이 풀렸어요. 파트너 사이트에 다시 로그인해 주세요.', 'bad']);
  if (s.lastAt) {
    const ok = s.lastStatus >= 200 && s.lastStatus < 300;
    L.push(['마지막 전송: ' + t(s.lastAt) + ' ' + (ok ? '성공' : '실패 (' + (s.lastStatus || '연결 안 됨') + ')'), ok ? 'ok' : 'bad']);
    if (ok && s.lastPct != null) L.push(['오늘 달성 ' + s.lastPct + '%' + (s.lastRiders != null ? ' · 라이더 ' + s.lastRiders + '명' : ''), '']);
    if (!ok && s.lastText) L.push(['' + String(s.lastText).replace(/[<>&]/g, '') + '', 'bad']);
  } else if (s.key) L.push(['아직 보낸 적 없음', '']);
  if (s.tryAt && (!s.lastAt || s.tryAt > s.lastAt)) L.push(['마지막 시도: ' + t(s.tryAt) + (s.tryHow === 'new' ? ' (실시간 현황 탭을 새로 엶)' : s.tryHow === 'found' ? ' (열린 탭 새로고침)' : ''), '']);
  if (s.step && s.stepAt && ((s.tryAt && s.stepAt >= s.tryAt && (!s.lastAt || s.stepAt > s.lastAt)) || /정산서/.test(s.step))) L.push(['진행: ' + s.step + ' (' + t(s.stepAt) + ')', '']);
  if (s.navInfo && s.tryAt && s.navInfo.at >= s.tryAt) L.push(['아래 메뉴: ' + (s.navInfo.n ? s.navInfo.n + '개 찾음' : '못 찾음 (주소로 이동)'), s.navInfo.n ? '' : 'bad']);
  if (s.settleRes && s.settleRes.at) L.push(['정산서 (' + t(s.settleRes.at) + '): ' + (s.settleRes.lines && s.settleRes.lines.length ? s.settleRes.lines.join(' / ') : '새 파일 없음 (' + (s.settleRes.n || 0) + '개 확인)'), (s.settleRes.lines || []).some(x => /실패|오류|큼|빈/.test(x)) ? 'bad' : '']);
  if (!s.settleRes && s.settleSeen) L.push(['정산서 화면 봤지만 안 읽음 (' + t(s.settleSeen.at) + ' · ' + s.settleSeen.why + ')', '']);
  if (!s.settleRes && !s.settleSeen) L.push(['정산서: 아직 안 들름 → [정산서 지금 받기]로 시험할 수 있어요', '']);
  if (s.pkTm) L.push(['피크 시간 (' + t(s.pkTm.at) + '): ' + s.pkTm.d, '']);
  { const kb = +s.keepBeat || 0, kOn = s.keepAt && Date.now() - kb < 90e3;
    L.push(kOn ? ['화면 꺼짐 대비: 켜짐 (' + t(s.keepAt) + '부터' + (s.keepBack ? ', ' + t(s.keepBack) + ' 스스로 다시 켬' : '') + ')', 'ok']
      : s.keepAt ? ['화면 꺼짐 대비: 꺼졌어요' + (kb ? ' (' + t(kb) + '까지 켜져 있었음)' : '') + ' → [화면 꺼도 계속 돌게 하기] > [시작]을 다시 눌러 주세요', 'bad']
      : ['화면 꺼짐 대비: 안 켬 → [화면 꺼도 계속 돌게 하기]', '']); }
  if (s.touchAt) L.push(['마지막 화면 새로고침: ' + t(s.touchAt) + ' (10분마다 읽으면서 같이 해요)', '']);
  if (s.pkInfo && s.pkInfo.at) L.push(['기사별 시간대 건수 (' + t(s.pkInfo.at) + '): ' + (!s.pkInfo.found ? '\'피크별 상세\' 탭 못 찾음' + (s.pkInfo.tabs ? ' · 옆 탭: ' + (s.pkInfo.tabs.join(' / ') || (s.pkInfo.ri ? '없음' : '라이더 정보 탭도 없음')) : '') : s.pkInfo.n + '명 읽음' + (s.pkInfo.inline ? ' (라이더 표 안 칸)' : '') + (s.pkInfo.cols && s.pkInfo.cols.length ? ' · 칸 ' + s.pkInfo.cols.join(' / ') : '')), s.pkInfo.found && s.pkInfo.n ? '' : 'warn']);
  if (s.ck && s.ck.at) L.push(['로그인 쿠키 (' + t(s.ck.at) + '): 브라우저 닫으면 끝 ' + s.ck.sess + '개' + (s.ck.soon && s.ck.soon.length ? ' · 곧 끝남 ' + s.ck.soon.map(c => c.n + ' ' + t(c.e)).join(', ') : ' · 하루 안에 끝나는 것 없음'), '']);
  // 최근 기록 (밤새 끊겼을 때 언제·왜인지 보려고)
  L.push(s.cpCred && s.cpCred.i ? (s.credBad ? ['쿠팡 로그인 정보: 저장한 것으로 로그인이 안 됐어요. 다시 저장해 주세요.', 'bad'] : ['쿠팡 로그인 정보: 저장됨 (풀리면 자동으로 넣어요)', 'ok']) : ['쿠팡 로그인 정보: 없음 (풀리면 폰에서 직접 로그인)', '']);
  if (s.otpDiag && s.otpDiag.d) L.push(['인증 화면 (' + t(s.otpDiag.at) + ' ' + s.otpDiag.res + '): 글자 ' + (s.otpDiag.d.T || []).join(' | ') + ' · 칸 ' + (s.otpDiag.d.I || []).join(' | ') + (s.otpDiag.d.fr ? ' · 틀 ' + s.otpDiag.d.fr : ''), '']);
  if (s.hist && s.hist.length) L.push(['최근 기록: ' + s.hist.slice(-8).reverse().map(h => t(h[0]) + ' ' + h[1]).join(' / '), '']);
  if (s.pastInfo && s.pastInfo.at) { const pi = s.pastInfo;
    L.push(['지난 날 다시 읽기 (' + t(pi.at) + '): ' + (!pi.found ? '날짜 줄 못 찾음' : (pi.opts || []).length ? '고를 수 있는 날 ' + (pi.from ? pi.from.slice(5) + '~' + pi.to.slice(5) : '없음') + (pi.got && pi.got.length ? ' · 읽음 ' + pi.got.join(', ') : '') + (pi.skip && pi.skip.length ? ' · 못 읽음 ' + pi.skip.join(', ') : '') + (pi.left ? ' · 남은 날 ' + pi.left + '일' : ' · 다 채움') : '날짜 목록이 안 열림') + (pi.err ? ' · ' + pi.err : ''), pi.err || !pi.found ? 'bad' : 'ok']); }
  if (s.scanAt) L.push(['쿠팡 화면 구조 기록: ' + t(s.scanAt) + (s.scanOk ? ' 보냄' : ' 보내기 실패'), s.scanOk ? 'ok' : 'bad']);
  const sc = s.scout;
  if (sc && !sc.done && Date.now() - sc.at < 15 * 60e3) L.push(['하단 탭 읽는 중 (' + ((sc.out || []).length) + '개째). 쿠팡 화면으로 돌아가 1~2분 두면 이어서 읽어요. 끝나면 아래 글자 맨 위에 [하단 탭 모두 읽기 끝]이 떠요.', 'bad']);
  const d = s.diag;
  if (d && d.kind === 'noreply' && (!s.lastAt || d.at > s.lastAt)) {
    let why = '쿠팡이츠 화면에서 답이 없음';
    if (d.cp === false) why = '쿠팡이츠 사이트 접근이 허용 안 됨 → 아래 [접근 허용] 버튼을 눌러 주세요';
    else if (!d.tab) why = '쿠팡이츠 탭이 안 보임 → 실시간 현황 화면을 열어 두세요';
    else if (d.discarded || !d.active) why = '쿠팡 화면이 뒤로 가서 멈춤 → 쿠팡 화면을 앞에 띄워 두고 기다려 주세요';
    L.push(['못 읽음: ' + why, 'bad']);
    L.push(['단서: ' + (d.path || '-') + ' · 접근 ' + (d.perm ? 'O' : d.cp ? '쿠팡만' : 'X') + ' · 화면 연결 ' + (d.hello ? 'O' : 'X') + ' · 탭 ' + (d.status || '-') + (d.active ? ' 앞' : ' 뒤') + ' · 다시 넣기 ' + (d.inj || '-') + (d.second ? ' (2차)' : '') + (d.step ? ' · 멈춘 곳 ' + d.step : ''), '']);
    if (d.snip) L.push(['화면 글자: ' + d.snip, '']);
  } else if (d && (!s.lastAt || d.at > s.lastAt)) {
    let why = '화면에서 숫자를 못 찾음';
    if (d.denied) why = '쿠팡이 접속을 막음 (Access Denied)';
    else if (d.login) why = '로그인 화면이 보임';
    else if (!d.len) why = '화면이 비어 있음 (탭이 뒤에 있으면 안 그려질 수 있음)';
    else if (!d.peak) why = '실시간 현황 화면이 아님';
    L.push(['못 읽음: ' + why, 'bad']);
    L.push(['단서: ' + d.path + ' · 글자 ' + d.len + ' · 피크 ' + (d.peak ? 'O' : 'X') + ' · 목표/완료 ' + (d.tgt ? 'O' : 'X') + ' · 오늘 실적 ' + (d.today ? 'O' : 'X') + (d.hidden ? ' · 뒤쪽 탭' : '') + (d.err ? ' · 오류 ' + d.err : ''), '']);
    if (d.snip) L.push(['화면 글자: ' + d.snip, '']);
  }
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
// 쿠팡 아이디·비번: 이 폰의 확장 저장소에만 둠 (서버로 안 보냄, 화면에 다시 안 보여 줌)
$('csave').onclick = async () => {
  const i = $('cid').value.trim(), p = $('cpw').value;
  if (!i || !p) { lines($('st'), [['아이디와 비밀번호를 둘 다 넣어 주세요.', 'bad']]); return; }
  await chrome.storage.local.set({ cpCred: { i, p }, credBad: false, credTry: 0, credN: 0 });
  $('cid').value = ''; $('cpw').value = '';
  lines($('st'), [['로그인 정보를 저장했어요.', 'ok']]); setTimeout(show, 800);
};
$('cdel').onclick = async () => { await chrome.storage.local.remove(['cpCred', 'credBad', 'credTry', 'credN']); lines($('st'), [['로그인 정보를 지웠어요.', 'ok']]); setTimeout(show, 800); };
$('now').onclick = async () => {
  lines($('st'), [['쿠팡이츠 화면으로 넘어가요. 2분 동안 그 화면을 그대로 두세요(탭·버튼이 저절로 눌려요). 그다음 이 창을 열어 확인하세요.', '']]);
  await chrome.runtime.sendMessage({ cmd: 'now' });
  setTimeout(show, 60000);
};
// 화면 꺼짐 대비 탭 (소리 없는 오디오). 이미 열려 있으면 그 탭으로
$('keep').onclick = async () => {
  const u = chrome.runtime.getURL('keepalive.html');
  let t = []; try { t = await chrome.tabs.query({ url: u }); } catch (e) {}
  if (t[0]) await chrome.tabs.update(t[0].id, { active: true }); else await chrome.tabs.create({ url: u, active: true });
  setTimeout(() => { try { window.close(); } catch (e) {} }, 500);
};
$('settle').onclick = async () => {
  lines($('st'), [['쿠팡이츠 정산서 화면으로 넘어가요. 이 창은 닫히니 쿠팡 화면을 2분 그대로 두었다가 다시 열어 \'정산서\' 줄을 확인하세요.', '']]);
  await chrome.runtime.sendMessage({ cmd: 'settleNow' });
  // 이 창이 앞에 있으면 쿠팡 화면이 멈춤(1.1.3 폰 19:20) → 바로 닫음
  setTimeout(() => { try { window.close(); } catch (e) {} }, 800);
};
$('scout').onclick = async () => {
  lines($('st'), [['쿠팡이츠 화면으로 넘어가요. 아래 메뉴를 하나씩 저절로 눌러 글자만 읽어요(설정 값은 안 바꿔요). 1~2분 그대로 두었다가 이 창을 열어 [화면 글자 복사]를 눌러 주세요.', '']]);
  await chrome.runtime.sendMessage({ cmd: 'scout' });
};
// 파이어폭스(폰)는 사이트 접근을 따로 허용해야 함
const ORIGINS = ['https://partner.coupangeats.com/*', 'https://donway.ai.kr/*', 'https://3pl-settlement.coupangeats.com/*', 'https://*.coupangeats.com/*', 'https://*.coupang.com/*'];
async function permCheck() {
  try { const ok = await chrome.permissions.contains({ origins: ORIGINS }); $('perm').style.display = ok ? 'none' : 'block'; } catch (e) {}
}
$('perm').onclick = async () => { try { await chrome.permissions.request({ origins: ORIGINS }); } catch (e) {} permCheck(); };
permCheck();
// 못 읽었을 때 저장된 화면 글자(연락처 가림)를 복사해 보낼 수 있게
async function dbgShow() {
  const { dbgText, dbgAt, lastAt } = await chrome.storage.local.get(['dbgText', 'dbgAt', 'lastAt']);
  const on = !!(dbgText && (!lastAt || dbgAt > lastAt - 5 * 60e3 || /^\[하단 탭/.test(dbgText)));
  $('dbg').style.display = on ? 'block' : 'none';
  if (on) $('dbgt').value = dbgText;
}
$('copy').onclick = async () => {
  const v = $('dbgt').value;
  try { await navigator.clipboard.writeText(v); $('copy').textContent = '복사했어요'; }
  catch (e) { $('dbgt').focus(); $('dbgt').select(); $('copy').textContent = '아래 글자를 길게 눌러 모두 선택 → 복사'; }
};
dbgShow();
chrome.storage.onChanged.addListener(dbgShow);
chrome.storage.onChanged.addListener(show);
show();
