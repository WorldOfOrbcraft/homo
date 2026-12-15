import {
  matchZoom, normalizeCamera as normalize, registeredProjections,
  type ProjectionId as OrbcraftProjectionId,
} from '@dajiaohuang/orbcraft'
import {fromLegacyView,toLegacyView,type LegacyMapView} from '@dajiaohuang/orbcraft/adapters'
import {mapCameras,rotatingCameras,type CameraModel} from '@dajiaohuang/orbcraft/view/interact'
import type {Camera as OrbcraftCamera,Viewport} from '@dajiaohuang/orbcraft'

// The projections the site offers. The first four are in Orbcraft's core registry; the other three come from their
// own @dajiaohuang/orbcraft/projections/<id> entries, which the page loads (src/projectionLoader.ts) one by one when
// first asked for, and which the coastline workers' extended variants import (src/workers/*Extended.worker.ts). Each has an
// inverse in the terrain shader (src/geography/TerrainRenderer.ts).
const coreIds=['equal-earth','natural-earth','mercator','orthographic'] as const
export const extendedIds=['mollweide','azimuthal-equal-area','azimuthal-equidistant'] as const
export type ProjectionId=Extract<OrbcraftProjectionId,typeof coreIds[number]|typeof extendedIds[number]>
export type ExtendedProjectionId=typeof extendedIds[number]
/** The site's view: centre as [latitude, longitude], zoom, and the map's turn in degrees clockwise from north (absent: north up). */
export type Camera=LegacyMapView&{bearing?:number}
/** The site's view as an Orbcraft camera and back. Orbcraft's legacy adapters carry no bearing, so it is copied here. */
export function toCamera(view:Camera):OrbcraftCamera{
  const camera=fromLegacyView(view)
  return view.bearing?{...camera,bearing:view.bearing}:camera
}
export function toView(camera:OrbcraftCamera):Camera{
  const view:Camera=toLegacyView(camera)
  return camera.bearing?{...view,bearing:camera.bearing}:view
}
export type {Viewport}

/** The choices of the settings panel, grouped by what the projection keeps; `short` is the status-bar text. */
export const projectionChoices:{group:string;options:{id:ProjectionId;label:string;short:string}[]}[]=[
  {group:'等积（面积比例正确）',options:[
    {id:'equal-earth',label:'Equal Earth · 等积地球（默认）',short:'Equal Earth'},
    {id:'mollweide',label:'Mollweide · 摩尔威德',short:'Mollweide'},
  ]},
  {group:'折中',options:[{id:'natural-earth',label:'Natural Earth · 自然地球',short:'Natural Earth'}]},
  {group:'等角',options:[{id:'mercator',label:'Mercator · 墨卡托',short:'Mercator'}]},
  {group:'方位（以视图中心为心）',options:[
    {id:'orthographic',label:'球形 · 正射投影',short:'球形 · Orthographic'},
    {id:'azimuthal-equal-area',label:'兰伯特方位等积',short:'兰伯特方位等积'},
    {id:'azimuthal-equidistant',label:'方位等距 · 离中心的球面距离成比例',short:'方位等距'},
  ]},
]
const allIds:readonly string[]=[...coreIds,...extendedIds]
export const isProjectionId=(value:unknown):value is ProjectionId=>typeof value==='string'&&allIds.includes(value)
export const isExtendedProjection=(id:ProjectionId)=>(extendedIds as readonly string[]).includes(id)
export const projectionShortName=(id:ProjectionId)=>projectionChoices.flatMap(group=>group.options).find(option=>option.id===id)?.short??id

/** Whether createProjection takes the id now (the extended ones only after loadProjection, src/projectionLoader.ts). */
export const projectionReady=(id:ProjectionId)=>(registeredProjections() as string[]).includes(id)
export const zoomLimits={min:1,max:14}

export function normalizeCamera(camera:Camera,kind:ProjectionId):Camera{
  return toView({...normalize(fromLegacyView(camera),kind,zoomLimits),bearing:camera.bearing})
}

/** The camera on another projection with the scale at the view's centre kept (Orbcraft's matchZoom), within the zoom limits. */
export function switchCamera(from:ProjectionId,to:ProjectionId,camera:Camera):Camera{
  const view=fromLegacyView(camera)
  return toView({...normalize({...view,zoom:matchZoom(from,to,view)},to,zoomLimits),bearing:camera.bearing})
}

/** d3's adaptive resampling tolerance in pixels for a projection: finer on the clip circles of the globe-like ones. */
export const projectionPrecision=(kind:ProjectionId)=>kind==='orthographic'?.3:.7

// The camera models the map draws with: Orbcraft's, with the site's resampling precision, turned by the view's bearing
// (rotatingCameras: angle about the middle of the viewport, the viewport as the clip rectangle). One per projection.
const models=new Map<ProjectionId,CameraModel>()
function cameraModel(kind:ProjectionId):CameraModel{
  let model=models.get(kind)
  if(!model){
    const base=mapCameras(kind)
    models.set(kind,model=rotatingCameras({...base,project:(camera,size)=>base.project(camera,size).precision(projectionPrecision(kind))}))
  }
  return model
}
/** The camera models of the map (stateCameras' `cameras`). */
export const mapCameraModel=cameraModel

/** The projection of a view as the map draws it, turned by its bearing. */
export function createProjection(kind:ProjectionId,camera:Camera,size:Viewport){
  return cameraModel(kind).project({...normalize(fromLegacyView(camera),kind,zoomLimits),bearing:camera.bearing},size)
}
