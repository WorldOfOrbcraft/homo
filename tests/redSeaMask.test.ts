import test from'node:test'
import assert from'node:assert/strict'
import{redPixels,redSelection,RED_WIDTH as W,RED_HEIGHT as H}from'../shared/redSeaMask.ts'
test('Red Sea categories and sensitivity remain independently encoded and rows flip',()=>{
 const n=W*H,categories=new Uint8Array(n),band=new Uint8Array(Math.ceil(n/8))
 for(let i=0;i<8;i++){categories[i]=i%4;if(i>=4)band[i>>3]|=128>>(i&7)}
 const out=redPixels(categories,band)
 for(let i=0;i<8;i++)assert.equal(out.pixels[(H-1)*W+i],i)
 assert.equal(out.mode,'red-topology')
 const b=out.bounds;assert.ok(Math.abs(b[0]-33.99375)<1e-9&&Math.abs(b[1]-7.99375)<1e-9&&Math.abs(b[2]-55.99375)<1e-9&&Math.abs(b[3]-26.99375)<1e-9)
 assert.throws(()=>redPixels(new Uint8Array(2)))
 categories[0]=4;assert.throws(()=>redPixels(categories),/category/)
})
test('spatial, global and 26 ka comparison cases do not mix models',()=>{
 assert.deepEqual(redSelection(26000,'low',false),{global:false,scenario:'central',suffix:'spatial-central',geometry:'26000',band:'26000'})
 assert.deepEqual(redSelection(26000,'low',true),{global:true,scenario:'low',suffix:'global-low',geometry:'26000-global-prior',band:'26000-global-prior'})
 assert.deepEqual(redSelection(27000,'high',false),{global:true,scenario:'high',suffix:'global-high',geometry:'27000',band:'27000'})
})
