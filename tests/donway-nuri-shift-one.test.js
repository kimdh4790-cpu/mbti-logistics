const test=require('node:test');const assert=require('node:assert');const fs=require('fs');
const src=fs.readFileSync(__dirname+'/../donway-pages/index.html','utf8');
const f=new Function(src.match(/function _settleHasShift\([\s\S]*?\n}\n/)[0]+';return _settleHasShift;')();
const x={campShiftCnt:{'부산1|주간':3905,'창원1|심야':159}};
test('기사 한 명은 건수 많은 시간대 하나에만',()=>{
  assert.strictEqual(f(x,'주간','all'),true);assert.strictEqual(f(x,'심야','all'),false);
  assert.strictEqual(f(x,'심야','부산1'),false);
  assert.strictEqual(f(x,'심야','창원1'),true);
});
test('예전 정산(campShiftCnt 없음)은 라우트 shift로',()=>{
  const y={routeDetails:[{shift:{심야:{cnt:5,ret:0}}},{shift:{주간:{cnt:1,ret:0}}}]};
  assert.strictEqual(f(y,'심야'),true);assert.strictEqual(f(y,'주간'),false);
  assert.strictEqual(f({routeDetails:[{}]},'주간'),false);
});
