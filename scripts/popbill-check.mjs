// 팝빌 테스트 서버 연결 확인 (토큰 발급 + 가입 여부 조회만, 가입·발행 없음)
import fs from 'fs';
const src = fs.readFileSync('_worker.js', 'utf8');
const start = src.indexOf('// 팝빌(링크허브) 공식 연동');
const core = src.slice(src.lastIndexOf('\n', start - 2), src.indexOf('// 정산 문서 id → 팝빌 문서번호'));
const api = new Function(core + '; return { popbillGetToken, _pbCall };')();
const env = { POPBILL_LINK_ID: process.env.POPBILL_LINK_ID || 'MBTI', POPBILL_SECRET_KEY: process.env.POPBILL_SECRET_KEY || '' };
console.log('LinkID set:', !!env.POPBILL_LINK_ID, ' SecretKey set:', !!env.POPBILL_SECRET_KEY);
const corp = '3738602536';
const isTest = true;
try {
  const t = await api.popbillGetToken(env, corp, isTest);
  console.log(`[TEST] token OK (${t.length} chars)`);
} catch (e) { console.log('[TEST] token FAIL:', e.message); }
try {
  const r = await api._pbCall(env, isTest, { uri: `/Join?CorpNum=${corp}&LID=${encodeURIComponent(env.POPBILL_LINK_ID)}` });
  console.log('[TEST] CheckIsMember:', r.status, JSON.stringify(r.data));
} catch (e) { console.log('[TEST] CheckIsMember FAIL:', e.message); }
