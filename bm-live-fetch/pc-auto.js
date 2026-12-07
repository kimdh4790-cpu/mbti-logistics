// 이 PC 가 켜져 있는 동안 30분마다 배민 운영 현황을 DONWAY 로 보냄 (윈도우 작업 스케줄러, 2026-12-07)
// 켜기: node pc-auto.js   끄기: node pc-auto.js off   (저장소 루트의 배민자동켜기.bat / 배민자동끄기.bat)
// 오라클(도쿄)은 배민 데이터 서버가 해외 IP 를 막아서 못 씀 → 예전 오라클 30분 수집도 같이 끔
'use strict';
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

const DIR = __dirname;
const TASK = 'DONWAY-baemin-live';
const CFG = path.join(DIR, 'config.json');

function sh(cmd, args, opt) {
  const r = spawnSync(cmd, args, Object.assign({ cwd: DIR, encoding: 'utf8' }, opt || {}));
  return { ok: !r.error && r.status === 0, out: ((r.stdout || '') + (r.stderr || '')).trim() };
}

function off() {
  const r = sh('schtasks', ['/Delete', '/F', '/TN', TASK]);
  console.log(r.ok ? '30분 자동 업데이트를 껐어요.' : '켜져 있는 자동 업데이트가 없어요.');
}

function stopOracle(cfg) {
  if (!cfg.oracle || cfg.oracleOff) return;
  console.log('예전 오라클 서버 30분 수집을 끄는 중...');
  const r = sh('ssh', ['-o', 'ConnectTimeout=15', '-o', 'BatchMode=yes', cfg.oracle,
    'crontab -l 2>/dev/null | grep -v bm-live-fetch | crontab -'], { timeout: 45000 });
  if (r.ok) { cfg.oracleOff = true; fs.writeFileSync(CFG, JSON.stringify(cfg, null, 2)); console.log('껐어요.'); }
  else console.log('못 껐어요 (다음에 다시 시도). DONWAY 값에는 영향 없어요.');
}

function on() {
  if (!fs.existsSync(CFG) || !fs.existsSync(path.join(DIR, 'bm-state.json'))) {
    throw new Error('배민 로그인 정보가 없어요. 배민로그인.bat 을 먼저 실행해 주세요.');
  }
  const cfg = JSON.parse(fs.readFileSync(CFG, 'utf8'));
  // 창 없이 실행: 작업 스케줄러 → wscript(run-hidden.vbs) → run.cmd → node fetch.js >> fetch.log
  fs.writeFileSync(path.join(DIR, 'run.cmd'), '@echo off\r\ncd /d "%~dp0"\r\n"' + process.execPath + '" fetch.js >> fetch.log 2>&1\r\n');
  fs.writeFileSync(path.join(DIR, 'run-hidden.vbs'),
    'Set sh = CreateObject("WScript.Shell")\r\n' +
    'd = CreateObject("Scripting.FileSystemObject").GetParentFolderName(WScript.ScriptFullName)\r\n' +
    'sh.Run """" & d & "\\run.cmd""", 0, True\r\n');
  const vbs = path.join(DIR, 'run-hidden.vbs');
  // 노트북 배터리여도 실행, 잠들었다 깨면 놓친 회차 바로 실행, 한 번에 하나만
  const ps = [
    "$ErrorActionPreference='Stop'",
    "$a = New-ScheduledTaskAction -Execute 'wscript.exe' -Argument ([char]34 + $env:BM_VBS + [char]34)",
    "$t = New-ScheduledTaskTrigger -Once -At (Get-Date).AddMinutes(1) -RepetitionInterval (New-TimeSpan -Minutes 30)",
    "$s = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -StartWhenAvailable -MultipleInstances IgnoreNew -ExecutionTimeLimit (New-TimeSpan -Minutes 20)",
    "Register-ScheduledTask -TaskName '" + TASK + "' -Action $a -Trigger $t -Settings $s -Force | Out-Null"
  ].join('; ');
  let r = sh('powershell', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-Command', ps], { env: Object.assign({}, process.env, { BM_VBS: vbs }) });
  if (!r.ok) {
    console.log('(상세 등록 실패, 기본 방식으로 다시 시도) ' + r.out.slice(0, 200));
    r = sh('schtasks', ['/Create', '/F', '/TN', TASK, '/SC', 'MINUTE', '/MO', '30', '/TR', 'wscript.exe "' + vbs + '"']);
  }
  if (!r.ok) throw new Error('자동 실행 등록 실패: ' + r.out.slice(0, 300));
  stopOracle(cfg);
  console.log('\n켰어요. 이 PC 가 켜져 있는 동안 30분마다 창 없이 배민 운영 현황을 DONWAY 로 보내요.');
  console.log('- PC 를 끄거나 잠자기(절전)에 들어가면 멈추고, 다시 켜서 윈도우 로그인하면 이어서 돌아요.');
  console.log('- 화면 잠금·모니터 꺼짐은 괜찮아요.');
  console.log('- 끄려면 배민자동끄기.bat. 기록: ' + path.join(DIR, 'fetch.log'));
}

try {
  if (process.platform !== 'win32') throw new Error('윈도우 PC 에서만 써요.');
  if (process.argv[2] === 'off') off(); else on();
} catch (e) { console.error('\n문제가 생겼어요: ' + e.message); process.exitCode = 1; }
