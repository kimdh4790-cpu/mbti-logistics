const test=require('node:test');const assert=require('node:assert');const fs=require('fs');
const src=fs.readFileSync(__dirname+'/../donway-pages/index.html','utf8');
const m=[src.match(/function _nuriOvOf\(x\)\{[\s\S]*?\n\}/)[0]+src.match(/function _nuriRouteUnit\(x,rd\)\{[\s\S]*?\n\}/)[0]+src.match(/function _nuriNoPriceRoutes\(x\)\{[\s\S]*?\n\}/)[0]];
const h=src.match(/function _rdMainCS\(rd\)\{[\s\S]*?\n\}/)[0]+src.match(/function _ovOf\(ov,rd\)\{[\s\S]*?\n\}/)[0]+src.match(/function _rpOf\(rd\)\{[\s\S]*?\n\}/)[0]+src.match(/function _rdUnit\(ov,rd\)\{[\s\S]*?\n\}/)[0];
function load(RPRICE,drv,cs,all){const window={_drvCache:drv||[]};const r=new Function('RPRICE','window','_RPRICE_CS',h+m[0]+';return {u:_nuriRouteUnit,np:_nuriNoPriceRoutes};')(RPRICE,window,cs||{});return all?r:r.u;}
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
test('누리(cs 있음): 단가표에 없으면 엑셀 단가 대신 0, 발송 막는 목록',()=>{
  const r=load({'415B':800},[],{'302C|창원1|주간':700},true);
  assert.strictEqual(r.u({},{route:'999Z',unitPrice:900,cs:{'부산5|심야':10}}),0);
  assert.strictEqual(r.u({},{route:'302C',unitPrice:900,cs:{'창원1|주간':10,'제주1|심야':10}}),350);
  assert.deepStrictEqual(r.np({routeDetails:[{route:'999Z',cnt:5,cs:{'부산5|심야':5}},{route:'415B',cnt:3,cs:{'부산5|심야':3}},{route:'302C',cnt:20,cs:{'창원1|주간':10,'제주1|심야':10}}]}),['999Z(부산5 심야)','302C(제주1 심야)']);
});
