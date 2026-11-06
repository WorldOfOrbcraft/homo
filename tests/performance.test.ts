import test from'node:test'
import assert from'node:assert/strict'
import{simplifyCoast}from'../shared/coast'
import{prepareSeries}from'../shared/series'
import{encodeCoast,decodeCoast}from'../shared/coastBinary'
test('packed shoreline coordinates roundtrip exactly and reject truncated data',()=>{
 const shape={type:'MultiLineString' as const,coordinates:[[[103.1234567,-5.7654321],[103.1234589,-5.7654333]]]};const bytes=encodeCoast(shape);assert.deepEqual(decodeCoast(bytes),shape);assert.throws(()=>decodeCoast(bytes.slice(0,-1)),/Truncated/)
})
test('display LOD keeps source coordinates and significant shoreline turns',()=>{
 const source={type:'MultiLineString' as const,coordinates:[[[0,0],[1,.01],[2,0],[3,2],[4,0]]]},copy=JSON.stringify(source),result=simplifyCoast(source,.1)
 assert.equal(JSON.stringify(source),copy);assert.deepEqual(result.coordinates[0],[[0,0],[2,0],[3,2],[4,0]])
 const projected=simplifyCoast(source,.1,p=>[p[0]*100,p[1]*100]);assert.equal(projected.coordinates[0].length,5)
})
test('large curve display preserves narrow extrema and original interactive samples',()=>{
 const points:[number,number][]=Array.from({length:10000},(_,i)=>[10000-i,0]);points[1234][1]=99;points[6789][1]=-88
 const result=prepareSeries(points,false,100);assert.equal(result.points.length,10000);assert.equal(result.min,-88);assert.equal(result.max,99);assert.ok(result.path.includes('18.00'));assert.ok(result.path.includes('178.00'));assert.ok(result.path.split('L').length<=200)
})
