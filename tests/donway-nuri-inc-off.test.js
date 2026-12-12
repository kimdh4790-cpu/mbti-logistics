const test=require('node:test');const assert=require('node:assert');const fs=require('fs');
const src=fs.readFileSync(__dirname+'/../donway-pages/index.html','utf8');
const g=n=>src.match(new RegExp('function '+n+'\\([^)]*\\)\\{[\\s\\S]*?\\n\\}'))[0];
const load=drv=>new Function('window','_incCntOf','_getIncSetting',g('_nuriIncOffOf')+g('_nuriIncRouteNote')+';return {off:_nuriIncOffOf,note:_nuriIncRouteNote};')({_drvCache:drv||[]},rd=>rd.cnt,()=>({on:true,rate:15}));
test('누리 기사 인센 안 줌: 정산 값 우선, 없으면 기사 관리 값',()=>{
  const f=load([{userId:'Kang1',incOff:true}]);
  assert.strictEqual(f.off({campFromRows:true,userId:'kang1'}),true);
  assert.strictEqual(f.off({campFromRows:true,userId:'kang1',incOff:false}),false);
  assert.strictEqual(f.off({userId:'kang1'}),false);  // 누리 아닌 정산은 영향 없음
});
test('인센 안 줌이면 ④ 설명도 비움',()=>{
  const f=load();
  const rds=[{route:'804C',cnt:1187,shift:{심야:{cnt:1187}}}];
  assert.ok(f.note(rds,'kang1',false).indexOf('804C')>=0);
  assert.strictEqual(f.note(rds,'kang1',true),'');
});
