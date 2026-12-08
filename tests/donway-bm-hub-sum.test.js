const fs=require('fs');const s=fs.readFileSync(require("path").join(__dirname,"../donway-pages/index.html"),'utf8');
function grab(n){const i=s.indexOf('function '+n+'(');let d=0,j=s.indexOf('{',i);for(let k=j;;k++){if(s[k]=='{')d++;else if(s[k]=='}'){d--;if(!d)return s.slice(i,k+1);}}}
eval(['_bmEmpty','_bmCellAdd','_bmCellOf','_bmMergeWeek'].map(grab).join('\n'));
const assert=require('assert');
const cell=(done,fee)=>Object.assign(_bmEmpty(),{name:'A',userId:'1',done,fee,fb:{[fee/done]:done}});
const d='2026-12-03';
const fA={byDate:{[d]:{k1:cell(10,30000)}},nos:{[d]:['a1','a2']}};
const fB={byDate:{[d]:{k1:cell(5,15000),k2:Object.assign(cell(3,9000),{name:'B'})}},nos:{[d]:['b1']}};
let doc=_bmMergeWeek({},[d],[fA]);doc=_bmMergeWeek(doc,[d],[fB]);
assert.equal(doc.riders.k1.days[d].done,15);assert.equal(doc.riders.k1.days[d].fb['3000'],15);assert.equal(doc.riders.k2.days[d].done,3);
// 같은 거점 다시(더 늘어난 파일) → 교체
const fA2={byDate:{[d]:{k1:cell(12,36000)}},nos:{[d]:['a1','a2','a3']}};
doc=_bmMergeWeek(doc,[d],[fA2]);assert.equal(doc.riders.k1.days[d].done,17);assert.equal(Object.keys(doc.srcDays[d]).length,2);
// 한 번에 두 파일
let d2=_bmMergeWeek({},[d],[fA,fB]);assert.equal(d2.riders.k1.days[d].done,15);
// 옛 문서(묶음 없음)는 교체
let old={riders:{k9:{name:'Z',days:{[d]:cell(4,1)}}}};let d3=_bmMergeWeek(old,[d],[fA]);assert.ok(!d3.riders.k9);assert.equal(d3.riders.k1.days[d].done,10);
console.log('ok');
// 정산서 거점 표시 (2026-12-08)
eval(['_hubList','_bmHubSplit'].map(grab).join('\n'));
{
  const fA_=Object.assign({hub:'서원A'},fA),fB_=Object.assign({hub:'상당A'},fB);
  const dd=_bmMergeWeek({},[d],[fA_,fB_]);
  const hs=_bmHubSplit(dd,['k1'],'');
  assert.deepStrictEqual(hs,[{h:'서원A',n:10},{h:'상당A',n:5}]);
  assert.deepStrictEqual(_bmHubSplit(dd,['k2'],''),[{h:'상당A',n:3}]);
  // 거점 모르는 예전 날짜 → 기사 거점
  const old2={riders:{k1:{name:'A',days:{[d]:cell(4,4000)}}}};
  assert.deepStrictEqual(_bmHubSplit(old2,['k1'],'서원A'),[{h:'서원A',n:4}]);
  assert.deepStrictEqual(_bmHubSplit(old2,['k1'],''),[]);
  console.log('hub ok');
}
