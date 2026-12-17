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

// 기사별 '라이더 운행 현황' 표 → 값 (2026-12-07)
test('parseRiderTable: 묶음 머리글(합계)에서 완료·거절·취소·수락률', () => {
  const { parseRiderTable, enrichRiders } = require('../bm-live-fetch/parse.js');
  const g = ['푸드', '비마트', '스토어', '합계'];
  const cols = ['이름', '운행상태', ...g.map(x => 'SLA 배달완료 ' + x), ...g.map(x => 'SLA 거절 ' + x), ...g.map(x => 'SLA 취소 ' + x), ''];
  const rows = [
    ['김문석', '운행종료', '0', '0', '0', '0', '0', '0', '0', '0', '0', '0', '0', '0', ''],
    ['김민준', '운행중', '9', '0', '0', '9', '1', '0', '0', '1', '0', '0', '0', '0', ''],
    ['박진수', '운행중', '4', '3', '0', '7', '0', '0', '0', '0', '1', '0', '0', '1', ''],
  ];
  const r = parseRiderTable({ cols, rows });
  assert.deepStrictEqual(r.map(o => [o.n, o.st, o.done, o.rej, o.can, o.acc]), [
    ['김문석', '운행종료', 0, 0, 0, null], ['김민준', '운행중', 9, 1, 0, 90], ['박진수', '운행중', 7, 0, 1, 100]]);
  enrichRiders(r, { content: [{ riderName: '김민준', riderLoginId: 'kmj99', phoneNumber: '010-1234-5678', riderNo: 12345 }] });
  assert.strictEqual(r[1].id, 'kmj99');
  assert.strictEqual(r[1].ph, '01012345678');
  assert.strictEqual(r[0].id, undefined);
});

// DONWAY 화면: 대리점 기사별 표(10명씩) · 기사 본인 카드
test('화면: 대리점 기사별 표와 기사 본인 카드', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', 'donway-pages', 'index.html'), 'utf8');
  const i = src.indexOf("// 기사별 오늘 현황 (2026-12-07)"), j = src.indexOf('function _blSitesOf(raw)', i);
  const window = {};
  const ui = new Function('window', 'esc', '_blHm', '_blSitesHtml', '_blBoard', '_blDrvEmpty', 'document', '_accCol', '_blBotAnim', '_blBotCss', 'setTimeout',
    src.slice(i, j) + '\nreturn {_blRidersHtml,_blMineHtml,_blDrvInner};')(window, s => String(s).replace(/</g, '&lt;'), () => '12.7 12:30', () => 'SITES', () => 'BOARD', () => 'EMPTY', {}, (a) => (a == null ? 'X' : a >= 100 ? 'GOLD' : a >= 80 ? 'GREEN' : 'RED'), () => {}, () => '', () => {});
  window._blRidersData = { 서원A: { at: 'x', list: Array.from({ length: 12 }, (_, k) => ({ n: '기사' + k, st: k % 2 ? '운행중' : '운행종료', done: k, rej: 1, can: 0, acc: 50, u: k < 3 ? 'U' + k : undefined })) }, 상당A: { at: 'x', list: [{ n: '<b>', done: 1 }] } };
  const h = ui._blRidersHtml();
  assert.ok(h.includes('12명') && h.includes('연결 3명') && h.includes('1 / 2'));
  assert.ok(h.includes('기사9') && !h.includes('기사10'));
  window._blRdGo = null;
  const m = ui._blMineHtml([{ site: '서원A', at: 'x', r: { n: '김민준', st: '운행중', done: 9, rej: 1, can: 0, acc: 90 } }]);
  assert.ok(m.includes('김민준 님') && m.includes('서원A · 오늘 내 현황') && m.includes('data-cu="90"') && !m.includes('이미지'));
  // 전체 / 내 현황 탭 (사용자 2026-12-07 '전체·기사별 분리')
  window._blDrvMine = [{ site: '서원A', r: { n: '김민준', done: 1 } }]; window._blDrvSites = { 서원A: {} };
  let d = ui._blDrvInner();
  assert.ok(d.includes('전체 현황') && d.includes('내 현황') && d.includes('SITES') && !d.includes('김민준 님'));
  window._blDrvT = 'me'; d = ui._blDrvInner();
  assert.ok(d.includes('김민준 님') && !d.includes('SITES'));
  window._blDrvMine = []; window._blDrvSites = null; window._blDrvT = '';
  assert.strictEqual(ui._blDrvInner(), 'EMPTY');
});

test('라이더 상세 창 글자 → 이름·라이더 ID·휴대폰번호 (2026-12-07)', () => {
  const { parseRiderDetail, enrichRiders } = require('../bm-live-fetch/parse');
  const d = parseRiderDetail('라이더 상세\n기본 정보\n이름\n김민규\n운행 상태\n운행중\n라이더 ID\nkmg01\n휴대폰 번호\n010-1234-5678\n');
  assert.deepStrictEqual(d, { n: '김민규', id: 'kmg01', ph: '01012345678' });
  assert.deepStrictEqual(parseRiderDetail('라이더 상세\n휴대폰 번호\n010-****-5678'), { n: '', id: '', ph: '' });
  // 목록 응답의 합계 항목(completed.total 등)으로 숫자 채우기
  const r = [{ n: '김민규', done: 0, rej: 0, can: 0 }];
  enrichRiders(r, { data: [{ name: '김민규', status: 'WORKING', completed: { total: 9, food: 8, bmart: 1, store: 0 }, rejected: { total: 1 }, canceled: { total: 0 } }] });
  assert.strictEqual(r[0].done, 9); assert.strictEqual(r[0].rej, 1); assert.strictEqual(r[0].acc, 90);
});

test('거점 현황 카드(라이더봇 형식) 데이터 (2026-12-07)', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', 'donway-pages', 'index.html'), 'utf8');
  const i = src.indexOf('var _BL_BOTN='), j = src.indexOf('function _blBotHtml(', i);
  const D = new Function(src.slice(i, j) + '\nreturn _blBotData;')()('서원A', { at: '2026-12-07T02:34:00Z', run: 11, v: { acc: 94.2, done: 49, otDone: 19, rej: 2, can: 1, slots: [{ done: 49, tg: 38 }, { done: 0, tg: 36 }, { done: 0, tg: 60 }, { done: 0, tg: 46 }] } });
  assert.deepStrictEqual(D.slots.map(s => s.p), [129, 0, 0, 0]);
  assert.strictEqual(D.tot, 68); assert.strictEqual(D.rc, 3); assert.strictEqual(D.run, 11); assert.strictEqual(D.ot, 19);
});

test('수락률 색 기준: 배민 80 · 쿠팡이츠 90 · 100 이상 금색 (2026-12-07)', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', 'donway-pages', 'index.html'), 'utf8');
  const i = src.indexOf('function _accCol('), j = src.indexOf('var _BL_BOTN=', i);
  const c = new Function(src.slice(i, j) + '\nreturn _accCol;')();
  assert.deepStrictEqual([79.9, 80, 99.9, 100].map(a => c(a, 'bm')), ['#dc2626', '#15803d', '#15803d', '#a07d22']);
  assert.deepStrictEqual([89.9, 90, 100].map(a => c(a, 'cpe')), ['#dc2626', '#15803d', '#a07d22']);
  assert.strictEqual(c(85, 'cpe', true), '#ff6b6b');
});

test('자동 수집 시간 09:00~24:00 (2026-12-07)', () => {
  const { inWindow } = require('../bm-live-fetch/parse');
  const at = (h, m) => Date.UTC(2026, 11, 7, h, m) - 9 * 3600e3; // 한국 시간 h:m
  assert.ok(!inWindow(at(8, 30)) && inWindow(at(9, 0)) && inWindow(at(23, 30)) && inWindow(at(0, 0)) && !inWindow(at(0, 30)) && !inWindow(at(5, 0)));
});

test('월 누적: 날짜마다 마지막 값을 더함, 거점 필터 (2026-12-07)', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', 'donway-pages', 'index.html'), 'utf8');
  const i = src.indexOf('function _blMonSum('), j = src.indexOf('function _blMonNow(', i);
  const sum = new Function(src.slice(i, j) + '\nreturn _blMonSum;')();
  const days = { '2026-12-01': { 서원A: [['kmg', '김민규', 30, 2, 1], ['lee', '이영희', 10, 0, 0]], 상당A: [['kmg', '김민규', 5, 1, 0]] },
    '2026-12-02': { 서원A: [['kmg', '김민규', 20, 0, 1]] } };
  const all = sum(days, '');
  assert.deepStrictEqual(all.tot, { done: 65, rej: 3, can: 2, acc: 95.6 });
  assert.strictEqual(all.nd, 2);
  // 전체 보기: 두 거점을 오간 기사는 한 사람으로 합산 (2026-12-08)
  const k = all.list.find(o => o.n === '김민규');
  assert.strictEqual(k.site, '서원A · 상당A');
  assert.deepStrictEqual([k.done, k.rej, k.can, k.days], [55, 3, 2, 2]);
  const s = sum(days, '상당A');
  assert.deepStrictEqual([s.tot.done, s.list.length, s.nd], [5, 1, 1]);
});

test('기사 응원 메시지: 수락률 상황별 (2026-12-07)', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', 'donway-pages', 'index.html'), 'utf8');
  const i = src.indexOf('function _blCheer('), j = src.indexOf('function _blMineHtml(', i);
  const cheer = new Function(src.slice(i, j) + '\nreturn _blCheer;')();
  assert.strictEqual(cheer({ done: 11, rej: 0, acc: 100, st: '운행중' }, 0).tone, 'top');
  const ok = cheer({ done: 40, rej: 2, acc: 95.2, st: '운행중' }, 0);
  assert.ok(ok.tone === 'top' && ok.text.includes('거절 8건까지'));
  assert.strictEqual(cheer({ done: 12, rej: 2, acc: 85.7, st: '운행중' }, 0).tone, 'go'); // 여유 1건
  const lo = cheer({ done: 10, rej: 5, acc: 66.7, st: '운행중' }, 0);
  assert.ok(lo.tone === 'warn' && lo.text.includes('10건만 연속'));
  assert.ok(cheer({ done: 20, rej: 0, acc: 100, st: '운행종료' }, 0).text.startsWith('오늘도 수고'));
  assert.strictEqual(cheer({ done: 0, rej: 0, st: '운행중' }, 0).tone, 'go');
});

test('기사 응원 메시지: 초과수당·이벤트 (2026-12-07)', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', 'donway-pages', 'index.html'), 'utf8');
  const i = src.indexOf('function _blKstDay('), j = src.indexOf('function _blMineHtml(', i);
  const pre = 'function _bsW(n){return Math.round(n||0).toLocaleString("ko-KR");}function _bmAddDays(ds,n){var p=String(ds).split("-");var d=new Date(Date.UTC(+p[0],+p[1]-1,+p[2]));d.setUTCDate(d.getUTCDate()+n);return d.toISOString().slice(0,10);}';
  // 2026-12-11 응원 문구는 기본 꺼짐(_DW_CHEER_OFF) → 꺼져 있으면 빈 목록, 문구 계산은 켜서 확인
  assert.deepStrictEqual(new Function(pre + src.slice(i, j) + '\nreturn _blPayCheer;')()({ week: '2026-12-02', weekEnd: '2026-12-08', latest: '2026-12-06', settle: { n: 190, acc: 0.9, accMin: 80, mode: 'over', ovMin: 200, ovAmt: 500, evItems: [] } }, { done: 5 }, '2026-12-07'), []);
  const pay = new Function(pre + src.slice(i, j) + '\n_DW_CHEER_OFF=false;return _blPayCheer;')();
  const wk = { week: '2026-12-02', weekEnd: '2026-12-08', latest: '2026-12-06' };
  // 초과 추가지급 방식: 엑셀 190 + 오늘 5 = 195 → 6건 남음
  let L = pay(JSON.stringify({ ...wk, settle: { n: 190, acc: 0.9, accMin: 80, mode: 'over', ovMin: 200, ovAmt: 500, evItems: [] } }), { done: 5 }, '2026-12-07');
  assert.ok(L[0].tone === 'go' && L[0].text.includes('6건만 더') && L[0].text.includes('201건째'));
  L = pay({ ...wk, settle: { n: 210, acc: 0.9, accMin: 80, mode: 'over', ovMin: 200, ovAmt: 500 } }, { done: 0 }, '2026-12-07');
  assert.ok(L[0].tone === 'top' && L[0].text.includes('+5,000원'));
  L = pay({ ...wk, settle: { n: 210, acc: 0.7, accMin: 80, mode: 'over', ovMin: 200, ovAmt: 500 } }, { done: 0 }, '2026-12-07');
  assert.strictEqual(L[0].tone, 'warn');
  // 구간 단가 방식 + 이벤트(건당, 출근·건수)
  const tiers = [{ min: 1, rate: 3200 }, { min: 200, rate: 4000 }, { min: 300, rate: 4500 }];
  L = pay({ ...wk, settle: { n: 180, acc: 0.95, accMin: 80, mode: 'tier', tiers, evAcc: 0, evItems: [
    { name: '초과A', type: 'per', from: 250, unit: 300 }, { name: '초과B', type: 'per', from: 300, unit: 800 },
    { name: '주5일', type: 'week', min: 200, days: 5, wd: 4, unit: 30000 }, { name: '친구', type: 'manual' }] } }, { done: 10 }, '2026-12-07');
  assert.ok(L[0].text.includes('10건만 더') && L[0].text.includes('4,000원'));
  assert.ok(L[1].text.includes("60건 더 타면 '초과A'"));
  assert.ok(L[2].text.includes("10건 더 하면 '주5일'") && !L[2].text.includes('출근'));
  assert.strictEqual(L.length, 3);
  // 둘 다 적용이면 금액 큰 쪽 하나, 지난 주 정산이면 문구 없음, 예전 형식(조건값 없음)은 엑셀 결과
  L = pay({ ...wk, settle: { n: 320, acc: 0.95, accMin: 80, mode: 'over', ovMin: 0, ovAmt: 0, evItems: [
    { name: '초과A', type: 'per', from: 250, unit: 300 }, { name: '초과B', type: 'per', from: 300, unit: 800 }] } }, { done: 0 }, '2026-12-07');
  assert.ok(L.length === 1 && L[0].text.includes("'초과A'") && L[0].text.includes('+21,300원'));
  assert.deepStrictEqual(pay({ ...wk, settle: { n: 10 } }, { done: 1 }, '2026-12-10'), []);
  L = pay({ ...wk, settle: { n: 10, evItems: [{ name: '옛', type: 'week', ok: true, amt: 1000 }] } }, null, '2026-12-07');
  assert.ok(L[0].text.includes("'옛' 달성"));
});

test('쿠팡이츠 응원: 151건째부터 추가·주 6일+200건 (2026-12-07)', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', 'donway-pages', 'index.html'), 'utf8');
  const i = src.indexOf('function _blKstDay('), j = src.indexOf('function _blMineHtml(', i);
  const pre = 'function _bsW(n){return Math.round(n||0).toLocaleString("ko-KR");}function _bmAddDays(ds,n){var p=String(ds).split("-");var d=new Date(Date.UTC(+p[0],+p[1]-1,+p[2]));d.setUTCDate(d.getUTCDate()+n);return d.toISOString().slice(0,10);}';
  const cp = new Function(pre + src.slice(i, j) + '\n_DW_CHEER_OFF=false;return _cpPayCheer;')(); // 응원 문구 켠 상태로 계산 확인 (2026-12-11부터 기본 꺼짐)
  const pay = { overMin: 150, overAmt: 1700, evAcc: 0, events: [{ name: '주 6일 + 200건 달성', type: 'week', days: 6, min: 200, amt: 100000 }] };
  const days = [30, 30, 30, 30, 20].map((d, k) => ({ date: '2026-12-0' + (2 + k), done: d, rej: 0 }));
  let L = cp({ week: '2026-12-02', weekEnd: '2026-12-08', days, total: { done: 140, rej: 2 }, pay }, '2026-12-07');
  assert.ok(L[0].text.includes('11건만 더') && L[0].text.includes('151건째') && L[0].text.includes('1,700원'));
  assert.ok(L[1].text.includes('출근 1일 · 60건') && L[1].text.includes('+100,000원'));
  L = cp({ week: '2026-12-02', weekEnd: '2026-12-08', days: days.concat([{ date: '2026-12-07', done: 70 }]), total: { done: 210, rej: 2 }, pay }, '2026-12-08');
  assert.ok(L[0].tone === 'top' && L[0].text.includes('+102,000원'));
  assert.ok(L[1].tone === 'top' && L[1].text.includes('달성'));
  assert.deepStrictEqual(cp({ week: '2026-12-02', total: { done: 10 }, days: [], pay }, '2026-12-12'), []);
  assert.deepStrictEqual(cp({ week: '2026-12-02', total: { done: 10 }, days: [] }, '2026-12-07'), []); // 예전 반영분(설정 없음)
});

test('쿠팡이츠 월 누적: 1일~말일 완료·거절·취소 (2026-12-07)', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', 'donway-pages', 'index.html'), 'utf8');
  const i = src.indexOf('function _daCpMonSum('), j = src.indexOf('window._daCpMonGo', i);
  const k = src.indexOf('function _cpAccT('), sum = new Function(src.slice(k, src.indexOf('\n', k)) + '\n' + src.slice(i, j) + '\nreturn _daCpMonSum;')(); // 수락률 = 실적(pd) 기준 (2026-12-17)
  const by = { 김: { days: { '2026-11-30': { done: 9, rej: 9, can: 9 }, '2026-12-01': { done: 30, rej: 2, can: 1 }, '2026-12-02': { done: 20, rej: 0, can: 0 } } },
    이: { days: { '2026-12-01': { done: 10, rej: 0, can: 0 } } }, 박: { days: { '2026-11-29': { done: 5, rej: 0, can: 0 } } } };
  const S = sum(by, '2026-12');
  assert.deepStrictEqual(S.tot, { done: 60, rej: 2, can: 1, pd: 60, acc: 96.8 }); // 실적(pd) 없으면 완료로 대신
  assert.deepStrictEqual(S.list.map(o => [o.n, o.done, o.rej, o.can, o.days]), [['김', 50, 2, 1, 2], ['이', 10, 0, 0, 1]]);
  assert.strictEqual(S.nd, 2);
});

// 한국 프록시 입력 형식 (2026-12-07)
test('parseProxy: 주소:포트:아이디:비밀번호 / URL / 빈칸', () => {
  const { parseProxy } = require('../bm-live-fetch/login.js');
  assert.deepStrictEqual(parseProxy('1.2.3.4:8080:user1:pa:ss'), { server: 'http://1.2.3.4:8080', username: 'user1', password: 'pa:ss' });
  assert.deepStrictEqual(parseProxy('http://u:p%40x@kr.example.com:3128'), { server: 'http://kr.example.com:3128', username: 'u', password: 'p@x' });
  assert.strictEqual(parseProxy(''), null);
  assert.strictEqual(parseProxy('엉뚱한 값'), null);
});

// 본사 기기 통로(Tailscale socks5)·AWS 비밀번호 바꾸기 (2026-12-08)
test('통로: socks5 입력, AWS 값 교체, 본사 통로 전환', () => {
  const { parseProxy } = require('../bm-live-fetch/login.js');
  const { applyAws, applyHq } = require('../bm-live-fetch/tunnel.js');
  assert.deepStrictEqual(parseProxy('socks5://127.0.0.1:1055'), { server: 'socks5://127.0.0.1:1055' });
  const old = { server: 'http://3.3.3.3:8899', username: 'donway', password: 'a' };
  const np = parseProxy('3.3.3.3:8899:donway:b');
  assert.deepStrictEqual(applyAws({ proxy: old }, np).proxy.password, 'b');
  const c = applyAws({ proxy: { server: 'http://9.9.9.9:1' } }, np);
  assert.strictEqual(c.proxy.server, 'http://9.9.9.9:1');
  assert.strictEqual(c.cpProxy.password, 'b');
  const h = applyHq({ proxy: old, cpProxy: old, key: 'k' });
  assert.deepStrictEqual(h, { proxy: { server: 'socks5://127.0.0.1:1055' }, key: 'k' });
});

test('지난 날짜 채우기: 라이더별 배달내역 응답 → 줄, 날짜 목록, 채울 일수', () => {
  const { histRows, histDates, histDays } = require('../bm-live-fetch/parse');
  const rows = histRows({ totalPage: 1, data: [
    { phoneNumber: '010-0000-0000', userId: 'rider01', name: '홍길동', deliveryAcceptanceCount: { foodComplete: 23, totalComplete: 27, allDayComplete: 28, totalReject: 7, totalCancel: 2 } },
    { userId: '', name: '김철수', deliveryAcceptanceCount: { totalComplete: 5, totalReject: 0 } },
    { userId: 'x', name: '' },
  ] });
  assert.deepStrictEqual(rows, [['rider01', '홍길동', 27, 7, 2, [23, 0, 0, 0, 0, 0, 0, 0, 0]], ['김철수', '김철수', 5, 0, 0]]);
  // 종류별·시간대별 상세 (2026-12-17 기사 앱 메인·배달정보): 시간대 칸 이름이 달라도 morning/lunch/dinner/night 로 찾고, 없으면 시간별 배열로 묶음
  const { histDet } = require('../bm-live-fetch/parse');
  const C = { foodComplete: 20, bmartComplete: 4, storeComplete: 1, totalComplete: 25, allDayComplete: 27, slaOutComplete: 2, foodReject: 3, bmartReject: 1, storeReject: 0, totalReject: 4, foodCancel: 1, bmartCancel: 0, storeCancel: 0, totalCancel: 1, morningReject: 9 };
  assert.deepStrictEqual(histDet(Object.assign({ morningComplete: 5, lunchComplete: 6, dinnerComplete: 7, nightComplete: 7 }, C)), [20, 4, 1, 3, 1, 0, 1, 0, 0, 5, 6, 7, 7, 2]);
  assert.deepStrictEqual(histDet(C, { hourlyCompleted: [{ hour: 8, count: 2 }, { hour: 9, count: 5 }, { hour: 13, count: 6 }, { hour: 19, count: 7 }, { hour: 23, count: 7 }, { hour: 0, count: 1 }] }), [20, 4, 1, 3, 1, 0, 1, 0, 0, 5, 6, 7, 7, 2]);
  assert.deepStrictEqual(histDet(C), [20, 4, 1, 3, 1, 0, 1, 0, 0]);
  assert.strictEqual(histDet({ totalComplete: 5 }), null);
  assert.ok(!JSON.stringify(rows).includes('010'));
  assert.deepStrictEqual(histRows(null), []);
  const at = (d, h) => Date.UTC(2026, 11, d, h - 9, 0);
  assert.deepStrictEqual(histDates(3, at(17, 16)), ['2026-12-16', '2026-12-15', '2026-12-14']);
  assert.deepStrictEqual(histDates(2, at(17, 3)), ['2026-12-15', '2026-12-14']); // 06시 전은 전날이 '오늘'
  assert.strictEqual(histDays(0, at(17, 16)), 7);
  assert.strictEqual(histDays(at(17, 15), at(17, 16)), 3);
  assert.strictEqual(histDays(at(14, 2), at(17, 16)), 6);
  assert.strictEqual(histDays(at(1, 0) - 60 * 864e5, at(17, 16)), 35);
});
