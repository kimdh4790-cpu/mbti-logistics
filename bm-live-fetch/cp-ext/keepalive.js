// 2026-12-16: 화면이 꺼지면 파이어폭스(안드로이드)가 확장을 재워 1시간 차례가 안 돎 → 이 탭에서 거의 안 들리는 소리를 계속 틀어
// 안드로이드가 파이어폭스를 '재생 중'으로 보고 재우지 않게 함. 쿠팡 화면·계정에는 아무것도 안 함. 사람이 [시작]을 눌러야만 켜짐(자동 재생 막힘)
function wav() {
  // 8kHz 모노 16비트 2초, 진폭 ±2 (들리지 않는 수준이지만 완전한 무음은 아님 — 완전 무음이면 '재생 중'으로 안 보일 수 있음)
  const sr = 8000, n = sr * 2, b = new ArrayBuffer(44 + n * 2), v = new DataView(b);
  const s = (o, t) => { for (let i = 0; i < t.length; i++) v.setUint8(o + i, t.charCodeAt(i)); };
  s(0, 'RIFF'); v.setUint32(4, 36 + n * 2, true); s(8, 'WAVE'); s(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, sr, true); v.setUint32(28, sr * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); s(36, 'data'); v.setUint32(40, n * 2, true);
  for (let i = 0; i < n; i++) v.setInt16(44 + i * 2, (i % 2 ? 2 : -2), true);
  return URL.createObjectURL(new Blob([b], { type: 'audio/wav' }));
}
const st = document.getElementById('st');
let au = null;
document.getElementById('go').onclick = async () => {
  try {
    if (!au) { au = new Audio(wav()); au.loop = true; au.volume = 1; }
    await au.play();
    st.innerHTML = '<b class="ok">켜짐.</b> 이 탭은 닫지 마세요. 이제 쿠팡이츠 탭으로 돌아가 화면을 꺼도 돼요. 알림줄에 재생 표시가 보이면 정상이에요.';
    await chrome.storage.local.set({ keepAt: Date.now(), keepBeat: Date.now() });
    if ('mediaSession' in navigator) navigator.mediaSession.metadata = new MediaMetadata({ title: 'DONWAY 이츠 수집 유지 중' });
  } catch (e) { st.textContent = '시작 못 함: ' + (e && e.message || e); }
};
// 1.1.25 (2026-12-24 폰 사진: '켜 둠(12:36)'인데 13:25~14:11, 14:18~15:06 동안 차례가 한 번도 안 돎).
// 전화·다른 소리가 나면 안드로이드가 이 소리를 멈추고 다시 안 틀어 줌 → 멈추면 스스로 다시 틀고, 살아 있는 동안 30초마다 keepBeat 를 남겨 팝업이 진짜 상태를 보이게 함
async function beat() {
  if (!au) return;
  if (au.paused) {
    try { await au.play(); await chrome.storage.local.set({ keepBack: Date.now() }); }
    catch (e) { st.innerHTML = '<b style="color:#ff8a8a">멈춤</b> — [시작]을 다시 눌러 주세요.'; return; }
  }
  st.innerHTML = '<b class="ok">켜짐.</b> 이 탭은 닫지 마세요. 이제 쿠팡이츠 탭으로 돌아가 화면을 꺼도 돼요.';
  try { await chrome.storage.local.set({ keepBeat: Date.now() }); } catch (e) {}
}
setInterval(beat, 5000);
