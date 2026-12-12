const test=require('node:test');const assert=require('node:assert');const fs=require('fs');
const src=fs.readFileSync(__dirname+'/../donway-pages/index.html','utf8');
const pick=n=>src.match(new RegExp('function '+n+'\\([\\s\\S]*?\\n}\\n'))[0];
const f=new Function('RPRICE','_RPRICE_CS',[pick('_rdMainCS'),pick('_ovOf'),pick('_rpOf'),pick('_rdUnit')].join('\n')+';return _rdUnit;');
test('한 라우트를 두 캠프에서 타면 캠프별 단가로',()=>{
  const u=f({'302D':800},{'302D|제주1|심야':1000,'302D|창원1|주간':700});
  const rd={route:'302D',cnt:9678,ret:0,cs:{'제주1|심야':8437,'창원1|주간':1241},unitPrice:900};
  assert.strictEqual(Math.round(rd.cnt*u(null,rd)),8437*1000+1241*700);
});
test('캠프 하나면 예전과 같음',()=>{
  const u=f({'302D':800},{'302D|제주1|심야':1000});
  assert.strictEqual(u(null,{route:'302D',cs:{'제주1|심야':5}}),1000);
  assert.strictEqual(u({'302D':650},{route:'302D',cs:{'제주1|심야':5}}),650);
  assert.strictEqual(u(null,{route:'X',unitPrice:500}),500);
});
test('개별 단가는 캠프 키 > 라우트 키',()=>{
  const u=f({},{'302D|제주1|심야':1000});
  const rd={route:'302D',cs:{'제주1|심야':1,'창원1|주간':1},unitPrice:900};
  assert.strictEqual(u({'302D|창원1|주간':600},rd),(1000+600)/2);
});
