import test from'node:test'
import assert from'node:assert/strict'
import{sampleTerrain,fusedHeight,detailPixels}from'../shared/terrainDetail'
import{reliefUrl}from'../server/geography.mjs'
test('fine terrain preserves modern relief and adds only model changes without double sea level',()=>{
 // Coarse model modern bed 100, past bed 120, past ice 400: fine bed 130 -> 550.
 assert.equal(fusedHeight(130,520,400,130,30),550)
 assert.equal(fusedHeight(-30,100,0,100,0,-100),70)
 const a=new Float32Array([0,10,0,20,30,20,40,50,40])
 assert.equal(sampleTerrain(a,3,3,-90,45),15)
 assert.equal(sampleTerrain(a,3,3,180,0),sampleTerrain(a,3,3,-180,0))
})
test('regional classification retains an isolated depression and floods only boundary-connected fine channels',()=>{
 const h=new Float32Array([10,10,10,10,10,-5,-5,10,-5,10,10,-5,10,10,10,10,10,10,10,10]),ice=new Float32Array(20),boundary=new Uint8Array(20);boundary[5]=1
 const r=detailPixels(h,ice,5,4,[0,0,1,1],boundary)
 assert.equal(r.oceanCells,3)
 assert.notDeepEqual(r.pixels.slice(5*4,5*4+3),r.pixels.slice(8*4,8*4+3))
 ice[6]=10;assert.equal(detailPixels(h,ice,5,4,[0,0,1,1],boundary).oceanCells,1)
})
test('relief proxy permits only official bounded tile coordinates',()=>{
 assert.match(reliefUrl(new URL('http://local/?resolution=15&lat=15&lon=105&variant=surface')),/N15E105_surface\.tif$/)
 assert.match(reliefUrl(new URL('http://local/?resolution=60')),/60s_N90W180_bed\.tif$/)
 assert.throws(()=>reliefUrl(new URL('http://local/?resolution=15&lat=14&lon=105')))
 assert.throws(()=>reliefUrl(new URL('http://local/?resolution=15&lat=15&lon=105&variant=other')))
})
