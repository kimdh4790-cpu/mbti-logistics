// DONWAY 쿠팡이츠 — 팀장 수당 (사용자 2026-12-22 "류근복 팀장수당 낼부터 적용되게 정산서에 칸", "주", "익일정산과 무관하게 프모처럼", "관리자가 등록")
//  등록한 기사만, 시작일이 든 주(수~화)부터 주 정산에 한 주 한 번. 세전에 더해 공제, 회사 수입에서 빠짐. 수락률·일평균 조건 없음
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');

const src = fs.readFileSync(path.join(__dirname, '..', 'donway-pages', 'index.html'), 'utf8');
const a = src.indexOf('var _DW_EATS_DEFAULT=');
const b = src.indexOf('// ── 정산 방식 설정 모달 ──');
const api = new Function(src.slice(a, b) + '\nreturn {_DW_EATS_DEFAULT,_dwEatsCalcDriver,_dwTlHit,_dwTlItems};')();

// 12.16(수)~12.22(화) 주 3일, 12.23(수)~12.29(화) 주 3일
const days = ['2026-12-16', '2026-12-17', '2026-12-18', '2026-12-23', '2026-12-24', '2026-12-25'].map(d => ({ date: d, orders: 20, amount: 0, rejected: 5 }));
const cfg = Object.assign({}, api._DW_EATS_DEFAULT, { weekStart: 3, events: [], evSets: [], evAcc: 90, evAvg: 35, overGate: true, marginType: 'pct', marginVal: 0, overMin: 150, overAmt: 1700 });
const run = (rider, tl) => api._dwEatsCalcDriver(days, 0, 120, cfg, 600000, { manual: {}, rider, tl });
const TL = [{ name: '류근복', amt: 100000, from: '2026-12-23', to: '' }];

test('시작일이 든 주부터만 한 주 한 번, 세전에 더해 공제하고 회사 수입에서 빠짐', () => {
  const r0 = run('류근복', []), r = run('류근복', TL);
  const it = r.evItems.filter(x => x.id === 'tl');
  assert.strictEqual(it.length, 1);
  assert.strictEqual(it[0].week, '2026-12-23');
  assert.strictEqual(it[0].ok, true);
  assert.strictEqual(it[0].amt, 100000);
  assert.strictEqual(r.ev - r0.ev, 100000);
  assert.strictEqual(r.gross - r0.gross, 100000);
  assert.strictEqual(r.company - r0.company, -100000);
  assert.strictEqual(r.tax, Math.round(r.gross * cfg.taxRate)); // 공제는 수당 포함 세전 기준
  assert.ok(r.net - r0.net > 90000 && r.net - r0.net < 100000);
});
test('수락률·일평균 조건과 무관 (수락률 80%, 일평균 20건이어도 지급)', () => {
  assert.strictEqual(run('류근복', TL).ev, 100000);
});
test('등록 안 한 기사는 그대로, 이름 뒤 숫자 4자리가 붙은 엑셀 이름도 같은 사람으로', () => {
  assert.strictEqual(run('김철수', TL).evItems.filter(x => x.id === 'tl').length, 0);
  assert.strictEqual(run('류근복1234', TL).ev, 100000);
  assert.strictEqual(api._dwTlHit('류근복1234', '류근복5678'), false);
  assert.strictEqual(api._dwTlHit('류근복', '류근복팀'), false);
});
test('주 중간(목요일) 시작일도 그 주부터, 끝나는 날이 든 주까지만', () => {
  const r = run('류근복', [{ name: '류근복', amt: 50000, from: '2026-12-17', to: '2026-12-20' }]);
  const it = r.evItems.filter(x => x.id === 'tl');
  assert.deepStrictEqual(it.map(x => x.week), ['2026-12-16']);
  assert.strictEqual(r.ev, 50000);
});
