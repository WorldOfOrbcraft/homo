import{test}from'node:test'
import assert from'node:assert/strict'
import{sundaPixels,SUNDA_WIDTH as W,SUNDA_HEIGHT as H}from'../shared/sundaBand'
test('geographic texture retains every mask bit and reverses only latitude row order',()=>{
 const bytes=new Uint8Array(Math.ceil(W*H/8)),marked=[0,W-1,(H-1)*W,H*W-1,12345]
 for(const i of marked)bytes[i>>3]|=128>>(i&7)
 const raster=sundaPixels(bytes)
 for(const i of marked){const y=Math.floor(i/W),x=i%W;assert.equal(raster.pixels[(H-1-y)*W+x],255)}
 assert.equal(raster.pixels.reduce((n,v)=>n+(v===255?1:0),0),marked.length)
 assert.equal(raster.width,W);assert.equal(raster.height,H);assert.ok(raster.bounds[0]<92.01&&raster.bounds[2]>123)
})
