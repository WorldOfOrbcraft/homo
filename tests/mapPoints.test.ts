import{test}from'node:test'
import assert from'node:assert/strict'
import{mapPointGroups}from'../shared/mapPoints'
test('ordinary places aggregate at overview, expand locally and preserve selected anchors',()=>{
 const points=[{x:10,y:10,id:'ordinary-b',label:'B'},{x:11,y:11,id:'ordinary-a',label:'A'}]
 const overview=mapPointGroups(points,2,null);assert.equal(overview.length,1);assert.equal(overview[0].count,2);assert.equal(overview[0].point.id,'ordinary-a')
 assert.deepEqual(mapPointGroups([...points].reverse(),2,null),overview)
 assert.equal(mapPointGroups(points,6,null).length,2)
 assert.equal(mapPointGroups(points,2,'ordinary-b').length,2)
 assert.equal(mapPointGroups(points,2,'ordinary-b').at(-1)?.point.id,'ordinary-b')
})
