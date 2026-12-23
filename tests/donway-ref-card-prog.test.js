// 친구 초대 등록 카드: 4주 합계 방식 초대는 초대일이 든 주부터 두 사람 누적 건수 표시 (사용자 2026-12-22)
const test=require('node:test'),assert=require('node:assert'),fs=require('fs'),path=require('path'),vm=require('vm');
const html=fs.readFileSync(path.join(__dirname,'..','donway-pages','index.html'),'utf8');
function fn(name){const i=html.indexOf('function '+name+'(');assert.ok(i>=0,name);let d=0,j=html.indexOf('{',i);for(let k=j;k<html.length;k++){if(html[k]==='{')d++;else if(html[k]==='}'){d--;if(!d)return html.slice(i,k+1);}}}
function make(){
  const ctx={window:{},console,Object,Array,String,Math,Date,JSON};
  vm.createContext(ctx);
  vm.runInContext(['_dwRefCard','_dwRefWeeks','_dwRefBase','_dwRefKey','_dwRefNames'].map(fn).join('\n'),ctx);
  const E={id:'evinv200',type:'ref',pairs:[{by:'신우철4978',to:'정교현6776',d:'2026-12-16'},{by:'최충연8448',to:'이도현3864',d:'2026-12-08'}]};
  Object.assign(ctx,{esc:x=>String(x),_bsW:n=>Number(n).toLocaleString('en-US'),_CU:{uid:'u'},_dwRefMigrate(){},_dwPeriodsOf:()=>[],
    _dwEvAll:()=>[E],_dwEatsWeekKey:d=>{const x=new Date(d+'T00:00:00Z');x.setUTCDate(x.getUTCDate()-((x.getUTCDay()+4)%7));return x.toISOString().slice(0,10);},
    _dwRefEvAt:(c,e,d)=>d>='2026-12-16'?{sum:1,min:1000,weeks:4,amt:400000}:{min:200,weeks:4,amt:100000}});
  ctx.window._cpDrvs=[];
  ctx.window._dwWkCnt={'신우철4978':{'2026-12-09':105,'2026-12-16':38,'2026-12-23':40},'정교현6776':{'2026-12-16':26}};
  return ctx;
}
test('12.16 초대: 초대 주부터 4주 누적 건수와 남은 건수가 보임, 그 전 주(12.09) 건수는 안 셈',()=>{
  const c=make(),h=c._dwRefCard('dw',{},'수~화',[{name:'신우철4978',evItems:[]}]);
  assert.match(h,/12\.16~01\.12 누적/);
  assert.match(h,/신우철4978 <b>78건<\/b> \(922건 남음\)/);
  assert.match(h,/정교현6776 <b>26건<\/b> \(974건 남음\)/);
  assert.match(h,/기준 각 1,000건/);
});
test('12.08 초대(주마다 200건 방식)는 누적 줄 없음',()=>{
  const c=make(),h=c._dwRefCard('dw',{},'수~화',[]);
  assert.equal((h.match(/누적 ·/g)||[]).length,1);
});
