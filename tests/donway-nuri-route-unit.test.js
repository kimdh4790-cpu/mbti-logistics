const test=require('node:test');const assert=require('node:assert');const fs=require('fs');
const src=fs.readFileSync(__dirname+'/../donway-pages/index.html','utf8');
const m=src.match(/function _nuriRouteUnit\(x,rd\)\{[\s\S]*?\n\}/);
const h=src.match(/function _rdMainCS\(rd\)\{[\s\S]*?\n\}/)[0]+src.match(/function _ovOf\(ov,rd\)\{[\s\S]*?\n\}/)[0]+src.match(/function _rpOf\(rd\)\{[\s\S]*?\n\}/)[0]+src.match(/function _rdUnit\(ov,rd\)\{[\s\S]*?\n\}/)[0];
function load(RPRICE,drv){const window={_drvCache:drv||[]};return new Function('RPRICE','window','_RPRICE_CS',h+m[0]+';return _nuriRouteUnit;')(RPRICE,window,{});}
test('개별 단가 > 단가표 > 엑셀',()=>{
  const f=load({'415B':800},[]);
  assert.strictEqual(f({priceOverride:{'415B':700}},{route:'415B',unitPrice:900}),700);
  assert.strictEqual(f({},{route:'415B',unitPrice:900}),800);
  assert.strictEqual(f({},{route:'999Z',unitPrice:900}),900);
});
test('정산에 개별 단가 없으면 기사 관리 값',()=>{
  const f=load({'415B':800},[{userId:'Abc',priceOverride:{'415B':650}}]);
  assert.strictEqual(f({userId:'abc'},{route:'415B',unitPrice:900}),650);
});
