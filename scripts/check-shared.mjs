// Offline checks of shared browser logic: catalogue search and spatial time buckets. Node 24 strips TypeScript types.
import assert from'node:assert/strict'
import{search,rank,terms}from'../shared/search.ts'
import{spatialWindow,validAt}from'../shared/spatialGeometry.mjs'
const entities=[
 {id:'a',name:'兹拉蒂科尼',aliases:['Zlatý kůň'],regions:['捷克']},
 {id:'b',name:'Zlaty kun cave survey',regions:[]},
 {id:'c',name:'杰贝尔伊鲁德遗址',scientificName:null,aliases:['Jebel Irhoud'],regions:['摩洛哥']},
 {id:'d',name:'其他',regions:['摩洛哥 南部']},
]
assert.deepEqual(terms('  Zlatý  KŮŇ '),['zlaty','kun'])
assert.deepEqual(search(entities,'zlaty kun').map(e=>e.id),['b','a'],'name matches rank before alias matches')
assert.deepEqual(search(entities,'摩洛哥').map(e=>e.id),['c','d'],'region matches keep catalogue order')
assert.deepEqual(search(entities,'irhoud 摩洛哥').map(e=>e.id),['c'],'every term must match')
assert.equal(search(entities,'').length,4)
assert.equal(rank(entities[0],terms('nothing')),-1)
// Every year belongs to exactly one bucket, and a bucket's younger edge names the same bucket.
for(let bp=-74;bp<=400000;bp+=137){const w=spatialWindow(bp);assert.ok(w.younger<=bp&&bp<=w.older);assert.deepEqual(spatialWindow(w.younger),w);assert.deepEqual(spatialWindow(w.older),w)}
assert.equal(validAt(100,50,75),true);assert.equal(validAt(100,50,101),false);assert.equal(validAt(null,50,60),false)
console.log('check-shared: ok')
