// 쿠팡이츠 라이더 표 '상태' 칸(배달 중·온라인·오프)을 대리점 실시간 현황 기사별 표에 보여 줌
// 실행: node --test tests/donway-cp-rider-status.test.js
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');

const html = fs.readFileSync(path.join(__dirname, '..', 'donway-pages', 'index.html'), 'utf8');
const worker = fs.readFileSync(path.join(__dirname, '..', '_worker.js'), 'utf8');
const a = html.indexOf('function _clRdSt('), b = html.indexOf('function _clAdminRender(', a);
const src = html.slice(a, b);

function load(pg) {
  const window = { _clA: { pg: pg || 0 } };
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  return new Function('window', 'esc', '_clAcc', '_clF', '_accCol', '_blHm', src + '\nreturn { _clRdSt, _clRdStSum, _clRidersAdminHtml };')(
    window, esc, o => (o.done || o.rej) ? Math.round(o.done / (o.done + (o.rej || 0)) * 1000) / 10 : null, v => v == null ? '-' : String(v), () => '#111', () => '21:20');
}
const R = list => ({ at: new Date(Date.now() - 7 * 60e3).toISOString(), list });

test('상태 글자를 배달 중·온라인·오프로 풀이', () => {
  const { _clRdSt } = load();
  assert.strictEqual(_clRdSt('배달 중').k, 'run');
  assert.strictEqual(_clRdSt('배달수행중').k, 'run');
  assert.strictEqual(_clRdSt('온라인').k, 'on');
  assert.strictEqual(_clRdSt('대기').k, 'on');
  assert.strictEqual(_clRdSt('오프라인').k, 'off');
  assert.strictEqual(_clRdSt('dot:34,197,94').k, 'dot');
  assert.strictEqual(_clRdSt('휴식').t, '휴식');
  assert.strictEqual(_clRdSt(''), null);
});

test('상태가 들어오면 표에 상태 칸과 합계·몇 분 전 기준이 보임', () => {
  const { _clRidersAdminHtml } = load();
  const h = _clRidersAdminHtml(R([{ n: '가', h: 'A', done: 10, rej: 1, st: '배달 중' }, { n: '나', h: 'A', done: 5, st: '오프라인' }, { n: '다', h: 'A', done: 2, st: '온라인' }]), '');
  assert.match(h, /<th>상태<\/th>/);
  assert.match(h, /지금 상태 · 배달 중 1명 · 온라인 1명 · 오프 1명/);
  assert.match(h, /\(7분 전 기준\)/);
});

test('상태가 안 들어오면(옛 수집기) 표는 지금 그대로', () => {
  const { _clRidersAdminHtml } = load();
  const h = _clRidersAdminHtml(R([{ n: '가', h: 'A', done: 10, rej: 1 }]), '');
  assert.ok(!/상태/.test(h));
});

test('색 점만 들어오면 짐작해서 풀지 않고 안내만', () => {
  const { _clRidersAdminHtml } = load();
  const h = _clRidersAdminHtml(R([{ n: '가', h: 'A', done: 10, st: 'dot:34,197,94' }]), '');
  assert.ok(!/<th>상태<\/th>/.test(h));
  assert.match(h, /색으로만/);
});

test('서버가 상태 글자를 받아 넘기고 문법이 맞다', () => {
  assert.ok(/t\(R\.st,16\)/.test(worker));
  const tmp = path.join(os.tmpdir(), 'dw-worker-check-st-' + process.pid + '.mjs');
  fs.writeFileSync(tmp, worker);
  try { execFileSync(process.execPath, ['--check', tmp], { stdio: 'pipe' }); } finally { fs.unlinkSync(tmp); }
});
