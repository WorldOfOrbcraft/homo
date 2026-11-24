import {geoEqualEarth,geoMercator,geoOrthographic,type GeoProjection} from 'd3-geo'
export type ProjectionId='equal-earth'|'mercator'|'orthographic'
export interface Camera {center:[number,number];zoom:number}
export interface Viewport {width:number;height:number}
export function normalizeCamera(camera:Camera,kind:ProjectionId):Camera{
  const cap=kind==='mercator'?85.05112878:90
  return {center:[Math.max(-cap,Math.min(cap,camera.center[0])),((camera.center[1]+180)%360+360)%360-180],zoom:Math.max(1,Math.min(14,camera.zoom))}
}
export function createProjection(kind:ProjectionId,camera:Camera,size:Viewport):GeoProjection{
  const {center:[lat,lon],zoom}=normalizeCamera(camera,kind),worldWidth=256*2**zoom
  if(kind==='orthographic')return geoOrthographic().rotate([-lon,-lat,0]).scale(worldWidth/Math.PI).translate([size.width/2,size.height/2]).clipAngle(90).precision(.3).clipExtent([[0,0],[size.width,size.height]])
  const projection=kind==='equal-earth'?geoEqualEarth():geoMercator()
  return projection.rotate(kind==='equal-earth'?[-lon,-lat,0]:[-lon,0,0]).center(kind==='equal-earth'?[0,0]:[0,lat])
    .scale(worldWidth/(kind==='equal-earth'?5.413259967393:2*Math.PI)).translate([size.width/2,size.height/2]).precision(.7).clipExtent([[0,0],[size.width,size.height]])
}
export function panCamera(camera:Camera,kind:ProjectionId,size:Viewport,dx:number,dy:number):Camera{
  let next=camera
  const steps=Math.max(1,Math.ceil(Math.hypot(dx,dy)/24))
  for(let i=0;i<steps;i++){
    const point=createProjection(kind,next,size).invert?.([size.width/2-dx/steps,size.height/2-dy/steps])
    if(point?.every(Number.isFinite))next=normalizeCamera({...next,center:[point[1],point[0]]},kind)
  }
  return next
}
export function zoomCamera(camera:Camera,kind:ProjectionId,size:Viewport,zoom:number,anchor:[number,number]):Camera{
  const projection=createProjection(kind,camera,size),point=projection.invert?.(anchor)
  let next=normalizeCamera({...camera,zoom},kind)
  if(!point||!point.every(Number.isFinite)||Math.abs(point[1])>90)return next
  const roundTrip=projection(point)
  if(!roundTrip||Math.hypot(roundTrip[0]-anchor[0],roundTrip[1]-anchor[1])>.1)return next
  for(let i=0;i<6;i++){
    const pixel=createProjection(kind,next,size)(point)
    if(!pixel)break
    const dx=anchor[0]-pixel[0],dy=anchor[1]-pixel[1]
    if(Math.hypot(dx,dy)<.1)break
    next=panCamera(next,kind,size,dx,dy)
  }
  return next
}
