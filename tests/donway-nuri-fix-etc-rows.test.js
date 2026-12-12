const test=require('node:test');const assert=require('node:assert');const fs=require('fs');
const src=fs.readFileSync(__dirname+'/../donway-pages/index.html','utf8');
const g=n=>src.match(new RegExp('function '+n+'\\([^)]*\\)\\{[\\s\\S]*?\\n\\}'))[0];
const [patch,items]=new Function(g('_nuriFixEtcPatch')+';'+g('_nuriFixItems')+';return [_nuriFixEtcPatch,_nuriFixItems];')();
test('기사관리 항목 3개면 정산서에 3줄, 합계는 그대로',()=>{
  const fix=[{t:'+',n:'차량',a:100000},{t:'+',n:'식대',a:50000},{t:'-',n:'보험',a:30000}];
  const x=Object.assign({campFromRows:true,etcPlus:15000},patch({etcPlus:15000},fix));
  assert.strictEqual(items(x).length,3);assert.strictEqual(items(x,'+').length,2);assert.strictEqual(items(x,'-')[0].n,'보험');
  assert.strictEqual(x.etcPlus,165000);
});
test('누리 아니거나 합계가 안 맞으면(정산서에서 직접 고침) 예전 한 줄로',()=>{
  const fix=[{t:'+',n:'차량',a:100000}];
  const x=Object.assign({etcPlus:0},patch({},fix));
  assert.strictEqual(items(x),null);
  x.campFromRows=true;assert.ok(items(x));
  x.etcPlus2=90000;assert.strictEqual(items(x),null);
});
