const test=require('node:test');const assert=require('node:assert');const fs=require('fs');
const src=fs.readFileSync(__dirname+'/../donway-pages/index.html','utf8');
const m=src.match(/function _nuriIdCaseMap\([\s\S]*?\n}\n/);
const f=new Function(m[0]+';return _nuriIdCaseMap;')();
test('누리 줄에서 대소문자만 다른 ID는 많이 나온 표기로',()=>{
  const raw=[['구분','ID','업체명'],['배송','Jklkk22@df','주식회사 누리로직스'],['배송','jklkk22@df','주식회사 누리로직스'],['배송','jklkk22@df','주식회사 누리로직스'],['배송','abc@df','주식회사 누리로직스'],['배송','Xy1@df','다른회사'],['배송','xy1@df','다른회사']];
  const o=f(raw,0,1,2);
  assert.deepStrictEqual(o,{jklkk22:'jklkk22'});
});
test('같은 수면 소문자 표기',()=>{
  const raw=[['h'],['배송','Kws5756','누리'],['배송','kws5756','누리']];
  assert.strictEqual(f(raw,0,1,2).kws5756,'kws5756');
});
