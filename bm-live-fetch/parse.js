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

module.exports = { parse, looksValid, SLOTS };
