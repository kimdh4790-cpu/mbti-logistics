// DONWAY 기사 현황 입력 — 쿠팡이츠 탭 (2026-12-06)
// 실행: npm i --no-save xlsx@0.18.5 && node --test tests/donway-driver-status-eats.test.js
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

let XLSX = null;
try { XLSX = require('xlsx'); } catch (e) {}
const src = fs.readFileSync(path.join(__dirname, '..', 'donway-pages', 'index.html'), 'utf8');
const worker = fs.readFileSync(path.join(__dirname, '..', '_worker.js'), 'utf8');
function cut(a, b) { const i = src.indexOf(a), j = src.indexOf(b, i); assert.ok(i >= 0 && j > i, a); return src.slice(i, j); }

const ctx = { XLSX, crypto: globalThis.crypto, atob, TextDecoder, Uint8Array, Int32Array, Math, String, Error, Promise, parseInt, parseFloat, JSON, Object, Date, console,
  window: {}, localStorage: null, toast() {}, esc: (s) => String(s), _CU: null, _COMPANY_CFG: null };
vm.createContext(ctx);
vm.runInContext(cut('// ── 비밀번호 걸린 엑셀', 'function _dwDeliveryShowPreview('), ctx);
vm.runInContext(cut('var _DW_EATS_DEFAULT=', 'var _DW_DOW='), ctx);
vm.runInContext(cut('var _DW_DOW=', 'function _dwEatsMonthDays('), ctx);
vm.runInContext('var _BM_DOW=["일","월","화","수","목","금","토"];' + cut('function _bmAddDays(', 'function _bmNormName(') + cut('function _bmNormName(', '\n') + cut('function _bmMatchDriver(', 'function _bmFindRiderKey('), ctx);
vm.runInContext(cut('function _daCpWeekOf(', 'function _daCpRender('), ctx);
vm.runInContext(cut('function _cpDriverWeekCard(', '// 기사 화면: 이번 주(수~화) 누적 카드'), ctx);
vm.runInContext('function _cpPayCheer(){return [];}', ctx); // 응원 문구는 이 점검 대상 아님 (2026-12-11 숨김 중)
const opt = { skip: !XLSX && 'xlsx 패키지 없음' };

test('잠긴 하루치 일별 리포트 → 기사별 날짜·건수 (정산 화면과 같은 파서)', opt, async () => {
  const fx = new Uint8Array(fs.readFileSync(path.join(__dirname, 'fixtures', 'eats-daily-locked.xlsx')));
  const wb = XLSX.read(await ctx._dwXlsxDecrypt(fx, 'test1234'), { type: 'array', cellDates: false, raw: true });
  const R = ctx._dwCpParseWb(wb);
  assert.strictEqual(R.daily, true);
  const hong = R.parsed.find((p) => p.name === '홍길동1234');
  // 2026-12-08~10: 라이더별 실지급액(rp)·정산 예정금액(se)도 같이 읽음
  assert.deepStrictEqual(JSON.parse(JSON.stringify(hong.days)), { '2026-12-05': { orders: 10, amount: 11000, rp: 9100, se: 10000 } });
});

test('쿠팡이츠 파일이 아니면 이유를 담은 오류', opt, () => {
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([['배달번호', '라이더명'], ['1', '김']]), 'Sheet1');
  assert.throws(() => ctx._dwCpParseWb(wb), (e) => e.dwMsg === true);
});

test('한 주(수~화) 요약: 그 주 날짜만, 완료·거절 합계', () => {
  const r = { name: '홍길동', days: { '2026-12-01': { done: 9, rej: 0 }, '2026-12-02': { done: 20, rej: 1 }, '2026-12-04': { done: 15, rej: 2 }, '2026-12-09': { done: 3, rej: 0 } } };
  const s = ctx._daCpWeekOf(r, '2026-12-02');
  assert.strictEqual(s.weekEnd, '2026-12-08');
  assert.strictEqual(s.latest, '2026-12-04');
  assert.deepStrictEqual(JSON.parse(JSON.stringify(s.total)), { done: 35, rej: 3, can: 0, pd: 35 }); // 취소 칸, pd = 수락률용 실적(없으면 완료) 2026-12-17 (2026-12-10)
  assert.strictEqual(s.days.length, 2);
  assert.strictEqual(ctx._dwEatsWeekKey('2026-12-08'), '2026-12-02');
});

test('엑셀 이름 뒤 숫자(홍길동1234)도 기사 목록 이름과 연결', () => {
  ctx.window._daDrivers = [{ uid: 'u1', name: '홍길동' }, { uid: 'u2', name: '김철수' }];
  vm.runInContext('window=this.window', ctx);
  assert.strictEqual(ctx._bmMatchDriver({ name: '홍길동1234' }).uid, 'u1');
  assert.strictEqual(ctx._bmMatchDriver({ name: '박없음5678' }), null);
});

test('기사 앱 카드: 본인 것만, 금액 없음, 이츠만 하는 기사는 이츠 카드만', () => {
  const cp = JSON.stringify({ week: '2026-12-02', weekEnd: '2026-12-08', latest: '2026-12-04', total: { done: 35, rej: 3 }, days: [{ date: '2026-12-02', done: 20, rej: 1 }, { date: '2026-12-04', done: 15, rej: 2 }], forAu: 'u1', name: '홍길동1234' });
  ctx._CU = { role: 'driver', uid: 'u1' };
  const h = ctx._cpDriverWeekCard(cp);
  assert.ok(h.includes('쿠팡이츠 이번 주 누적') && h.includes('35'));
  assert.ok(!/원</.test(h), '금액 표시 없음');
  ctx._CU = { role: 'driver', uid: 'u9' };
  assert.strictEqual(ctx._cpDriverWeekCard(cp), '');
  ctx._CU = { role: 'driver', uid: 'u1' };
  assert.strictEqual(ctx._cpDriverOnly({ cpDays: cp, peaks: {}, daily: {} }), true);
  assert.strictEqual(ctx._cpDriverOnly({ cpDays: cp, bmDays: '{"x":1}' }), false);
  assert.strictEqual(ctx._cpDriverOnly({ cpDays: '', peaks: {} }), false);
});

test('Worker: cpDays만 따로 저장(배민 칸 안 건드림)하고 조회에 포함', () => {
  const i = worker.indexOf('if (body.cpDaysOnly)');
  assert.ok(i > 0);
  const blk = worker.slice(i, worker.indexOf('if (body.cpeOnly)', i));
  assert.ok(blk.includes("cpDays:{stringValue") && !blk.includes('peakAm') && !blk.includes('bmDays'));
  assert.ok(worker.includes("cpDays:f.cpDays?.stringValue||''"));
});
