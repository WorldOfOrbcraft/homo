// Offline checks of shared browser logic: catalogue search and spatial time buckets. Node 24 strips TypeScript types.
import assert from'node:assert/strict'
import{search}from'../shared/search.ts'
import{spatialWindow,validAt}from'../shared/spatialGeometry.mjs'
const entities=[
 {id:'a',name:'兹拉蒂科尼',aliases:['Zlatý kůň'],regions:['捷克']},
 {id:'b',name:'Zlaty kun cave survey',regions:[]},
 {id:'c',name:'杰贝尔伊鲁德遗址',scientificName:null,aliases:['Jebel Irhoud'],regions:['摩洛哥']},
 {id:'d',name:'其他',regions:['摩洛哥 南部']},
]
assert.deepEqual(search(entities,'zlaty kun').map(e=>e.id),['b','a'],'name matches rank before alias matches')
assert.deepEqual(search(entities,'摩洛哥').map(e=>e.id),['c','d'],'region matches keep catalogue order')
assert.deepEqual(search(entities,'irhoud 摩洛哥').map(e=>e.id),['c'],'every term must match')
assert.equal(search(entities,'').length,4)
assert.deepEqual(search(entities,'nothing'),[])
assert.deepEqual(search(entities,'  ZLATÝ  ').map(e=>e.id),['b','a'],'terms are folded and trimmed')
assert.deepEqual(search(entities,'rhoud').map(e=>e.id),['c'],'terms match inside words')
assert.equal(search(entities,'¨').length,4,'a query that folds to nothing lists everything')
// Every year belongs to exactly one bucket, and a bucket's younger edge names the same bucket.
for(let bp=-74;bp<=400000;bp+=137){const w=spatialWindow(bp);assert.ok(w.younger<=bp&&bp<=w.older);assert.deepEqual(spatialWindow(w.younger),w);assert.deepEqual(spatialWindow(w.older),w)}
assert.equal(validAt(100,50,75),true);assert.equal(validAt(100,50,101),false);assert.equal(validAt(null,50,60),false)
console.log('check-shared: ok')
// The page lists the entities alive at an age through createTimeIndex with open ends as infinities; it must list exactly
// those containsAge accepts, in the same order, including open-ended, inverted and undated intervals.
{
 const{createTimeIndex}=await import('@dajiaohuang/orbcraft/content')
 const{containsAge}=await import('../shared/time.ts')
 let seed=7;const random=()=>(seed=(seed*16807)%2147483647)/2147483647
 const pick=()=>random()<.15?null:Math.round(random()*200000-10000)
 const items=Array.from({length:3000},(_,i)=>({id:i,older:pick(),younger:pick()}))
 const index=createTimeIndex(items,e=>({older:e.older??Infinity,younger:e.younger??-Infinity}))
 for(const age of [-10000,-74,0,1,999,5000,70000,190000,200000,...Array.from({length:200},()=>Math.round(random()*210000-10000))])
  assert.deepEqual(index.at(age).map(e=>e.id),items.filter(e=>containsAge(e,age)).map(e=>e.id),'time index at '+age)
}
console.log('check-shared: time index ok')
