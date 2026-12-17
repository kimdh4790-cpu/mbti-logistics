// 배민커넥트비즈 '실시간 운영 현황' 화면 글자(innerText) → DONWAY 운영현황 값(_blEmpty 와 같은 모양)
// 브라우저 화면 글자를 그대로 읽으므로 캡처 글자 인식(Tesseract)보다 정확함
'use strict';
const SLOTS = [
  { n: '아침점심피크', h: '9-13시' },
  { n: '오후논피크', h: '13-17시' },
  { n: '저녁피크', h: '17-20시' },
  { n: '심야논피크', h: '20-24시' },
];
const ST = ['진행중', '예정', '달성', '미달', '종료', '완료'];

function num(s) {
  if (s == null) return null;
  const n = parseFloat(String(s).replace(/,/g, ''));
  return isNaN(n) ? null : n;
}
function grab(txt, re) { const m = txt.match(re); return m ? num(m[1]) : null; }
function idx(lines, test, from) {
  for (let i = from || 0; i < lines.length; i++) if (test(lines[i])) return i;
  return -1;
}

function parse(text) {
  const lines = String(text || '').split(/\r?\n/).map(s => s.replace(/\s+/g, ' ').trim()).filter(Boolean);
  const all = lines.join(' ');
  const v = { at: '', acc: null, accTag: '', done: null, prog: null, can: null, rej: null, otDone: null, otRiders: null,
    slots: SLOTS.map(() => ({ pct: null, done: null, tg: null, st: '' })) };

  const at = all.match(/(\d{1,2}\.\d{1,2}\s*\d{1,2}시\s*\d{1,2}분)\s*기준/);
  if (at) v.at = at[1].replace(/\s+/g, ' ');

  const iDay = idx(lines, l => /^일일 현황/.test(l));
  const iOt = idx(lines, l => /^시간 외 배달현황/.test(l));
  const iSlot = idx(lines, l => /^슬롯별 달성률/.test(l));
  const iRider = idx(lines, l => /^라이더 운행 현황/.test(l));
  const sec = (a, b) => (a < 0 ? '' : lines.slice(a, b > a ? b : undefined).join(' '));

  // 일일 현황 (시간 외 칸이 앞에 오든 뒤에 오든 다음 제목까지만)
  const dayEnd = [iOt, iSlot, iRider].filter(x => x > iDay).sort((a, b) => a - b)[0];
  const day = sec(iDay, dayEnd);
  const am = day.match(/수락률\s*(?:([가-힣]{1,6})\s*)?([\d.,]+)\s*%/);
  if (am) { v.accTag = am[1] || ''; v.acc = num(am[2]); }
  v.done = grab(day, /완료\s*([\d,]+)\s*건/);
  v.prog = grab(day, /진행중\s*([\d,]+)\s*건/);
  v.can = grab(day, /취소\s*([\d,]+)\s*건/);
  v.rej = grab(day, /거절\s*([\d,]+)\s*건/);

  const otEnd = [iDay, iSlot, iRider].filter(x => x > iOt).sort((a, b) => a - b)[0];
  const ot = sec(iOt, otEnd);
  v.otDone = grab(ot, /완료\s*([\d,]+)\s*건/);
  v.otRiders = grab(ot, /운행\s*라이더\s*([\d,]+)\s*명/);

  // 슬롯: 이름(또는 시간대) 줄 위치로 칸을 나눔, 상태 배지는 이름 바로 앞 줄
  if (iSlot >= 0) {
    const end = iRider > iSlot ? iRider : lines.length;
    const pos = SLOTS.map(s => idx(lines, l => l.indexOf(s.n) >= 0 || l.indexOf(s.h) >= 0 && l.length < 30, iSlot));
    SLOTS.forEach((s, k) => {
      let a = pos[k]; if (a < 0 || a >= end) return;
      const next = pos.filter(p => p > a && p < end).sort((x, y) => x - y)[0];
      let b = next != null ? next : end;
      if (next != null && ST.indexOf(lines[next - 1]) >= 0) b = next - 1;
      const stLine = ST.find(t => lines[a - 1] === t || lines[a].indexOf(t) === 0);
      const blk = lines.slice(a, b).join(' ');
      const o = v.slots[k];
      o.pct = grab(blk, /([\d.,]+)\s*%/);
      o.done = grab(blk, /완료\s*([\d,]+)\s*건/);
      o.tg = grab(blk, /목표\s*([\d,]+)\s*건/);
      let st = stLine || '';
      if (st === '종료' || st === '완료') st = (o.pct || 0) >= 100 ? '달성' : '미달';
      o.st = st;
    });
  }
  return v;
}

// 숫자가 하나도 안 읽혔으면 화면 구조가 바뀐 것
function looksValid(v) { return v && v.acc != null && v.done != null; }

// ── 기사별 '라이더 운행 현황' 표 (2026-12-07) ──
// tbl = { cols: ['이름','운행상태','SLA 배달완료 푸드',...,'SLA 배달완료 합계','SLA 거절 합계',...], rows: [[셀 글자...]] } (fetch.js 가 화면 표에서 읽음)
const rnum = x => { const m = String(x == null ? '' : x).replace(/,/g, '').match(/-?\d+(?:\.\d+)?/); return m ? +m[0] : null; };
function colIdx(cols, re) { for (let i = 0; i < cols.length; i++) if (re.test(cols[i])) return i; return -1; }
function parseRiderTable(tbl) {
  if (!tbl || !Array.isArray(tbl.cols) || !Array.isArray(tbl.rows)) return [];
  const c = tbl.cols.map(x => String(x || '').replace(/\s+/g, ' ').trim());
  const iN = colIdx(c, /이름/), iS = colIdx(c, /운행\s*상태/);
  const sum = re => { const i = colIdx(c, new RegExp(re.source + '.*합계')); return i >= 0 ? i : colIdx(c, re); };
  const iD = sum(/배달\s*완료/), iR = sum(/거절/), iC = sum(/취소/);
  const part = (grp, kind) => colIdx(c, new RegExp(grp.source + '.*' + kind));
  const iDf = part(/배달\s*완료/, '푸드'), iDb = part(/배달\s*완료/, '비마트'), iDs = part(/배달\s*완료/, '스토어');
  if (iN < 0) return [];
  const out = [];
  for (const r of tbl.rows) {
    const n = String(r[iN] || '').replace(/\s+/g, ' ').trim();
    if (!n || n.length > 30) continue;
    const o = { n, st: iS >= 0 ? String(r[iS] || '').trim().slice(0, 10) : '', done: iD >= 0 ? rnum(r[iD]) : null, rej: iR >= 0 ? rnum(r[iR]) : null, can: iC >= 0 ? rnum(r[iC]) : null };
    if (iDf >= 0) o.food = rnum(r[iDf]);
    if (iDb >= 0) o.bmart = rnum(r[iDb]);
    if (iDs >= 0) o.store = rnum(r[iDs]);
    // 수락률 = 완료 ÷ (완료 + 거절) — 정산 화면과 같은 식
    o.acc = (o.done != null && o.rej != null && o.done + o.rej > 0) ? Math.round(o.done / (o.done + o.rej) * 1000) / 10 : null;
    out.push(o);
  }
  return out.slice(0, 300);
}

// 배민 API 응답(JSON)에서 이름이 같은 항목을 찾아 라이더 ID·휴대폰번호를 붙임 (DONWAY 가입 기사와 연결용).
// 항목 이름을 정확히 모르므로 키 이름으로 찾음: id/login/user 가 들어간 글자 값, phone/mobile/tel 이 들어간 값
function flat(o, pre, out, d) {
  if (!o || typeof o !== 'object' || d > 3) return out;
  for (const k of Object.keys(o)) {
    const v = o[k];
    if (v && typeof v === 'object' && !Array.isArray(v)) flat(v, pre + k + '.', out, d + 1);
    else if (typeof v === 'string' || typeof v === 'number') out[pre + k] = v;
  }
  return out;
}
function findRows(body, d) {
  if (!body || d > 4) return [];
  if (Array.isArray(body)) return body.filter(x => x && typeof x === 'object');
  if (typeof body === 'object') { for (const k of Object.keys(body)) { const r = findRows(body[k], d + 1); if (r.length) return r; } }
  return [];
}
function enrichRiders(riders, body) {
  const rows = findRows(body, 0).map(r => flat(r, '', {}, 0));
  for (const o of riders) {
    const f = rows.find(r => Object.keys(r).some(k => /name/i.test(k) && String(r[k]).trim() === o.n));
    if (!f) continue;
    // 응답 구조(2026-12-07 확인): completed/rejected/canceled 각각 {food,bmart,store,total} → 표보다 정확하면 덮어씀
    const g = k => (typeof f[k] === 'number' ? f[k] : null);
    if (g('completed.total') != null) o.done = g('completed.total');
    if (g('rejected.total') != null) o.rej = g('rejected.total');
    if (g('canceled.total') != null) o.can = g('canceled.total');
    if (g('completed.food') != null) { o.food = g('completed.food'); o.bmart = g('completed.bmart'); o.store = g('completed.store'); }
    // 종류별 거절·취소도 같이 (2026-12-17 기사 앱 배달정보): det = [완료 푸드,비마트,스토어, 거절 푸드,비마트,스토어, 취소 푸드,비마트,스토어]
    if (g('completed.food') != null && g('rejected.food') != null) {
      const z = k => Math.max(0, Math.round(g(k) || 0));
      o.det = [z('completed.food'), z('completed.bmart'), z('completed.store'), z('rejected.food'), z('rejected.bmart'), z('rejected.store'), z('canceled.food'), z('canceled.bmart'), z('canceled.store')];
    }
    if (o.done != null && o.rej != null) o.acc = o.done + o.rej > 0 ? Math.round(o.done / (o.done + o.rej) * 1000) / 10 : null;
    for (const k of Object.keys(f)) {
      const v = String(f[k]).trim();
      if (!o.ph && /phone|mobile|tel/i.test(k) && /^0\d{8,10}$/.test(v.replace(/\D/g, ''))) o.ph = v.replace(/\D/g, '');
      if (!o.id && /(login|user|rider).*id$|^id$|loginid|account/i.test(k.split('.').pop()) && /^[A-Za-z][\w.-]{2,40}$/.test(v)) o.id = v;
    }
  }
  return riders;
}

// '라이더 상세' 창 글자 → 라이더 ID·휴대폰번호 (2026-12-07 캡처: 기본정보 이름/운행상태/라이더 ID/휴대폰번호)
function parseRiderDetail(text) {
  const t = String(text || '').replace(/\r/g, '');
  const id = (t.match(/라이더\s*ID\s*[:\n\t ]\s*([A-Za-z][\w.-]{2,40})/) || [])[1] || '';
  const ph = ((t.match(/휴대폰\s*번호\s*[:\n\t ]\s*(0[\d -]{8,13}\d)/) || [])[1] || '').replace(/\D/g, '');
  const n = ((t.match(/기본\s*정보[\s\S]{0,20}?이름\s*[:\n\t ]\s*([^\n\t]{1,30})/) || [])[1] || '').trim();
  return { n, id, ph: /^0\d{9,10}$/.test(ph) ? ph : '' };
}

// 기사 알림 시간 (사용자 2026-12-07 '09시부터 24시까지', 2026-12-10부터 수집은 24시간): 한국 시간 09:00~23:59 + 24:00(=00:00 정각 회차, 0~14분)
function inWindow(ms) {
  const k = new Date((ms == null ? Date.now() : ms) + 9 * 3600e3);
  const h = k.getUTCHours(), m = k.getUTCMinutes();
  return h >= 9 || (h === 0 && m < 15);
}

// 지난 날짜 채우기 (2026-12-17 '끊긴 시점에서 다시 데이터 불러올 수 있게'): 배민 '라이더별 배달내역' 응답 → [[아이디, 이름, 완료, 거절, 취소]]
// 완료·거절은 SLA 합계(수락률 계산과 같은 기준). 휴대폰번호는 읽지 않음
// 6번째 칸(2026-12-17 기사 앱 메인·배달정보): 종류별·시간대별 상세 histDet
function histRows(body) {
  const num = (c, ks) => { for (const k of ks) if (c && c[k] != null && !isNaN(+c[k])) return Math.max(0, Math.round(+c[k])); return 0; };
  return ((body && Array.isArray(body.data)) ? body.data : []).map(x => {
    const c = (x && x.deliveryAcceptanceCount) || {};
    const n = String((x && x.name) || '').trim(), id = String((x && x.userId) || '').trim();
    const row = [id || n, n, num(c, ['totalComplete', 'totalCompleted']), num(c, ['totalReject', 'totalRejected']), num(c, ['totalCancel', 'totalCanceled'])];
    const det = histDet(c, x);
    if (det) row.push(det);
    return row;
  }).filter(r => r[1]);
}
// 상세 = [완료 푸드,비마트,스토어, 거절 푸드,비마트,스토어, 배차취소 푸드,비마트,스토어, 아침점심피크,오후논피크,저녁피크,심야논피크, 시간외]
// 종류별 칸 이름은 2026-12-17 확인(foodComplete·bmartReject…). 시간대 칸 이름은 응답이 잘려 못 봤으므로 이름에 morning/lunch/dinner/night 가 든 숫자 칸을 찾고,
// 없으면 시간별 배열([{hour,count}])을 9-13·13-17·17-20·20-24시로 묶음. 그것도 없으면 종류별 9칸만
function histDet(c, row) {
  if (!c || typeof c !== 'object' || c.foodComplete == null) return null;
  const v = k => (c[k] != null && !isNaN(+c[k])) ? Math.max(0, Math.round(+c[k])) : 0;
  const det = ['foodComplete', 'bmartComplete', 'storeComplete', 'foodReject', 'bmartReject', 'storeReject', 'foodCancel', 'bmartCancel', 'storeCancel'].map(v);
  const srcs = [c, row || {}];
  const find = re => { for (const o of srcs) for (const k of Object.keys(o)) if (re.test(k) && !/reject|cancel|fault/i.test(k) && typeof o[k] === 'number') return Math.max(0, Math.round(o[k])); return null; };
  let sl = [find(/morning/i), find(/lunch/i), find(/dinner/i), find(/night/i)];
  if (sl.some(x => x == null)) {
    sl = null;
    for (const o of srcs) for (const k of Object.keys(o)) {
      const a = o[k];
      if (sl || !Array.isArray(a) || !a.length || !a.every(h => h && typeof h.hour === 'number' && typeof h.count === 'number')) continue;
      sl = [0, 0, 0, 0];
      a.forEach(h => { const i = h.hour >= 9 && h.hour < 13 ? 0 : h.hour >= 13 && h.hour < 17 ? 1 : h.hour >= 17 && h.hour < 20 ? 2 : h.hour >= 20 && h.hour < 24 ? 3 : -1; if (i >= 0) sl[i] += Math.max(0, Math.round(h.count)); });
    }
  }
  return sl ? det.concat(sl, [v('slaOutComplete')]) : det;
}
// 오늘(한국 시간, 06시 전은 전날로 셈) 앞의 n일 날짜 목록 — 오늘은 실시간 수집 몫이라 뺌
function histDates(n, ms) {
  const k = new Date((ms == null ? Date.now() : ms) + 9 * 3600e3);
  const t0 = Date.UTC(k.getUTCFullYear(), k.getUTCMonth(), k.getUTCDate()) - (k.getUTCHours() < 6 ? 864e5 : 0);
  const out = [];
  for (let i = 1; i <= Math.max(0, Math.min(35, n | 0)); i++) out.push(new Date(t0 - i * 864e5).toISOString().slice(0, 10));
  return out;
}
// 며칠 치를 채울지: 평소엔 하루 한 번 최근 3일, 수집이 끊겼다 이어지면 끊긴 기간 + 2일(최대 35일)
function histDays(lastOkMs, ms) {
  const now = ms == null ? Date.now() : ms;
  if (!lastOkMs) return 7;
  return Math.max(3, Math.min(35, Math.ceil((now - lastOkMs) / 864e5) + 2));
}

module.exports = { histDet, histRows, histDates, histDays, parse, looksValid, SLOTS, parseRiderTable, enrichRiders, parseRiderDetail, inWindow };
