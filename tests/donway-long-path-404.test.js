// 너무 긴 주소(밖에서 찔러 보는 없는 주소)는 KV 조회 전에 404 — 500·오류 알림이 되지 않게 (2026-12-27)
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');

const src = fs.readFileSync(path.join(__dirname, '..', '_worker.js'), 'utf8');

test('정적 파일 서빙 바로 앞에 긴 주소 404 가드가 있음', () => {
  const i = src.indexOf('const assetResp = await fetchAsset(url.pathname, request, env);');
  assert.ok(i > 0);
  const before = src.slice(i - 400, i);
  assert.match(before, /TextEncoder\(\)\.encode\(url\.pathname\)\.length > 480\) return new Response\('404: Not Found', \{ status: 404/);
});

test('가드 식: 480바이트 넘으면 걸리고 보통 주소는 통과 (한글은 바이트로 셈)', () => {
  const over = p => new TextEncoder().encode(p).length > 480;
  assert.strictEqual(over('/settle'), false);
  assert.strictEqual(over('/@id/__vite-browser-external:' + 'a'.repeat(600)), true);
  assert.strictEqual(over('/' + '가'.repeat(170)), true); // 510바이트
  assert.strictEqual(over('/' + '가'.repeat(100)), false);
});
