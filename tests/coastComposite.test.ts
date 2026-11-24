import{test}from'node:test'
import assert from'node:assert/strict'
import{outsideRegion}from'../shared/coastComposite'
test('regional replacement removes only covered segments without closing crop edges',()=>{
 const shape={type:'MultiLineString' as const,coordinates:[[[-2,0],[2,0]],[[-2,3],[2,3]],[[0,-.5],[0,.5]]]}
 assert.deepEqual(outsideRegion(shape,[-1,-1,1,1]).coordinates,[[[-2,0],[-1,0]],[[1,0],[2,0]],[[-2,3],[2,3]]])
 const seam={type:'MultiLineString' as const,coordinates:[[[-175,60],[-165,60]]]}
 assert.deepEqual(outsideRegion(seam,[180,50,190,70]).coordinates,[[[-170,60],[-165,60]]])
 assert.deepEqual(outsideRegion({type:'MultiLineString',coordinates:[[[179,60],[-179,60]]]},[179.5,50,180.5,70]).coordinates,[[[179,60],[179.5,60]],[[-179.5,60],[-179,60]]])
})
