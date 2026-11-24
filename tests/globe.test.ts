import test from'node:test'
import assert from'node:assert/strict'
import{createProjection,panCamera,zoomCamera}from'../shared/map'
test('orthographic globe clips its hidden hemisphere and preserves drag and zoom anchors',()=>{
 const camera={center:[25,100] as[number,number],zoom:2},size={width:1000,height:800},p=createProjection('orthographic',camera,size)
 assert.deepEqual(p([100,25])?.map(Math.round),[500,400])
 let visible=0;const stream=p.stream({point(){visible++},lineStart(){},lineEnd(){},polygonStart(){},polygonEnd(){},sphere(){}});stream.point(-80,-25);assert.equal(visible,0)
 const moved=panCamera(camera,'orthographic',size,80,30);assert.ok(moved.center.every(Number.isFinite));assert.notDeepEqual(moved.center,camera.center)
 const anchor:[number,number]=[550,420],geo=p.invert!(anchor)!,zoomed=zoomCamera(camera,'orthographic',size,2.5,anchor),pixel=createProjection('orthographic',zoomed,size)(geo)!
 assert.ok(Math.hypot(pixel[0]-anchor[0],pixel[1]-anchor[1])<1)
})
