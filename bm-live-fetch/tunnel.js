// 대표님 PC 에서 실행 — 오라클 서버 수집기의 '한국 통로' 바꾸기 (2026-12-08)
//   node tunnel.js hq   (본사통로연결.bat)    본사에 둔 기기(폰·미니 PC)를 Tailscale 출구 노드로 연결 → 배민·이츠 수집이 본사 인터넷으로 나감
//   node tunnel.js aws  (AWS통로비번바꾸기.bat) AWS 서울 통로 비밀번호를 바꾼 뒤 새 값으로 맞춤
// 비밀번호·인증 키는 화면에 다시 찍지 않음. 인증 키는 서버로 표준 입력으로만 보냄(명령줄·파일에 안 남음)
'use strict';
const fs = require('fs');
const path = require('path');
const readline = require('readline');
const { spawnSync } = require('child_process');
const { parseProxy } = require('./login.js');

const DIR = __dirname;
const CFG = path.join(DIR, 'config.json');
const HQ = { server: 'socks5://127.0.0.1:1055' };

function ask(q) {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  return new Promise(ok => rl.question(q, a => { rl.close(); ok(a.trim()); }));
}
function run(cmd, args, input) {
  console.log('> ' + cmd + ' ' + args.join(' '));
  const r = spawnSync(cmd, args, { stdio: [input == null ? 'inherit' : 'pipe', 'inherit', 'inherit'], input, cwd: DIR });
  if (r.error) throw new Error(cmd + ' 실행 못 함: ' + r.error.message + ' (윈도우 설정 > 선택적 기능 > OpenSSH 클라이언트 필요)');
  if (r.status !== 0) throw new Error(cmd + ' 실패 (코드 ' + r.status + ')');
}

// 통로 값 정리: AWS 비밀번호를 바꾸면 같은 AWS 주소를 쓰던 곳(배민 proxy·이츠 cpProxy)을 모두 새 값으로
function applyAws(cfg, np) {
  const host = s => String(s || '').replace(/^\w+:\/\//, '').split(':')[0];
  let n = 0;
  for (const k of ['proxy', 'cpProxy']) if (cfg[k] && cfg[k].server && host(cfg[k].server) === host(np.server)) { cfg[k] = np; n++; }
  if (!n) cfg.cpProxy = np; // 처음이면 이츠 통로로
  return cfg;
}
// 본사 통로: 배민·이츠 모두 본사로 (이츠 전용 AWS 값은 지움 — 본사 통로가 이츠도 됨)
function applyHq(cfg) { cfg.proxy = HQ; delete cfg.cpProxy; return cfg; }
module.exports = { applyAws, applyHq, HQ };

async function main() {
  const mode = process.argv[2];
  const cfg = fs.existsSync(CFG) ? JSON.parse(fs.readFileSync(CFG, 'utf8')) : {};
  if (!cfg.oracle) throw new Error('서버 주소가 없어요. 배민로그인.bat 을 먼저 실행해 주세요.');
  const ssh = a => run('ssh', ['-o', 'StrictHostKeyChecking=accept-new', cfg.oracle, a]);

  if (mode === 'aws') {
    const a = await ask('AWS 검은 창에 나온 새 값(숫자:8899:donway:...)을 붙여넣고 Enter: ');
    const np = parseProxy(a);
    if (!np || !np.password) throw new Error('모양이 아니에요. 숫자:8899:donway:비밀번호 형태로 붙여넣어 주세요.');
    applyAws(cfg, np);
  } else if (mode === 'hq') {
    console.log('본사 기기에서 Tailscale 을 켜고 출구 노드로 실행해 둔 상태여야 해요.');
    const key = await ask('Tailscale 인증 키(tskey-auth-...)를 붙여넣고 Enter (서버가 이미 연결돼 있으면 그냥 Enter): ');
    if (key && !/^tskey-[\w-]{10,}$/.test(key)) throw new Error('인증 키 모양이 아니에요 (tskey-auth- 로 시작).');
    ssh('mkdir -p ~/bm-live-fetch');
    run('scp', ['setup-tailscale.sh', cfg.oracle + ':bm-live-fetch/']);
    run('ssh', [cfg.oracle, "sed -i 's/\\r$//' ~/bm-live-fetch/setup-tailscale.sh && bash ~/bm-live-fetch/setup-tailscale.sh"], (key || '') + '\n');
    applyHq(cfg);
  } else throw new Error('사용: node tunnel.js hq | aws');

  fs.writeFileSync(CFG, JSON.stringify(cfg, null, 2));
  run('scp', ['config.json', cfg.oracle + ':bm-live-fetch/']);
  ssh('chmod 600 ~/bm-live-fetch/config.json');
  console.log('\n통로 값을 서버에 반영했어요. 배민 시험 수집을 한 번 돌립니다...\n');
  try { ssh('cd ~/bm-live-fetch && node fetch.js | tee -a fetch.log | tail -15'); } catch (e) { console.log('배민 시험 실패: ' + e.message); }
  if (fs.existsSync(path.join(DIR, 'cp-state.json'))) {
    console.log('\n쿠팡이츠 시험 수집...\n');
    try { ssh('cd ~/bm-live-fetch && test -f cp-fetch.js && node cp-fetch.js | tee -a cp-fetch.log | tail -10'); } catch (e) { console.log('이츠 시험 실패: ' + e.message); }
  }
}

if (require.main === module) main().catch(e => { console.error('\n문제가 생겼어요: ' + (e && e.message)); process.exitCode = 1; });
