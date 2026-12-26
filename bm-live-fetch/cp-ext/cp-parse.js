// 쿠팡이츠 파트너(partner.coupangeats.com) '실시간 현황'(peak-dashboard)·'라이더 현황' 화면 → DONWAY 이츠 실시간 값
// 2026-12-08 사용자 캡처 6장 기준으로 만든 파서. 2026-12-15 폰 화면: '배정 물량 110'(건 없음)·'총 거절 3.6'(수 없음). 이 파일은 cp-ext/cp-parse.js 로 그대로 복사해 씀(make-cp-ext.js). 실제 화면 글자 구조는 첫 수집(last-cp-*.txt)으로 다시 확인할 것
'use strict';

// 피크타임 5칸 (쿠팡이츠 화면 이름 그대로). 요일별 표에서는 모닝/런치/포스트런치/디너/포스트디너로 부름
const PEAKS = ['아침', '점심 피크', '점심 논피크', '저녁 피크', '저녁 논피크'];
const PEAK_ST = ['진행중', '예정', '종료', '달성', '미달', '완료', '소진 중', '소진중'];

// 폭 없는 공백(쿠팡 화면에 섞일 수 있음)은 지우고, 특수 공백은 보통 빈칸으로
const sp = s => String(s == null ? '' : s).replace(/[\u200b-\u200d\u2060\ufeff\u00ad]/g, '').replace(/\s+/g, ' ').trim();
function num(s) {
  if (s == null) return null;
  const m = String(s).replace(/,/g, '').match(/-?\d+(?:\.\d+)?/);
  return m ? +m[0] : null;
}
function grab(txt, re) { const m = txt.match(re); return m ? num(m[1]) : null; }
const lineIdx = (lines, test, from) => { for (let i = from || 0; i < lines.length; i++) if (test(lines[i])) return i; return -1; };

// '실시간 현황' 화면 글자(innerText) → 오늘 실적·피크타임별·주간 실적
function parseDash(text) {
  const lines = String(text || '').split(/\r?\n/).map(sp).filter(Boolean);
  const all = lines.join(' ');
  const v = {
    range: '',
    today: { pct: null, st: '', asg: null, proc: null, left: null, rejN: null, rejP: null, canB: null, canA: null },
    peaks: PEAKS.map(n => ({ n, pct: null, left: null, tg: null, done: null, st: '' })),
    week: { range: '', pct: null, pkA: null, pkT: null, npA: null, npT: null, allA: null, allT: null, rejP: null },
  };
  const rg = all.match(/(\d{1,2}\.\d{1,2}\s*\d{1,2}:\d{2}\s*~\s*\d{1,2}\.\d{1,2}\s*\d{1,2}:\d{2})/);
  if (rg) v.range = rg[1].replace(/\s*~\s*/, ' ~ ');

  // 오늘의 실적: 제목 다음 첫 'n%' 가 하루 달성률
  const iT = lineIdx(lines, l => /실시간 오늘의 실적/.test(l));
  const iP = lineIdx(lines, l => /^피크타임별 현황/.test(l));
  const iH = lineIdx(lines, l => /^시간대별 기록/.test(l));
  const iW = lineIdx(lines, l => /^주간 실적/.test(l));
  const today = iT >= 0 ? lines.slice(iT, iP > iT ? iP : iT + 30).join(' ') : all;
  const T = v.today;
  T.pct = grab(today, /실적\s*([\d.,]+)\s*%/);
  const st = today.match(/(하루 목표\s*[가-힣]+|목표\s*달성)/); if (st) T.st = st[1].slice(0, 20);
  T.asg = grab(today, /배정\s*물량\s*([\d.,]+)/);
  T.proc = grab(today, /처리\s*물량\s*([\d.,]+)/);
  T.left = grab(today, /잔여\s*물량\s*([\d.,]+)/);
  T.rejN = grab(today, /총\s*거절(?:\s*수)?\s*([\d.,]+)/);
  T.rejP = grab(today, /거절률\s*([\d.,]+)\s*%/);
  T.canB = grab(today, /수락\s*전\s*취소\s*([\d.,]+)/);
  T.canA = grab(today, /수락\s*후\s*취소\s*([\d.,]+)/);
  // 라벨 줄이 먼저 다 나오고 숫자 줄이 뒤에 모여 나오는 화면(표 모양)도 읽음: '배정 물량 처리 물량 잔여 물량 110 34.4 75.6'
  const seq = (labels, keys) => {
    const re = new RegExp(labels.map(l => l.replace(/ /g, '\\s*')).join('\\s*') + '\\s*' + labels.map(() => '(-|[\\d.,]+)\\s*%?\\s*(?:건)?').join('\\s*'));
    const m = today.match(re);
    if (m) keys.forEach((k, i) => { T[k] = num(m[i + 1]); });
  };
  seq(['배정 물량', '처리 물량', '잔여 물량'], ['asg', 'proc', 'left']);
  seq(['총 거절', '거절률', '수락전 취소', '수락후 취소'], ['rejN', 'rejP', 'canB', 'canA']);

  // 피크타임별: 이름 줄(정확히 같은 줄)로 칸을 나눔
  if (iP >= 0) {
    const ends = [iH, iW, lineIdx(lines, l => /오늘 누적 현황/.test(l), iP)].filter(x => x > iP);
    const end = ends.length ? Math.min(...ends) : Math.min(lines.length, iP + 80);
    // 시간대 이름은 고정하지 않음(사용자 2026-12-15 "5개 시간대", 화면에 '밤논피크' 등도 있음): 다음 줄이 'n%' 인 짧은 한글 줄 = 시간대 이름
    const found = [];
    for (let i = iP + 1; i < end - 1; i++) {
      const l = lines[i];
      if (/^[가-힣]{1,6}(\s?[가-힣]{1,4})?$/.test(l) && !/^(잔여|목표|완료|진행중|예정|종료|달성|미달|정산서 받기)/.test(l) && /^[\d.,]+\s*%/.test(lines[i + 1] || '')) found.push(l);
    }
    // 기본 5칸 순서는 그대로 두고, 화면에만 있는 시간대(예: 밤 논피크)는 뒤에 붙임
    const extra = [...new Set(found)].filter(n => PEAKS.indexOf(n) < 0).slice(0, 4);
    const names = PEAKS.concat(extra);
    extra.forEach(n => v.peaks.push({ n, pct: null, left: null, tg: null, done: null, st: '' }));
    const pos = names.map(n => lineIdx(lines, l => l === n || l.indexOf(n + ' ') === 0 && !/논피크/.test(l.slice(n.length)), iP));
    names.forEach((n, k) => {
      const a = pos[k]; if (a < 0 || a >= end) return;
      const nx = pos.filter(p => p > a && p < end).sort((x, y) => x - y)[0];
      const blk = lines.slice(a, nx != null ? nx : end).join(' ').slice(n.length);
      const o = v.peaks[k];
      o.pct = grab(blk, /([\d.,]+)\s*%/);
      // 시간대 시간(화면에 '11:00 ~ 13:30' 처럼 있으면) — 사용자 2026-12-16 "몇 시부터 몇 시까지인지도"
      const tm = blk.match(/(\d{1,2}:\d{2})\s*[~\-–]\s*(\d{1,2}:\d{2})/); if (tm) o.tm = tm[1] + '~' + tm[2];
      o.left = grab(blk, /잔여\s*([\d.,]+)/);
      const tc = blk.match(/목표\s*\/\s*완료\s*([\d.,-]+)\s*\/\s*([\d.,-]+)/);
      if (tc) { o.tg = num(tc[1]); o.done = num(tc[2]); }
      // 라벨 둘이 먼저, 숫자 둘이 뒤에: '잔여 목표/완료 14.4 17/2.6'
      const t2 = blk.match(/잔여\s*목표\s*\/\s*완료\s*([\d.,-]+)\s*([\d.,-]+)\s*\/\s*([\d.,-]+)/);
      if (t2) { o.left = num(t2[1]); o.tg = num(t2[2]); o.done = num(t2[3]); }
      const sb = blk.replace(/목표\s*\/\s*완료/g, '');
      o.st = PEAK_ST.find(t => sb.indexOf(t) >= 0) || '';
    });
  }

  // 주간 실적
  const week = iW >= 0 ? lines.slice(iW, iW + 40).join(' ') : '';
  if (week) {
    const W = v.week;
    const r = week.match(/주간 실적\s*\|?\s*(\d{1,2}\.\d{1,2}\s*~\s*\d{1,2}\.\d{1,2})/); if (r) W.range = r[1].replace(/\s*~\s*/, ' ~ ');
    W.pct = grab(week, /주간\s*달성률\s*([\d.,]+)\s*%/);
    const ab = re => { const m = week.match(re); return m ? [num(m[2]), num(m[1])] : [null, null]; };
    [W.pkA, W.pkT] = ab(/피크존\s*달성\s*([\d,]+)\s*개\s*중\s*([\d,]+)\s*개/);
    [W.npA, W.npT] = ab(/논피크존\s*달성\s*([\d,]+)\s*개\s*중\s*([\d,]+)\s*개/);
    [W.allA, W.allT] = ab(/전체\s*타임존\s*달성\s*([\d,]+)\s*개\s*중\s*([\d,]+)\s*개/);
    W.rejP = grab(week, /주간\s*거절률\s*([\d.,]+)\s*%/);
  }
  return v;
}

function looksValid(v) { return !!(v && v.today && (v.today.asg != null || v.today.pct != null || v.peaks.some(p => p.tg != null))); }

// ── 화면 표 → {cols:[묶음 머리글 포함 글자], rows:[[셀]]} 를 받아 해석 ──
const colIdx = (cols, re) => { for (let i = 0; i < cols.length; i++) if (re.test(cols[i])) return i; return -1; };
// 머리글은 줄바꿈으로 '온 라 인' 처럼 쪼개질 수 있어 빈칸을 모두 빼고 비교
const cleanCols = cols => cols.map(x => sp(x).replace(/\s+/g, ''));

// 협력사별 표 (실시간 현황 아래: 오늘 누적 현황 / 현재 시간대 현황 / 현재 라이더 현황)
function parseHubTable(tbl) {
  if (!tbl || !Array.isArray(tbl.cols) || !Array.isArray(tbl.rows)) return [];
  const c = cleanCols(tbl.cols);
  const iN = colIdx(c, /협력사/);
  if (iN < 0) return [];
  const g = re => colIdx(c, re);
  const iRej = g(/거절\s*율|거절률/), iOrd = g(/순서\s*미준수/), iSlot = g(/할당\s*현황/), iTg = g(/목표/), iAsg = g(/배정/), iDone = g(/완료/),
    iTot = g(/라이더.*전체|^전체/), iOn = g(/온라인/), iType = g(/배달\s*유형/);
  const out = [];
  for (const r of tbl.rows) {
    const n = sp(r[iN]);
    if (!n || n.length > 30 || /협력사/.test(n)) continue;
    const o = { n, rejP: iRej >= 0 ? num(r[iRej]) : null, order: iOrd >= 0 ? num(r[iOrd]) : null, tg: iTg >= 0 ? num(r[iTg]) : null,
      asg: iAsg >= 0 ? num(r[iAsg]) : null, done: iDone >= 0 ? num(r[iDone]) : null, tot: iTot >= 0 ? num(r[iTot]) : null, online: iOn >= 0 ? num(r[iOn]) : null,
      slot: '', slotSt: '', plus: null, normal: null };
    if (iSlot >= 0) { const s = sp(r[iSlot]).split(/\s*\|\s*/); o.slot = (s[0] || '').slice(0, 12); o.slotSt = (s[1] || '').slice(0, 12); }
    if (iType >= 0) { const t = sp(r[iType]); o.plus = grab(t, /플러스\s*([\d,]+)/); o.normal = grab(t, /일반\s*([\d,]+)/); }
    out.push(o);
  }
  return out.slice(0, 10);
}

// '라이더 현황' 표 (협력사 · 이름/연락처 · 거절/무시 · 취소 · 완료 · 순서 미준수 · 점심피크 · 저녁피크 · 논피크)
// 연락처는 DONWAY 기사 연결에만 쓰고 서버가 저장하지 않음
function parseRiderTable(tbl) {
  if (!tbl || !Array.isArray(tbl.cols) || !Array.isArray(tbl.rows)) return [];
  const c = cleanCols(tbl.cols);
  const iN = colIdx(c, /이름/);
  if (iN < 0) return [];
  const g = re => colIdx(c, re);
  const iH = g(/협력사/), iRej = g(/거절|무시/), iCan = g(/취소/), iDone = g(/완료(?!.*건수)|종합.*완료/), iOrd = g(/순서\s*미준수/),
    iL = g(/점심\s*피크/), iD = g(/저녁\s*피크/), iNp = g(/논피크/);
  // 1.1.35 '상태' 칸 (사용자 2026-12-26 "누가 배달중인지 오프인지"): 글자 그대로 보냄(뜻 풀이는 DONWAY 화면에서). 글자가 없으면 설명 글자·색 점
  const iSt = g(/상태/);
  const out = [];
  for (let ri = 0; ri < tbl.rows.length; ri++) {
    const r = tbl.rows[ri];
    const cell = sp(r[iN]).replace(/[>›]\s*$/, '').trim();
    const ph = (cell.match(/0\d{1,2}[-\s]?\d{3,4}[-\s]?\d{4}/) || [''])[0];
    const n = sp(ph ? cell.replace(ph, '') : cell).replace(/[>›]/g, '').trim();
    // 거점 화면의 '우선순위 n · 비어있음' 칸은 라이더가 아님 (2026-12-15 폰 화면)
    if (!n || n.length > 30 || /이름/.test(n) || /^(비어\s*있음|-)$/.test(n)) continue;
    const o = { h: iH >= 0 ? sp(r[iH]).slice(0, 30) : '', n, rej: iRej >= 0 ? num(r[iRej]) : null, can: iCan >= 0 ? num(r[iCan]) : null,
      done: iDone >= 0 ? num(r[iDone]) : null, order: iOrd >= 0 ? num(r[iOrd]) : null,
      lp: iL >= 0 ? num(r[iL]) : null, dp: iD >= 0 ? num(r[iD]) : null, np: iNp >= 0 ? num(r[iNp]) : null };
    const p = ph.replace(/\D/g, '');
    if (/^0\d{9,10}$/.test(p)) o.ph = p;
    if (iSt >= 0 && iSt !== iN) {
      const st = (sp(r[iSt]) || sp(tbl.alts && tbl.alts[ri] && tbl.alts[ri][iSt])).replace(/0\d{1,2}[-\s]?\d{3,4}[-\s]?\d{4}/g, '').slice(0, 16);
      if (st) o.st = st;
    }
    out.push(o);
  }
  return out.slice(0, 300);
}

// '피크별 상세 완료 건수' 탭 표 → 기사별 시간대 완료 건수 (사용자 2026-12-16 "내 현황이면 5개 시간대에서 내가 탄 건수가 나와야")
// 머리글 글자로 시간대 이름을 맞춤(아침·점심 피크·점심 논피크·저녁 피크·저녁 논피크·심야). 연락처는 연결용으로만
function pkLabel(h) {
  const s = sp(h).replace(/\s+/g, '');
  if (/이름|협력사|상태|합계|전체|총/.test(s)) return '';
  if (/아침|조식|모닝/.test(s)) return '아침';
  if (/점심/.test(s)) return /논|오후/.test(s) ? '점심 논피크' : '점심 피크';
  if (/저녁/.test(s)) return /논|심야/.test(s) ? '저녁 논피크' : '저녁 피크';
  if (/오후논피크/.test(s)) return '점심 논피크';
  if (/심야|밤/.test(s)) return '저녁 논피크';
  return '';
}
function parsePkTable(tbl) {
  if (!tbl || !Array.isArray(tbl.cols) || !Array.isArray(tbl.rows)) return [];
  const c = cleanCols(tbl.cols);
  const iN = colIdx(c, /이름/);
  if (iN < 0) return [];
  const iH = colIdx(c, /협력사/), L = c.map(pkLabel);
  if (L.filter(Boolean).length < 2) return [];
  const out = [];
  for (const r of tbl.rows) {
    const cell = sp(r[iN]).replace(/[>›]\s*$/, '').trim();
    const ph = (cell.match(/0\d{1,2}[-\s]?\d{3,4}[-\s]?\d{4}/) || [''])[0];
    const n = sp(ph ? cell.replace(ph, '') : cell).replace(/[>›]/g, '').trim();
    if (!n || n.length > 30 || /이름/.test(n) || /^(비어\s*있음|-)$/.test(n)) continue;
    const pk = {};
    L.forEach((l, i) => { if (!l) return; const v = num(r[i]); if (v != null) pk[l] = Math.round(((pk[l] || 0) + v) * 10) / 10; });
    const o = { h: iH >= 0 ? sp(r[iH]).slice(0, 30) : '', n, pk };
    const p = ph.replace(/\D/g, ''); if (/^0\d{9,10}$/.test(p)) o.ph = p;
    out.push(o);
  }
  return out.slice(0, 300);
}

// 자동 수집 시간: 배민과 같이 한국 시간 09:00~24:00 (bat 로 직접 실행하면 언제든)
function inWindow(ms) {
  const k = new Date((ms == null ? Date.now() : ms) + 9 * 3600e3);
  const h = k.getUTCHours(), m = k.getUTCMinutes();
  return h >= 9 || (h === 0 && m < 15);
}

// 화면의 표(<table> 또는 role=table/grid) 전부 → [{cols, rows}]. 묶음 머리글(colspan)은 '묶음 칸' 으로 합침. 브라우저 안에서 실행
function readTablesInPage() {
  const clean = x => String(x || '').replace(/\s+/g, ' ').replace(/[↑↓⇅↕▲▼]/g, '').trim();
  const out = [];
  const cellAlt = td => {
    try {
      if (clean(td.innerText)) return '';
      const e = td.querySelector('[aria-label],[title],img[alt]');
      const a = e && clean(e.getAttribute('aria-label') || e.getAttribute('title') || e.getAttribute('alt'));
      if (a) return a.slice(0, 16);
      for (const k of td.querySelectorAll('*')) {
        const r = k.getBoundingClientRect(); if (!r.width || r.width > 24 || r.height > 24) continue;
        const m = /rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?/.exec(getComputedStyle(k).backgroundColor || '');
        if (m && (m[4] === undefined || +m[4] > 0.3)) return 'dot:' + m[1] + ',' + m[2] + ',' + m[3];
      }
    } catch (e) {}
    return '';
  };
  for (const tb of document.querySelectorAll('table')) {
    const grid = [];
    [...tb.querySelectorAll('thead tr')].forEach((tr, ri) => {
      grid[ri] = grid[ri] || [];
      let ci = 0;
      [...tr.children].forEach(td => {
        while (grid[ri][ci] !== undefined) ci++;
        const cs = +td.colSpan || 1, rs = +td.rowSpan || 1, t = clean(td.innerText);
        for (let a = 0; a < rs; a++) { grid[ri + a] = grid[ri + a] || []; for (let b = 0; b < cs; b++) grid[ri + a][ci + b] = t; }
        ci += cs;
      });
    });
    const n = Math.max(0, ...grid.map(r => r.length));
    const cols = [];
    for (let c = 0; c < n; c++) { const p = []; grid.forEach(r => { const t = r[c] || ''; if (t && p[p.length - 1] !== t) p.push(t); }); cols.push(p.join(' ')); }
    const rows = [...tb.querySelectorAll('tbody tr')].map(tr => [...tr.children].map(td => clean(td.innerText)));
    // 1.1.35 글자 없는 칸의 대신 읽을 값(alts): 설명 글자(aria-label·title·alt) 또는 작은 색 점('dot:r,g,b'). '상태' 칸이 색 점으로만 나올 때를 위함. 숫자 칸 읽기에는 안 씀
    const alts = [...tb.querySelectorAll('tbody tr')].map(tr => [...tr.children].map(td => cellAlt(td)));
    // 머리글과 몸통이 따로 된 표(가로 스크롤 표)는 thead 만 있는 표 + tbody 만 있는 표로 나뉨 → 뒤에서 이어 붙임
    out.push({ cols, rows, alts });
  }
  for (const tb of document.querySelectorAll('[role=table],[role=grid]')) {
    if (tb.tagName === 'TABLE') continue;
    const rs = [...tb.querySelectorAll('[role=row]')];
    const hd = rs.filter(r => r.querySelector('[role=columnheader]'));
    const cols = hd.length ? [...hd[hd.length - 1].querySelectorAll('[role=columnheader]')].map(x => clean(x.innerText)) : [];
    const rows = rs.filter(r => !r.querySelector('[role=columnheader]')).map(r => [...r.querySelectorAll('[role=cell],[role=gridcell]')].map(x => clean(x.innerText)));
    out.push({ cols, rows });
  }
  // thead 만 있는 표 다음에 tbody 만 있는 표가 오면 합침
  for (let i = 0; i < out.length - 1; i++) {
    if (out[i].cols.length && !out[i].rows.length && !out[i + 1].cols.length && out[i + 1].rows.length) { out[i].rows = out[i + 1].rows; out[i].alts = out[i + 1].alts; out.splice(i + 1, 1); }
  }
  return out;
}
const findTable = (tables, re) => tables.find(t => re.test(t.cols.join(' | ')));

// 1.1.26 '시간대별 기록' 표의 '피크타임' 딱지 → 시간대별 몇 시~몇 시 (사용자 2026-12-24: "12:30 끝나는 걸로 나오는데 12:59분까지", "주말은 그때그때 다르니 항상 실시간으로")
// slots = [{ t:'HH:MM', pk:딱지 있음 }] (30분 칸, 화면 순서). 딱지가 이어진 구간: 15시 전 시작 = 점심 피크, 이후 = 저녁 피크. 끝 = 마지막 칸 + 29분.
// 표 가장자리에 닿은 구간은 잘렸을 수 있어 버림. 못 읽은 칸은 넣지 않음(앱이 기본값을 보여 줌)
function pkRanges(slots) {
  const L = (slots || []).filter(x => x && /^\d{1,2}:\d{2}$/.test(x.t)).map(x => { const m = x.t.split(':'); return { m: +m[0] * 60 + +m[1], pk: !!x.pk }; });
  const out = {}; if (L.length < 3) return out;
  const hm = v => { v = ((v % 1440) + 1440) % 1440; return String(Math.floor(v / 60)).padStart(2, '0') + ':' + String(v % 60).padStart(2, '0'); };
  const runs = []; let i = 0;
  while (i < L.length) { if (!L[i].pk) { i++; continue; } let j = i; while (j + 1 < L.length && L[j + 1].pk && L[j + 1].m - L[j].m === 30) j++; if (i > 0 && j < L.length - 1) runs.push([L[i].m, L[j].m + 29]); i = j + 1; }
  const lu = runs.find(r => r[0] < 900), di = runs.find(r => r[0] >= 900);
  if (lu) { out['점심 피크'] = hm(lu[0]) + '~' + hm(lu[1]); if (lu[0] > 360) out['아침'] = '06:00~' + hm(lu[0] - 1); }
  // 저녁 논피크 끝 = 이츠 하루 끝(다음 날 05:59, 사용자 2026-12-24 "익일 5:59까진데")
  if (di) { out['저녁 피크'] = hm(di[0]) + '~' + hm(di[1]); out['저녁 논피크'] = hm(di[1] + 1) + '~05:59'; }
  if (lu) out['점심 논피크'] = hm(lu[1] + 1) + '~' + (di ? hm(di[0] - 1) : '16:59');
  else if (di) out['점심 논피크'] = '13:00~' + hm(di[0] - 1);
  return out;
}
function applyTm(v, map) { if (v && v.peaks && map) for (const p of v.peaks) if (map[p.n]) p.tm = map[p.n]; return v; }
const _cpApi = { pkRanges, applyTm, PEAKS, parseDash, looksValid, parseHubTable, parseRiderTable, parsePkTable, pkLabel, inWindow, readTablesInPage, findTable };
// 노드(cp-fetch.js·시험)와 크롬 확장 프로그램(cp-ext, 화면 안에서 실행) 둘 다에서 씀
if (typeof module !== 'undefined' && module.exports) module.exports = _cpApi; else globalThis.CpParse = _cpApi;
