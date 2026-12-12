const test=require('node:test');const assert=require('node:assert');const fs=require('fs');
const src=fs.readFileSync(__dirname+'/../donway-pages/index.html','utf8');
const f=new Function(src.match(/function _nuriFixEtcPatch\(x,fix\)\{[\s\S]*?\n\}/)[0]+';return _nuriFixEtcPatch;')();
test('고정 기타 항목은 2번째 칸 합계·사유로, 첫 칸 수기 금액은 그대로',()=>{
  const p=f({etcPlus:15000,etcPlus2:0,etcMinus:5000},[{t:'+',n:'차량 지원',a:100000},{t:'+',n:'식대',a:50000},{t:'-',n:'보험',a:30000},{t:'+',n:'',a:1}]);
  assert.strictEqual(p.etcPlus,165000);assert.strictEqual(p.etcPlus2,150000);
  assert.strictEqual(p.etcPlus2Reason,'차량 지원 100,000원 · 식대 50,000원');
  assert.strictEqual(p.etcMinus,35000);assert.strictEqual(p.etcMinus2,30000);assert.strictEqual(p.fixEtcOn,true);
});
test('다시 적용해도 같은 값(두 번 더해지지 않음)',()=>{
  const fix=[{t:'+',n:'차량',a:100000}];
  const a=f({etcPlus:15000},fix);const b=f(Object.assign({etcPlus:15000},a),fix);
  assert.strictEqual(b.etcPlus,115000);
});
test('항목 없고 예전에도 없으면 손대지 않음, 다 지우면 2번째 칸 비움',()=>{
  assert.strictEqual(f({etcPlus:15000},[]),null);
  const c=f({etcPlus:115000,etcPlus2:100000,fixEtcOn:true},[]);
  assert.strictEqual(c.etcPlus,15000);assert.strictEqual(c.etcPlus2,0);assert.strictEqual(c.fixEtcOn,false);
});
