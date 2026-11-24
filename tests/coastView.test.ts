import{test}from'node:test'
import assert from'node:assert/strict'
import{coastView}from'../shared/coastView'
import{createProjection}from'../shared/map'
test('regional locate fits mobile bounds including the date-line shelf',()=>{
 for(const kind of['equal-earth','mercator']as const)for(const bbox of[[160,52,210,77],[92,-13,123,17]]){
  const size={width:390,height:650},view=coastView(bbox,size,kind)!;assert.ok(view.center[1]>=-180&&view.center[1]<=180)
  const p=createProjection(kind,view,size)
  for(const lon of[bbox[0],bbox[2]])for(const lat of[bbox[1],bbox[3]]){const point=p([lon,lat])!;assert.ok(point[0]>=0&&point[0]<=size.width);assert.ok(point[1]>=0&&point[1]<=size.height)}
 }
 assert.equal(coastView([1,2,0,3],{width:390,height:650},'equal-earth'),null)
})
