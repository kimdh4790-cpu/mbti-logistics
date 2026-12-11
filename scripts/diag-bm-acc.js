// 읽기 전용 진단(2026-12-11): 배민 수락률 자료 개수만 출력. 이름·개인정보는 출력하지 않음. 쓰기 없음.
const crypto = require('crypto');
const sa = JSON.parse(process.env.SA);
const b64 = o => Buffer.from(typeof o === 'string' ? o : JSON.stringify(o)).toString('base64url');
async function tok() {
  const now = Math.floor(Date.now() / 1000);
  const h = b64({ alg: 'RS256', typ: 'JWT' });
  const p = b64({ iss: sa.client_email, scope: 'https://www.googleapis.com/auth/datastore', aud: 'https://oauth2.googleapis.com/token', iat: now, exp: now + 3600 });
  const s = crypto.createSign('RSA-SHA256').update(h + '.' + p).sign(sa.private_key).toString('base64url');
  const r = await fetch('https://oauth2.googleapis.com/token', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: 'grant_type=urn:ietf:params:oauth:grant-type:jwt-bearer&assertion=' + h + '.' + p + '.' + s });
  return (await r.json()).access_token;
}
function val(v) {
  if (!v) return null;
  if ('stringValue' in v) return v.stringValue;
  if ('integerValue' in v) return +v.integerValue;
  if ('doubleValue' in v) return v.doubleValue;
  if ('booleanValue' in v) return v.booleanValue;
  if ('nullValue' in v) return null;
  if ('mapValue' in v) { const o = {}; Object.entries(v.mapValue.fields || {}).forEach(([k, x]) => o[k] = val(x)); return o; }
  if ('arrayValue' in v) return (v.arrayValue.values || []).map(val);
  return null;
}
const base = 'https://firestore.googleapis.com/v1/projects/' + (sa.project_id || 'mbti-logistics') + '/databases/(default)/documents';
(async () => {
  const T = await tok(), H = { Authorization: 'Bearer ' + T, 'Content-Type': 'application/json' };
  async function q(type) {
    const r = await fetch(base + ':runQuery', { method: 'POST', headers: H, body: JSON.stringify({ structuredQuery: { from: [{ collectionId: 'delivery_sessions' }], where: { fieldFilter: { field: { fieldPath: 'type' }, op: 'EQUAL', value: { stringValue: type } } } } }) });
    return (await r.json()).filter(x => x.document).map(x => ({ id: x.document.name.split('/').pop(), f: Object.fromEntries(Object.entries(x.document.fields || {}).map(([k, v]) => [k, val(v)])), ut: x.document.updateTime }));
  }
  const did = s => String(s || '').slice(0, 5);
  console.log('== bm_cfg ==');
  for (const d of await q('bm_cfg')) {
    const f = d.f, hubs = f.hubs || {};
    console.log(did(f.dealerId), 'acc=', f.acc, 'evAcc=', f.evAcc, 'mode=', f.mode, 'hubs=', Object.keys(hubs).length, 'updateTime=', d.ut);
    Object.keys(hubs).forEach((k, i) => console.log('   hub#' + i, 'acc=', hubs[k] && hubs[k].acc, 'evAcc=', hubs[k] && hubs[k].evAcc, 'mode=', hubs[k] && hubs[k].mode));
  }
  console.log('== bm_week (>=2026-11-26) ==');
  for (const d of (await q('bm_week')).filter(x => (x.f.week || '') >= '2026-11-26').sort((a, b) => a.f.week < b.f.week ? -1 : 1)) {
    const f = d.f, R = f.riders || {}, S = f.sla || {};
    const rk = Object.keys(R), sk = Object.keys(S);
    const has = sk.filter(k => ((+S[k].done || 0) + (+S[k].rej || 0)) > 0).length;
    const pct = sk.filter(k => S[k].pct != null && S[k].pct !== '').length;
    const flag = sk.filter(k => S[k].flag).length, orphan = sk.filter(k => !R[k]).length;
    const srcs = {}; sk.forEach(k => { const s = S[k].src || '?'; srcs[s] = (srcs[s] || 0) + 1; });
    const days = {}; rk.forEach(k => Object.keys(R[k].days || {}).forEach(x => days[x] = 1));
    console.log(did(f.dealerId), f.week, '~', f.weekEnd, 'riders=', rk.length, 'sla=', sk.length, 'withNums=', has, 'pct=', pct, 'flag=', flag, 'slaNotInRiders=', orphan, 'src=', JSON.stringify(srcs), 'days=', Object.keys(days).sort().join(','), 'files=', (f.files || []).length, 'updatedAt=', f.updatedAt, 'updateTime=', d.ut, 'sent=', f.sent && f.sent.at);
  }
  console.log('== bm_month ==');
  const months = await q('bm_month');
  for (const d of months) {
    const f = d.f; let D = {}; try { D = JSON.parse(f.days || '{}'); } catch (e) { console.log('   days parse fail'); }
    console.log(did(f.dealerId), f.month, 'updatedAt=', f.updatedAt, 'updateTime=', d.ut, 'len=', String(f.days || '').length);
    Object.keys(D).sort().forEach(x => {
      console.log('   ', x, Object.keys(D[x]).map((s, i) => 'site#' + i + ':' + (D[x][s] || []).length + 'riders done' + (D[x][s] || []).reduce((a, r) => a + (+r[2] || 0), 0) + ' rej' + (D[x][s] || []).reduce((a, r) => a + (+r[3] || 0), 0)).join(' | '));
    });
  }
  console.log('== bmlive ==');
  for (const id of [...new Set(months.map(x => x.f.dealerId))]) {
    const r = await fetch(base + '/delivery_sessions/' + id + '_bmlive', { headers: H });
    const j = await r.json();
    const f = Object.fromEntries(Object.entries(j.fields || {}).map(([k, v]) => [k, val(v)]));
    console.log(did(id), 'autoAt=', f.autoAt, 'needLogin=', f.needLogin, 'needLoginAt=', f.needLoginAt);
  }
})().catch(e => { console.error('ERR', e.message); process.exit(1); });
