// DONWAY 쿠팡이츠 정산 — 비밀번호 걸린 엑셀 풀기 + 하루치 '일별 정산 리포트' 읽기 (2026-12-06)
// 실행: npm i --no-save xlsx@0.18.5 && node --test tests/donway-xlsx-unlock.test.js
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

let XLSX = null;
try { XLSX = require('xlsx'); } catch (e) {}
const src = fs.readFileSync(path.join(__dirname, '..', 'donway-pages', 'index.html'), 'utf8');
const a = src.indexOf('// ── 비밀번호 걸린 엑셀');
const b = src.indexOf('function _dwDeliveryFileLoad(file', a); // 2026-12 인자(kind) 추가로 이름만 찾음
const ctx = { XLSX, crypto: globalThis.crypto, atob, TextDecoder, Uint8Array, Int32Array, Math, String, Error, Promise, parseInt, parseFloat, window: {}, localStorage: null, toast() {}, esc: (s) => String(s) };
vm.createContext(ctx);
vm.runInContext(src.slice(a, b), ctx);
const fx = new Uint8Array(fs.readFileSync(path.join(__dirname, 'fixtures', 'eats-daily-locked.xlsx')));
const opt = { skip: !XLSX && 'xlsx 패키지 없음' };

test('SHA-512 표준값', () => {
  const h = Buffer.from(ctx._dwSha512(new TextEncoder().encode('abc'))).toString('hex');
  assert.strictEqual(h.slice(0, 32), 'ddaf35a193617abacc417349ae204131');
  const long = new Uint8Array(200).fill(97);
  assert.strictEqual(Buffer.from(ctx._dwSha512(long)).toString('hex'), require('crypto').createHash('sha512').update(Buffer.from(long)).digest('hex'));
});

test('잠긴 파일 감지', opt, () => {
  assert.strictEqual(ctx._dwXlsxIsLocked(fx), true);
  assert.strictEqual(ctx._dwXlsxIsLocked(new Uint8Array([0x50, 0x4b, 3, 4, 0, 0, 0, 0])), false);
});

test('틀린 비밀번호 → WRONG_PASSWORD, 맞으면 xlsx(zip)로 풀림', opt, async () => {
  await assert.rejects(ctx._dwXlsxDecrypt(fx, '0000'), /WRONG_PASSWORD/);
  const out = await ctx._dwXlsxDecrypt(fx, 'test1234');
  assert.strictEqual(out[0], 0x50); assert.strictEqual(out[1], 0x4b);
  const wb = XLSX.read(out, { type: 'array', cellDates: false, raw: true });
  assert.strictEqual(wb.SheetNames.join(','), '종합,오더별 상세 내역서');
  // 일별 리포트 → 일자별 모양 (날짜·성함·총 정산 오더수·정산금액(부가세 포함, 병합칸 오른쪽 값))
  const rows = ctx._dwCpDailyRows(wb);
  //   2026-12-08~10 뒤 칸 추가: 라이더별 실지급액(rp) · 시간제보험(bo, 없으면 '') · 정산 예정금액(부가세 제외, se)
  assert.strictEqual(JSON.stringify(rows.slice(1)), JSON.stringify([['', 46361, '', '홍길동1234', 10, 11000, 9100, '', 10000, ''], ['', 46361, '', '김테스트5678', 2, 2200, 1820, '', 2000, '']]));
});

test('주간 파일(일자별 정산내역 시트 있음)은 일별 변환 안 함', opt, () => {
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([['일별 정산 리포트']]), '종합');
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([['날짜', '성함']]), '일자별 정산내역');
  assert.strictEqual(ctx._dwCpDailyRows(wb), null);
});

// 2026-12-26: 하루치 파일에서 쿠팡이 먼저 뺀 돈(시간제보험·차감내역)을 읽어 익일 정산서 줄로 (받을 금액은 그대로)
test('하루치 파일의 시간제보험·차감내역(사유별)을 읽음', opt, () => {
  const wb = XLSX.utils.book_new();
  const H1 = ['', '라이선스 ID', '성함', '총 정산예정 금액', '', '총 정산 오더수', '정산금액', '총 지원금', '차감내역', '①과세 항목', '비과세 항목', '', '', '', '', '', '정산 예정금액', '라이더별 실지급액', '⑧수수료 차감 금액', '보수액'];
  const H2 = ['', '', '', '', '', '', '', '', '', '총 정산금액', '②사업주부담 고용보험', '③기사부담 고용보험', '④사업주부담 산재보험', '⑤기사부담 산재보험', '⑥시간제보험', '⑦보험료 소급'];
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([['일별 정산 리포트'], ['', 46382], [], H1, H2,
    ['', '1', '류근복8921', '', 150000, 40, 136000, 0, 0, 136000, 0, 0, 0, 0, -5831, 0, 130169, 130169, 136000, 109000],
    ['', '2', '정교현6776', '', 110000, 30, 100000, 0, -9210, 90790, 0, 0, 0, 0, 0, 0, 90790, 90790, 90790, 72000],
    ['', '3', '홍길동1234', '', 55000, 15, 50000, 0, -3000, 47000, 0, 0, 0, 0, 0, 0, 47000, 47000, 47000, 37000]]), '종합');
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([[], ['차감내역'], [], ['주문일자', '축약형ID', '성함', '구분', '스토어명', '배정시간', '메뉴가', '배달비', '금액'],
    ['2026-12-25', 'A', '정교현6776', '다른주소로 오배달', '가게', '', '5000', '4210', '9210'],
    ['2026-12-25', 'B', '홍길동1234', '분실/파손', '가게', '', '1000', '0', '1000']]), '차감내역');
  const rows = ctx._dwCpDailyRows(wb);
  assert.strictEqual(rows[0][9], '쿠팡이뺀돈');
  assert.deepStrictEqual(JSON.parse(rows[1][9]), [{ k: '시간제보험', v: 5831 }]);
  assert.strictEqual(rows[1][8], 130169);
  assert.deepStrictEqual(JSON.parse(rows[2][9]), [{ k: '다른주소로 오배달', v: 9210 }]);
  // 사유 합이 칸 금액과 다르면 사유로 나누지 않고 한 줄로
  assert.deepStrictEqual(JSON.parse(rows[3][9]), [{ k: '쿠팡 차감', v: 3000 }]);
  assert.strictEqual(JSON.stringify(ctx._cpCxAdd([{ k: '시간제보험', v: 100 }], [{ k: '시간제보험', v: 50 }, { k: '분실/파손', v: 30 }])), JSON.stringify([{ k: '시간제보험', v: 150 }, { k: '분실/파손', v: 30 }]));
});
