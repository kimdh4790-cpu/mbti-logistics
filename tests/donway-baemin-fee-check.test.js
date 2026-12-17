// DONWAY 배민 정산 — '배민 정산서와 맞춰 보기': 거점별 엑셀(파일) 그대로의 합계와 거점 기사 합계가 다른 이유를 보여 줌
// (2026-12-17 배민 대리점 "총 배달처리비가 배민 정산서와 안 맞아요")
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');

const src = fs.readFileSync(path.join(__dirname, '..', 'donway-pages', 'index.html'), 'utf8');
const cut = (a, b) => { const i = src.indexOf(a), j = src.indexOf(b, i); if (i < 0 || j < 0) throw new Error('not found ' + a); return src.slice(i, j); };
const code = 'var esc=function(x){return String(x);};var _DA_SLOTS=[];function _bmSlotOf(){return "etc";}' + cut('function _bmWeekStart(', '// 주 문서 하나에서 기사 1명 요약') + cut('// 배민 정산서와 맞춰 보기 카드', 'function _bsTier(');
const api = new Function('window', code + '\nreturn {_bmParseRows,_bmMergeWeek,_bmHubFees,_bsFeeCheck,_bmNum};')({});
const H = ['배달번호', '운행일', '배달상태', '라이더명', 'User ID', '배달처리비'];
const file = (hub, rows) => { const g = api._bmParseRows([H].concat(rows)); g.hub = hub; return g; };

test('금액이 글자("3,200")로 와도 읽고, 배달료가 적힌 취소 건은 배민 정산서처럼 건수·합계에 넣음', () => {
  assert.strictEqual(api._bmNum('3,200'), 3200); assert.strictEqual(api._bmNum(3200), 3200); assert.strictEqual(api._bmNum(''), 0);
  const g = file('서원A', [['a1', '2026-12-09', '전달완료', '가', 'u1', '3,200'], ['a2', '2026-12-09', '배달취소', '가', 'u1', 1500], ['a3', '2026-12-09', '배달취소', '가', 'u1', 0], ['a1', '2026-12-09', '전달완료', '가', 'u1', 3200]]);
  const c = g.byDate['2026-12-09']['가_u1'];
  assert.strictEqual(c.fee, 4700); assert.strictEqual(c.done, 2); assert.strictEqual(c.cancel, 1); assert.deepStrictEqual(c.xf, { n: 1, v: 1500 }); assert.strictEqual(c.fb[1500], 1);
  assert.strictEqual(g.dup, 1); assert.strictEqual(g.dupFee, 3200);
});
test('거점을 오가는 기사: 거점 파일 합계와 거점 기사 합계가 다르고 이유가 나옴', () => {
  const d = '2026-12-09';
  const A = file('서원A', [['a1', d, '전달완료', '가', 'u1', 3000], ['a2', d, '전달완료', '나', 'u2', 4000]]);
  const B = file('상당A', [['b1', d, '전달완료', '가', 'u1', 5000], ['b2', d, '전달완료', '다', 'u3', 6000]]);
  const mg = api._bmMergeWeek({}, [d], [A, B]);
  const doc = { riders: mg.riders, srcDays: mg.srcDays };
  const HF = api._bmHubFees(doc);
  assert.strictEqual(HF.hubs['서원A'].fee, 7000); assert.strictEqual(HF.hubs['상당A'].fee, 11000);
  // 서원A 기사 = 가(두 거점 합 8,000)·나(4,000)
  const list = [{ key: '가_u1', fee: 8000 }, { key: '나_u2', fee: 4000 }];
  const h = api._bsFeeCheck(doc, list, '서원A', (k) => k, '\0none');
  assert.ok(h.includes('7,000원')); assert.ok(h.includes('12,000원')); assert.ok(h.includes('+5,000원')); assert.ok(h.includes('상당A에서 탄 1건'));
  const all = api._bsFeeCheck(doc, [{ key: '가_u1', fee: 8000 }, { key: '나_u2', fee: 4000 }, { key: '다_u3', fee: 6000 }], '', (k) => k, '\0none');
  assert.ok(all.includes('7,000원')); assert.ok(all.includes('11,000원')); assert.ok(all.includes('18,000원'));
  // 상당A 쪽: 가 가 서원A 기사라 상당A 합계에 없음
  const hb = api._bsFeeCheck(doc, [{ key: '다_u3', fee: 6000 }], '상당A', (k) => k, '\0none');
  assert.ok(hb.includes('−5,000원'));
});
test('거점이 하나뿐이고 취소 처리비도 없으면 카드 없음', () => {
  const d = '2026-12-09', A = file('', [['a1', d, '전달완료', '가', 'u1', 3000]]);
  const mg = api._bmMergeWeek({}, [d], [A]);
  assert.strictEqual(api._bsFeeCheck({ riders: mg.riders, srcDays: mg.srcDays }, [{ key: '가_u1', fee: 3000 }], '', (k) => k, '\0none'), '');
});
