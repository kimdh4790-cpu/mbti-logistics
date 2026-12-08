// 대표님 PC 에서 실행 — 배민커넥트비즈에 한 번 로그인(인증번호 포함)한 상태를 오라클 서버로 옮기고 30분 자동 수집을 켬
// 사용: 이 폴더에서  npm install  →  npm run login
// 비밀번호는 이 프로그램이 보지도 저장하지도 않음. 열린 창에 대표님이 직접 입력.
'use strict';
const fs = require('fs');
const path = require('path');
const readline = require('readline');
const { spawnSync } = require('child_process');

const DIR = __dirname;
const URL_LIVE = 'https://deliverycenter.baemin.com/delivery/history';
const CFG = path.join(DIR, 'config.json');
const STATE = path.join(DIR, 'bm-state.json');
const SESS = path.join(DIR, 'bm-session.json');
const FILES = ['package.json', 'parse.js', 'fetch.js', 'setup-oracle.sh', 'config.json', 'bm-state.json', 'bm-session.json'];

function ask(q) {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  return new Promise(ok => rl.question(q, a => { rl.close(); ok(a.trim()); }));
}
function run(cmd, args) {
  console.log('> ' + cmd + ' ' + args.join(' '));
  const r = spawnSync(cmd, args, { stdio: 'inherit', cwd: DIR });
  if (r.error) throw new Error(cmd + ' 실행 못 함: ' + r.error.message + ' (윈도우 설정 > 선택적 기능 > OpenSSH 클라이언트 필요)');
  if (r.status !== 0) throw new Error(cmd + ' 실패 (코드 ' + r.status + ')');
}

// '주소:포트:아이디:비밀번호' · 'http://아이디:비밀번호@주소:포트' · '주소:포트' → Playwright proxy
function parseProxy(a) {
  a = String(a || '').trim();
  if (!a) return null;
  // 본사 기기 통로(2026-12-08, Tailscale): 서버 안의 socks5://127.0.0.1:1055 (아이디·비밀번호 없음)
  let m = a.match(/^socks5:\/\/([\w.-]+):(\d{2,5})\/?$/i);
  if (m) return { server: 'socks5://' + m[1] + ':' + m[2] };
  m = a.match(/^(https?):\/\/(?:([^:@\s]+):([^@\s]+)@)?([\w.-]+):(\d{2,5})\/?$/i);
  if (m) return { server: m[1].toLowerCase() + '://' + m[4] + ':' + m[5], username: m[2] ? decodeURIComponent(m[2]) : undefined, password: m[3] ? decodeURIComponent(m[3]) : undefined };
  m = a.match(/^([\w.-]+):(\d{2,5})(?::([^:\s]+):(\S+))?$/);
  if (m) return { server: 'http://' + m[1] + ':' + m[2], username: m[3], password: m[4] };
  return null;
}
module.exports = { parseProxy };

async function main() {
  let cfg = fs.existsSync(CFG) ? JSON.parse(fs.readFileSync(CFG, 'utf8')) : {};
  if (!cfg.key) {
    const k = await ask('DONWAY 배민 정산 > 실시간 현황 > [자동 수집 연결 키] 를 붙여넣고 Enter: ');
    if (!/^[^\s\/?#]{1,80}\.[0-9a-f]{40,}$/.test(k)) throw new Error('연결 키 모양이 아니에요. DONWAY 화면에서 다시 복사해 주세요.');
    cfg.key = k;
  }
  if (!cfg.oracle) {
    cfg.oracle = await ask('오라클 서버 접속 주소 (예: opc@123.45.67.89) 입력 후 Enter: ');
    if (!/^[\w.-]+@[\w.-]+$/.test(cfg.oracle)) throw new Error('주소 모양이 아니에요 (opc@숫자주소)');
  }

  if (!cfg.proxy || !cfg.proxy.server) {
    // 오라클(도쿄)은 배민 데이터가 막혀서 한국 고정 프록시가 필요 (2026-12-07 확인)
    const a = await ask('한국 프록시 정보를 붙여넣고 Enter (예: 주소:포트:아이디:비밀번호). 없으면 그냥 Enter: ');
    cfg.proxy = parseProxy(a);
    if (a && !cfg.proxy) throw new Error('프록시 모양이 아니에요. 주소:포트:아이디:비밀번호 또는 http://아이디:비밀번호@주소:포트');
  }
  if (!Array.isArray(cfg.sites)) {
    const a = await ask('거점이 여러 개면 이름을 쉼표로 입력 (예: 서원A,상당A). 하나뿐이면 그냥 Enter: ');
    cfg.sites = a.split(',').map(x => x.trim()).filter(Boolean).slice(0, 10);
  }
  const { chromium } = require('playwright');
  let browser;
  try { browser = await chromium.launch({ headless: false, channel: 'chrome' }); }
  catch (e) { browser = await chromium.launch({ headless: false }); }
  const ctx = await browser.newContext(fs.existsSync(STATE) ? { storageState: STATE, locale: 'ko-KR' } : { locale: 'ko-KR' });
  const page = await ctx.newPage();
  await page.goto(URL_LIVE, { waitUntil: 'domcontentloaded' });
  console.log('\n열린 크롬 창에서 배민커넥트비즈에 로그인해 주세요 (인증번호도 그 창에 입력).');
  console.log("'로그인 상태 유지' 같은 칸이 있으면 체크해 주세요. '실시간 운영 현황'이 보이면 자동으로 다음 단계로 넘어가요. (최대 10분)\n");

  const until = Date.now() + 10 * 60e3;
  let done = false, moved = 0;
  while (Date.now() < until) {
    await page.waitForTimeout(3000);
    let t = '';
    try { t = await page.evaluate(() => document.body.innerText); } catch (e) { continue; }
    if (/수락률/.test(t) && /\d+\s*%/.test(t) && /실시간 운영 현황/.test(t)) { done = true; break; }
    // 로그인은 됐는데 다른 화면이면 운영 현황으로 이동
    if (/로그아웃/.test(t) && page.url().indexOf('/delivery/history') < 0 && moved < 3) {
      moved++; await page.goto(URL_LIVE, { waitUntil: 'domcontentloaded' }).catch(() => {});
    }
  }
  if (!done) { await browser.close(); throw new Error('10분 안에 실시간 운영 현황 화면이 안 보였어요. 다시 실행해 주세요.'); }

  cfg.ua = await page.evaluate(() => navigator.userAgent);
  await ctx.storageState({ path: STATE });
  // 배민은 고른 협력사(거점)를 탭 저장소(sessionStorage)에 둬서 쿠키만 옮기면 서버 화면 숫자가 '-' 로 비어 있음 → 같이 옮김
  fs.writeFileSync(SESS, await page.evaluate(() => JSON.stringify(Object.assign({}, sessionStorage))));
  fs.writeFileSync(CFG, JSON.stringify(cfg, null, 2));
  await browser.close();
  console.log('\n로그인 상태 저장 완료. 오라클 서버로 옮기는 중...\n');

  run('ssh', ['-o', 'StrictHostKeyChecking=accept-new', cfg.oracle, 'mkdir -p ~/bm-live-fetch']);
  run('scp', [...FILES, cfg.oracle + ':bm-live-fetch/']);
  // 윈도우 git 이 .sh 줄바꿈을 CRLF 로 바꿔 받아도 서버에서 깨지지 않게 \r 을 지운 뒤 실행
  run('ssh', [cfg.oracle, "sed -i 's/\\r$//' ~/bm-live-fetch/setup-oracle.sh && bash ~/bm-live-fetch/setup-oracle.sh"]);
  console.log('\n끝났어요. 이제 오라클 서버가 30분마다 배민 운영 현황을 DONWAY 로 보냅니다. PC 는 꺼도 돼요.');
}

if (require.main === module) main().catch(e => { console.error('\n문제가 생겼어요: ' + (e && e.message)); process.exitCode = 1; });
