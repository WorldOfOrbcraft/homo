import test from 'node:test'
import assert from 'node:assert/strict'
import {coastEpoch} from '../shared/coastEpoch.ts'
import {sundaBand,SUNDA_WIDTH,SUNDA_HEIGHT} from '../shared/sundaBand.ts'
import {frameMatches} from '../shared/sundaFrame.ts'
import type {GeographySource} from '../shared/geography.ts'
const source={id:'sunda',name:'test',summary:'synthetic',data:{type:'paleo-coastlines',older_bp:130000,younger_bp:0,epoch_scheme:'sunda-expanded-v1'}} as GeographySource
test('model switch and unavailable ages are explicit',()=>{
 assert.equal(coastEpoch(source,26000),26000);assert.equal(coastEpoch(source,26000.01),27000)
 assert.equal(coastEpoch(source,26499),27000);assert.equal(coastEpoch(source,27000),27000)
 assert.equal(coastEpoch(source,130001),null);assert.equal(coastEpoch(source,-1),null)
 const extended={...source,data:{...source.data,older_bp:350000}}
 assert.equal(coastEpoch(extended,130501),131000)
 assert.equal(coastEpoch(extended,350000),350000)
 assert.equal(coastEpoch(extended,350001),null)
})
test('cached frame cannot be shown on another camera, projection or viewport',()=>{
 const view={center:[0,110] as [number,number],zoom:3},size={width:1200,height:800}
 const frame={image:{} as ImageBitmap,view,projection:'equal-earth' as const,...size}
 assert.equal(frameMatches(frame,view,'equal-earth',size),true)
 assert.equal(frameMatches(frame,{...view,zoom:3.1},'equal-earth',size),false)
 assert.equal(frameMatches(frame,{...view,center:[0,111]},'equal-earth',size),false)
 assert.equal(frameMatches(frame,view,'mercator',size),false)
 assert.equal(frameMatches(frame,view,'equal-earth',{...size,width:1201}),false)
})
test('packed mask decodes south-to-north cell centres and clips viewport',()=>{
 const data=new Uint8Array(Math.ceil(SUNDA_WIDTH*SUNDA_HEIGHT/8))
 const set=(x:number,y:number)=>{const i=y*SUNDA_WIDTH+x;data[i>>3]|=128>>(i&7)}
 set(0,0);set(1,0);set(0,1);set(1,1);set(20,20)
 const band=sundaBand(data,[91,-14,93,-12]);assert.equal(band.coordinates.length,2)
 const ring=band.coordinates[0][0],w=92+1/480-.5/60,s=-13+1/480-.5/60
 assert.ok(Math.abs(ring[0][0]-w)<1e-9&&Math.abs(ring[0][1]-s)<1e-9)
 assert.ok(Math.abs(ring[2][0]-(w+2/60))<1e-9)
 assert.ok(Math.abs(ring[2][1]-(s+2/60))<1e-9)
 assert.equal(sundaBand(data,[0,0,1,1]).coordinates.length,0)
 assert.throws(()=>sundaBand(new Uint8Array(1),[-180,-90,180,90]))
})
