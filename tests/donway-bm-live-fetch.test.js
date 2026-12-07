// 배민 실시간 운영 현황 자동 수집(오라클, 2026-12-07) — 화면 글자 → 운영현황 값
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const { parse, looksValid } = require('../bm-live-fetch/parse');
const txt = fs.readFileSync(path.join(__dirname, 'fixtures', 'bm-live-page.txt'), 'utf8');

test('기준 시각 · 일일 현황 · 시간 외', () => {
  const v = parse(txt);
  assert.strictEqual(v.at, '12.7 10시 19분');
  assert.deepStrictEqual([v.acc, v.accTag, v.done, v.prog, v.can, v.rej, v.otDone, v.otRiders], [100, '양호', 20, 5, 0, 0, 19, 3]);
  assert.ok(looksValid(v));
});
test('슬롯 4칸', () => {
  assert.deepStrictEqual(parse(txt).slots, [
    { pct: 52.6, done: 20, tg: 38, st: '진행중' },
    { pct: 0, done: 0, tg: 36, st: '예정' },
    { pct: 0, done: 0, tg: 60, st: '예정' },
    { pct: 0, done: 0, tg: 46, st: '예정' },
  ]);
});
test('숫자와 단위가 한 줄에 붙어 있어도 읽음', () => {
  const v = parse('12.7 10시 19분 기준\n일일 현황\n수락률 양호 95.5%\n완료 1,234건 진행중 5건 취소 2건 거절 3건\n시간 외 배달현황\n완료 7건 운행 라이더 2명\n슬롯별 달성률\n종료\n아침점심피크 9-13시\n120%\n완료 46건\n목표 38건');
  assert.deepStrictEqual([v.acc, v.done, v.can, v.rej, v.otDone, v.otRiders], [95.5, 1234, 2, 3, 7, 2]);
  assert.deepStrictEqual(v.slots[0], { pct: 120, done: 46, tg: 38, st: '달성' });
});
test('로그인 화면 글자면 값 없음', () => {
  assert.ok(!looksValid(parse('로그인\n아이디\n비밀번호')));
});

// 한국 프록시 입력 형식 (2026-12-07)
test('parseProxy: 주소:포트:아이디:비밀번호 / URL / 빈칸', () => {
  const { parseProxy } = require('../bm-live-fetch/login.js');
  assert.deepStrictEqual(parseProxy('1.2.3.4:8080:user1:pa:ss'), { server: 'http://1.2.3.4:8080', username: 'user1', password: 'pa:ss' });
  assert.deepStrictEqual(parseProxy('http://u:p%40x@kr.example.com:3128'), { server: 'http://kr.example.com:3128', username: 'u', password: 'p@x' });
  assert.strictEqual(parseProxy(''), null);
  assert.strictEqual(parseProxy('엉뚱한 값'), null);
});
