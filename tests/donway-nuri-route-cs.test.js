const test=require('node:test');const assert=require('node:assert');const fs=require('fs');
const src=fs.readFileSync(__dirname+'/../donway-pages/index.html','utf8');
const f1=src.match(/function _rdMainCS\(rd\)\{[\s\S]*?\n\}/)[0];
const f2=src.match(/function _rpOf\(rd\)\{[\s\S]*?\n\}/)[0];
function load(RPRICE,CS){return new Function('RPRICE','_RPRICE_CS',f1+f2+';return _rpOf;')(RPRICE,CS);}
test('나눈 단가가 없으면 라우트 단가표 그대로',()=>{
  const f=load({'302C':900},{});
  assert.strictEqual(f({route:'302C',cs:{'창원1|주간':10}}),900);
  assert.strictEqual(f({route:'302C'}),900);
});
test('캠프×시간대 단가가 있으면 그것',()=>{
  const f=load({'302C':900},{'302C|제주1|심야':820});
  assert.strictEqual(f({route:'302C',cs:{'제주1|심야':30}}),820);
  assert.strictEqual(f({route:'302C',cs:{'창원1|주간':30}}),900);
  assert.strictEqual(f({route:'302C',cs:{'창원1|주간':5,'제주1|심야':30}}),820);
});
test('다른 업체(cs 없음)는 무변경',()=>{
  const f=load({'101A':700},{'101A|부산1|주간':1});
  assert.strictEqual(f({route:'101A'}),700);
});
const f3=src.match(/function _ovOf\(ov,rd\)\{[\s\S]*?\n\}/)[0];
const ovOf=new Function(f1+f3+';return _ovOf;')();
test('기사 개별 단가: 캠프·시간대 키 먼저, 없으면 라우트 키',()=>{
  const ov={'302C':800,'302C|제주1|심야':760};
  assert.strictEqual(ovOf(ov,{route:'302C',cs:{'제주1|심야':10}}),760);
  assert.strictEqual(ovOf(ov,{route:'302C',cs:{'창원1|주간':10}}),800);
  assert.strictEqual(ovOf(ov,{route:'302C'}),800);
  assert.strictEqual(ovOf({'302C|제주1|심야':760},{route:'302C',cs:{'창원1|주간':10}}),0);
  assert.strictEqual(ovOf({},{route:'302C'}),0);
});
