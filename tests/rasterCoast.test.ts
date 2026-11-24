import{test}from'node:test'
import assert from'node:assert/strict'
import{rasterCoast}from'../shared/rasterCoast'
test('coast tracing respects actual land-zero classes and never closes coverage edges',()=>{
 const split=rasterCoast([0,1,0,1],2,2,[0,0,2,2])
 assert.deepEqual(split.coordinates,[[[1,2],[1,0]]])
 assert.equal(rasterCoast([0,0,0,0],2,2,[0,0,2,2]).coordinates.length,0)
 assert.equal(rasterCoast([1,1,1,1],2,2,[0,0,2,2]).coordinates.length,0)
 const island=rasterCoast([1,1,1,1,0,1,1,1,1],3,3,[0,0,3,3])
 assert.equal(island.coordinates.length,1);assert.deepEqual(island.coordinates[0][0],island.coordinates[0].at(-1))
 assert.equal(island.coordinates[0].length,5)
 assert.throws(()=>rasterCoast([0],2,2,[0,0,2,2]))
})
