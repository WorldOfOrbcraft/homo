import {
  createProjection as projectCamera, normalizeCamera as normalize,
  panCamera as pan, zoomCamera as zoomAt, type ProjectionId as OrbcraftProjectionId,
} from '@dajiaohuang/orbcraft'
import {fromLegacyView,toLegacyView,type LegacyMapView} from '@dajiaohuang/orbcraft/adapters'
import type {Viewport} from '@dajiaohuang/orbcraft'

export type ProjectionId=Extract<OrbcraftProjectionId,'equal-earth'|'mercator'|'orthographic'>
export type Camera=LegacyMapView
export type {Viewport}

export const zoomLimits={min:1,max:14}

export function normalizeCamera(camera:Camera,kind:ProjectionId):Camera{
  return toLegacyView(normalize(fromLegacyView(camera),kind,zoomLimits))
}

export function createProjection(kind:ProjectionId,camera:Camera,size:Viewport){
  return projectCamera(kind,normalize(fromLegacyView(camera),kind,zoomLimits),size)
    .precision(kind==='orthographic'?.3:.7)
}

export function panCamera(camera:Camera,kind:ProjectionId,size:Viewport,dx:number,dy:number):Camera{
  return toLegacyView(pan(fromLegacyView(camera),kind,size,dx,dy,zoomLimits))
}

export function zoomCamera(camera:Camera,kind:ProjectionId,size:Viewport,zoom:number,anchor:[number,number]):Camera{
  return toLegacyView(zoomAt(fromLegacyView(camera),kind,size,zoom,anchor,zoomLimits))
}
