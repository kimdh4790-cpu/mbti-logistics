// 쿠팡이츠 실시간 현황 자동 수집(2026-12-08) — 파트너 화면 글자·표 → 값 (사용자 캡처 기준 가짜 이름)
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const { parseDash, looksValid, parseHubTable, parseRiderTable } = require('../bm-live-fetch/cp-parse');
const txt = fs.readFileSync(path.join(__dirname, 'fixtures', 'cp-live-dash.txt'), 'utf8');

test('오늘의 실적', () => {
  const v = parseDash(txt);
  assert.strictEqual(v.range, '12.7 6:00 ~ 12.8 5:59');
  assert.deepStrictEqual(v.today, { pct: 0, st: '하루 목표 진행중', asg: 64, proc: 0, left: 64, rejN: null, rejP: null, canB: null, canA: null });
  assert.ok(looksValid(v));
});
test('피크타임 5칸 (점심 피크 / 점심 논피크 구분)', () => {
  const p = parseDash(txt).peaks;
  assert.deepStrictEqual(p.map(x => [x.n, x.tg, x.done, x.left, x.st]), [
    ['아침', 2, 0, 2, ''], ['점심 피크', 10, 0, 10, '진행중'], ['점심 논피크', 12, 0, 12, ''], ['저녁 피크', 25, 0, 25, ''], ['저녁 논피크', 15, 0, 15, '']]);
});
test('주간 실적', () => {
  assert.deepStrictEqual(parseDash(txt).week, { range: '12.2 ~ 12.8', pct: 4.2, pkA: 0, pkT: 14, npA: 0, npT: 19, allA: 0, allT: 33, rejP: 7.1 });
});
test('숫자가 있는 날', () => {
  const v = parseDash('실시간 오늘의 실적\n35.5%\n배정 물량 1,064건 처리 물량 380건 잔여 물량 684건\n총 거절 수 12 거절률 3.1% 수락전 취소 2 수락후 취소 1\n피크타임별 현황\n점심 피크\n120%\n종료\n잔여\n0\n목표/완료\n10/12');
  assert.deepStrictEqual([v.today.pct, v.today.asg, v.today.proc, v.today.rejN, v.today.rejP, v.today.canB, v.today.canA], [35.5, 1064, 380, 12, 3.1, 2, 1]);
  assert.deepStrictEqual(v.peaks[1], { n: '점심 피크', pct: 120, left: 0, tg: 10, done: 12, st: '종료' });
  assert.strictEqual(v.peaks[2].tg, null);
});
test('로그인 화면이면 값 없음', () => { assert.ok(!looksValid(parseDash('로그인\n아이디\n비밀번호'))); });

test('협력사 표 (묶음 머리글)', () => {
  const cols = ['오늘 누적 현황 협력사', '오늘 누적 현황 거절 율', '오늘 누적 현황 순서 미준수', '현재 시간대 현황 할당 현황', '현재 시간대 현황 목표', '현재 시간대 현황 배정', '현재 시간대 현황 완료', '현재 라이더 현황 전체', '현재 라이더 현황 온 라 인', '현재 라이더 현황 배달유형', ''];
  const rows = [['동래중앙(Z)', '-', '-', '점심피크 | 소진 중', '10건', '-', '-', '0명', '0명', '이츠플러스 0명 | 일반 0명', ''],
    ['수영중앙', '2.5%', '1', '점심피크 | 소진 중', '10건', '4', '3', '2명', '1명', '이츠플러스 2명 | 일반 0명', '']];
  assert.deepStrictEqual(parseHubTable({ cols, rows })[1], { n: '수영중앙', rejP: 2.5, order: 1, tg: 10, asg: 4, done: 3, tot: 2, online: 1, slot: '점심피크', slotSt: '소진 중', plus: 2, normal: 0 });
});
test('라이더 표: 이름·연락처 분리, 소수 건수', () => {
  const cols = ['라이더 정보 협력사 1개', '라이더 정보 이름 / 연락처 2명', '종합기록 거절/무시 4.8건', '종합기록 취소 0건', '종합기록 완료 16.4건', '종합기록 순서 미준수 0건', '피크별 상세 완료 건수 점심피크 0건', '피크별 상세 완료 건수 저녁피크 12.4건', '피크별 상세 완료 건수 논피크 4건'];
  const rows = [['수영중앙', '홍길동 010-1234-5678 >', '4.8건', '-', '12.4건', '-', '-', '12.4건', '-'],
    ['수영중앙', '김테스트 010-2222-3333', '-', '-', '4건', '-', '-', '-', '4건']];
  const r = parseRiderTable({ cols, rows });
  assert.deepStrictEqual(r[0], { h: '수영중앙', n: '홍길동', rej: 4.8, can: null, done: 12.4, order: null, lp: null, dp: 12.4, np: null, ph: '01012345678' });
  assert.strictEqual(r[1].np, 4);
});

// 크롬 확장 프로그램(cp-ext, 2026-12-14)은 같은 파서를 복사해 씀 — 둘이 달라지면 실패
test('확장 프로그램 파서 = 수집기 파서', () => {
  const a = fs.readFileSync(path.join(__dirname, '..', 'bm-live-fetch', 'cp-parse.js'), 'utf8');
  const b = fs.readFileSync(path.join(__dirname, '..', 'bm-live-fetch', 'cp-ext', 'cp-parse.js'), 'utf8');
  assert.strictEqual(b, a, 'bm-live-fetch/cp-parse.js 를 cp-ext/cp-parse.js 로 다시 복사하세요');
});
test('표 읽기 함수도 파서에서 꺼낼 수 있음', () => {
  const p = require('../bm-live-fetch/cp-parse');
  assert.strictEqual(typeof p.readTablesInPage, 'function');
  assert.ok(p.findTable([{ cols: ['협력사', '목표'], rows: [] }], /협력사/));
});

// 2026-12-15 사용자 폰 화면: '배정 물량 110'(건 없음)·'총 거절 3.6'(수 없음), 거점 화면 라이더 표의 '비어있음' 칸
test('폰 화면 글자 모양도 읽음', () => {
  const t = ['수영중앙', '실시간 현황', '실시간 오늘의 실적', '31.3%', '하루 목표 미달중', '오늘의 실적', '배정 물량', '110', '처리 물량', '34.4', '잔여 물량', '75.6',
    '거절/취소', '총 거절', '3.6', '거절률', '9.5%', '수락전 취소', '3.6', '수락후 취소', '0', '피크타임별 현황', '아침', '66.7%', '잔여', '1', '목표/완료', '3/2',
    '점심 피크', '15.3%', '잔여', '14.4', '목표/완료', '17/2.6'].join('\n');
  const v = parseDash(t);
  assert.deepStrictEqual([v.today.pct, v.today.asg, v.today.proc, v.today.left, v.today.rejN, v.today.rejP, v.today.canB, v.today.canA], [31.3, 110, 34.4, 75.6, 3.6, 9.5, 3.6, 0]);
  assert.deepStrictEqual([v.peaks[0].tg, v.peaks[0].done, v.peaks[1].tg, v.peaks[1].done, v.peaks[1].left], [3, 2, 17, 2.6, 14.4]);
  const r = parseRiderTable({ cols: ['우선순위', '이름 / 연락처 총 3명', '우선순위 변경', '상태 온라인 0명', '거절/무시 1.6건', '취소 0건', '완료 28건'],
    rows: [['우선순위 1', '비어있음', '교체', '', '', '', ''], ['-', '김가나 010-1111-2222', '', '오프라인', '1.6건', '0건', '28건']] });
  assert.deepStrictEqual(r.map(x => [x.n, x.rej, x.done]), [['김가나', 1.6, 28]]);
});

test('화면에만 있는 시간대(밤 논피크)도 읽음', () => {
  const v = parseDash('피크타임별 현황\n아침\n66.7%\n잔여\n1\n목표/완료\n3/2\n밤 논피크\n50%\n잔여\n2\n목표/완료\n4/2');
  assert.deepStrictEqual(v.peaks.map(p => p.n), ['아침', '점심 피크', '점심 논피크', '저녁 피크', '저녁 논피크', '밤 논피크']);
  assert.deepStrictEqual([v.peaks[0].tg, v.peaks[0].done, v.peaks[5].tg, v.peaks[5].done, v.peaks[5].pct], [3, 2, 4, 2, 50]);
});

test('라벨이 먼저 모여 있고 숫자가 뒤에 오는 화면·특수 공백도 읽음', () => {
  const t = ['실시간 오늘의​ 실적', '31.3%', '오늘의 실적', '배정 물량', '처리 물량', '잔여 물량', '110', '34.4', '75.6',
    '총 거절', '거절률', '수락전 취소', '수락후 취소', '3.6', '9.5%', '3.6', '0', '피크타임별 현황', '점심 피크', '15.3%', '잔여', '목표/완료', '14.4', '17/2.6'].join('\n');
  const v = parseDash(t);
  assert.deepStrictEqual([v.today.pct, v.today.asg, v.today.proc, v.today.left, v.today.rejN, v.today.rejP, v.today.canB, v.today.canA], [31.3, 110, 34.4, 75.6, 3.6, 9.5, 3.6, 0]);
  assert.deepStrictEqual([v.peaks[1].pct, v.peaks[1].left, v.peaks[1].tg, v.peaks[1].done], [15.3, 14.4, 17, 2.6]);
});
