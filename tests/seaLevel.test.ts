import{test}from'node:test'
import assert from'node:assert/strict'
import{seaLevelSample}from'../shared/seaLevel'
test('sea level uses nearest original samples without extrapolation or shifting zero',()=>{
 const points:[number,number][]=[[20000,-125],[10000,-30],[0,8.96]]
 assert.deepEqual(seaLevelSample(points,14500),[10000,-30])
 assert.deepEqual(seaLevelSample(points,0),[0,8.96])
 assert.equal(seaLevelSample(points,20001),null)
 assert.equal(seaLevelSample(points,-76),null)
 assert.equal(seaLevelSample([],0),null)
 assert.equal(seaLevelSample(points,NaN),null)
 assert.deepEqual(points,[[20000,-125],[10000,-30],[0,8.96]])
})
