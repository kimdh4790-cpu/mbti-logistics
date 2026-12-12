const test=require('node:test');const assert=require('node:assert');const fs=require('fs');
const src=fs.readFileSync(__dirname+'/../donway-pages/index.html','utf8');
const g=n=>src.match(new RegExp('function '+n+'\\([^)]*\\)\\{[\\s\\S]*?\\n\\}'))[0];
const names=src.match(/var _NURI_INC_OFF_NAMES=\[[^\]]*\];/)[0];
const load=()=>new Function('_incCntOf','_getIncSetting',names+g('_nuriIncOffOf')+g('_nuriIncRouteNote')+';return {off:_nuriIncOffOf,note:_nuriIncRouteNote};')(rd=>rd.cnt,()=>({on:true,rate:15}));
test('누리 강희식만 인센 안 줌',()=>{
  const f=load();
  assert.strictEqual(f.off({campFromRows:true,driver:'강희식'}),true);
  assert.strictEqual(f.off({campFromRows:true,driver:'최준영'}),false);
  assert.strictEqual(f.off({driver:'강희식'}),false);  // 누리 아닌 정산은 영향 없음
});
test('인센 안 줌이면 ④ 설명도 비움',()=>{
  const f=load();
  const rds=[{route:'804C',cnt:1187,shift:{심야:{cnt:1187}}}];
  assert.ok(f.note(rds,'kang1',false).indexOf('804C')>=0);
  assert.strictEqual(f.note(rds,'kang1',true),'');
});
