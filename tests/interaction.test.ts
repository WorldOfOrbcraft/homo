import test from 'node:test'
import assert from 'node:assert/strict'
import {createProjection,panCamera,zoomCamera,normalizeCamera,type ProjectionId} from '../shared/map'
import {MAX_AGE,timeAt,timePosition,zoomTimeWindow,type TimeScale} from '../shared/time'
test('map pan stays finite across the seam and zoom preserves the pointer anchor',()=>{
  const size={width:1200,height:800}
  for(const kind of ['equal-earth','mercator'] as ProjectionId[]){
    const camera={center:[15,179] as [number,number],zoom:2.5},anchor:[number,number]=[660,430]
    const before=createProjection(kind,camera,size).invert!(anchor)!
    const next=zoomCamera(camera,kind,size,3.5,anchor),pixel=createProjection(kind,next,size)(before)!
    assert.ok(Math.hypot(pixel[0]-anchor[0],pixel[1]-anchor[1])<.2)
    const moved=panCamera(camera,kind,size,900,400)
    assert.ok(moved.center.every(Number.isFinite));assert.ok(Math.abs(moved.center[1])<=180)
    assert.notDeepEqual(moved.center,camera.center)
    assert.equal(normalizeCamera({...camera,zoom:100},kind).zoom,14)
  }
})
test('local time windows round-trip and zoom around the selected age',()=>{
  for(const scale of ['log','linear'] as TimeScale[]){
    const window={older:MAX_AGE,younger:0},age=70000
    const zoomed=zoomTimeWindow(window,scale,age,.5)
    assert.ok(zoomed.older>zoomed.younger&&zoomed.younger>=0&&zoomed.older<=MAX_AGE)
    assert.ok(age>=zoomed.younger&&age<=zoomed.older)
    for(const p of [0,.2,.5,.8,1])assert.ok(Math.abs(timePosition(timeAt(p,scale,zoomed),scale,zoomed)-p)<1e-8)
  }
})
