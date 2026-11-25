import test from'node:test'
import assert from'node:assert/strict'
import{terrainBracket,terrainPixels,terrainWaterOffset}from'../shared/paleoTerrain'
test('estimated terrain joins the last reconstruction without a water-level jump',()=>{
 const levels:[number,number][]=[[80000,-40],[81000,-50],[130000,-20]]
 assert.equal(terrainWaterOffset(80000,80000,levels),0)
 assert.ok(Math.abs(terrainWaterOffset(80000.001,80000,levels)!)<.001)
 assert.equal(terrainWaterOffset(81000,80000,levels),-10)
 assert.equal(terrainWaterOffset(140000,80000,levels),null)
})
test('terrain time interpolation stays within the published model and keeps exact samples',()=>{
 assert.deepEqual(terrainBracket(1250,[0,2500,5000]),[0,2500,.5])
 for(const epoch of[0,2500,5000])assert.deepEqual(terrainBracket(epoch,[0,2500,5000]),[epoch,epoch,0])
 assert.equal(terrainBracket(5001,[0,2500,5000]),null)
 assert.equal(terrainBracket(-1,[0,2500]),null)
})
test('terrain water colouring preserves isolated depressions, wraps the seam and excludes grounded ice',()=>{
 const w=13,h=7,n=w*h,a=new Float32Array(n*2).fill(10000,0,n)
 // Three separated negative patches: two connect across longitude seam, one inland.
 for(const x of[0,1,11,12])for(const y of[2,3])a[y*w+x]=-2000
 for(const x of[5,6])for(const y of[2,3])a[y*w+x]=-2000
 const frame=terrainPixels(a,a,0,w,h,0,[[-165,15]])
 assert.equal(frame.oceanCells,2)
 const ocean=Array.from(frame.pixels.slice((2*12)*4,(2*12)*4+3)),basin=Array.from(frame.pixels.slice((2*12+5)*4,(2*12+5)*4+3))
 assert.notDeepEqual(ocean,basin)
 const ice=a.slice();for(const x of[0,1])for(const y of[2,3])ice[n+y*w+x]=500
 assert.equal(terrainPixels(ice,ice,0,w,h,0,[[-165,15]]).oceanCells,0)
 assert.throws(()=>terrainPixels(a.subarray(1),a,0,w,h))
})
test('bright grounded ice saturates rather than wrapping colour channels',()=>{
 const w=4,h=3,n=w*h,a=new Float32Array(n*2)
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){a[y*w+x]=x===0?8000:0;a[n+y*w+x]=4000}
 const{pixels}=terrainPixels(a,a,0,w,h)
 // Eastward slope brightens the second cell enough to exceed byte range.
 assert.equal(pixels[5],255);assert.equal(pixels[6],255)
 assert.ok(pixels[4]>220)
})
