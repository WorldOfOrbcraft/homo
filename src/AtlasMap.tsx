import{iceStyles,type SpatialFeature}from'./useSpatialScene'
import{mapPointGroups}from'../shared/mapPoints'
import {useCallback,useEffect,useLayoutEffect,useRef,useState} from 'react'
import {geoGraticule10} from 'd3-geo'
import {withPrecision,type LonLat,type Pixel,type QualitySettings} from '@dajiaohuang/orbcraft'
import type {GeoProjection} from 'd3-geo'
import {mapPath,prepareMapCanvas,stateCameras,type MapViewFrame} from '@dajiaohuang/orbcraft/view'
import {doubleTapZoom,dragPan,keyboardNav,mountCameraView,pinchZoom,rotateGesture,wheelZoom} from '@dajiaohuang/orbcraft/view/interact'
import {drawDispersals,drawPointBubbles,pickMapPath,pickMapPoint,projectMapPoints,type OverlayOptions} from '@dajiaohuang/orbcraft/overlays'
import {dispersalFrames,type Dispersal} from '@dajiaohuang/orbcraft/content'
import {MapPopup} from '@dajiaohuang/orbcraft/react/popup'
import {LatestFrameScheduler} from '@dajiaohuang/orbcraft/render/worker'
import {useDebouncedCallback} from '@dajiaohuang/orbcraft/react/hooks'
import {memoLast,memoWeak} from '@dajiaohuang/orbcraft/data/cache'
import {eachInSlices} from '@dajiaohuang/orbcraft/data/concurrency'
import {dispersalColor,type MapLocation} from '../shared/dispersals'
import{containsAge}from'../shared/time'
import{frameMatches,type SundaFrame}from'../shared/sundaFrame'
import type{MultiLineString,Feature,Polygon,MultiPolygon}from'geojson'
import{visibleBounds,type GeographySource}from'../shared/geography'
import{GeographyLayer,type GeographyHandle}from'./geography/GeographyLayer'
import {fromLegacyView,toLegacyView} from '@dajiaohuang/orbcraft/adapters'
import {mapTheme} from './mapTheme'
import {isExtendedProjection,mapCameraModel,projectionPrecision,zoomLimits,type Camera,type ProjectionId,type Viewport} from '../shared/map'
import{SensitivityLayer,type SensitivityRaster,type SensitivityHandle}from'./geography/SensitivityLayer'
const grid=geoGraticule10(),sphere={type:'Sphere'} as const
// The basemap's colours and the point bubbles: the site's theme (src/mapTheme.ts, over Orbcraft's darkScientific).
const T=mapTheme
// The entries a bubble gathers (Orbcraft 0.25's groupMapPoints members), named in its hover label: the distinct entry
// names before each record's ' · place · note', the first three, then how many more.
function gathered(members:readonly {label:string}[]){
  const names=[...new Set(members.map(member=>member.label.split(' · ')[0]))]
  return names.length?'：'+names.slice(0,3).join('、')+(names.length>3?' 等 '+names.length+' 个条目':''):''
}
const tooltipOptions:OverlayOptions={offset:[12,-35],padding:8}
export const surveyColor='#f4a7dc'
interface MapHover {anchor:Pixel;viewport:Viewport;label:string}
interface CoastRequest {source:GeographySource;key:string;view:Camera;size:Viewport;projection:ProjectionId}
export type PoliticalFeature=Feature<Polygon|MultiPolygon,{entityId:string;name:string;boundaryType:'control'|'claim'|'vassal'|'reconstruction';description:string}>
const politicalStyles = {
  control: {fill:'#e0a35155',stroke:'#e0a351',dash:[]},
  claim: {fill:'#d46d7655',stroke:'#d46d76',dash:[5,4]},
  vassal: {fill:'#8e8cdb55',stroke:'#aaa8ee',dash:[2,3]},
  reconstruction: {fill:'#52bebd3d',stroke:'#72d5d2',dash:[8,4,2,4]},
}
// Political paths through Orbcraft's drawRegions (src/politicalRegions.ts), loaded with the basemap module; until then, and
// in the case below, the polities are drawn directly, which gives the same pixels.
let politicalPaths:typeof import('./politicalRegions').politicalPaths|null=null
// Orbcraft's viewGeometry, also loaded with the basemap module: for the projection of a frame as it stands, the part of the
// graticule, land and border mesh that d3 draws anything of, with the same path command for command (until it arrives,
// and for the sphere, the whole object goes to d3, which gives the same picture).
let viewGeometry:typeof import('./geography/basemap').viewGeometry|null=null
type Drawable=Parameters<ReturnType<typeof mapPath>>[0]
// Below this zoom a moving camera shows (nearly) the whole map, nothing is left out, and recording every polity into a new
// Path2D each frame costs more than drawing it straight onto the canvas. Drag frames' polities at 1500 CE on the 4×-slowed
// mobile profile, Mercator and orthographic, drawRegions against drawing directly: 48 and 68 ms against 46 and 66 at zoom
// 2.2, 48 and 61 against 49 and 64 at zoom 3, 43 and 47 against 47 and 68 at zoom 3.6 (docs/performance.md, fourth round).
const politicalDirectBelowZoom=3
interface Props {quality:QualitySettings;paleoTerrainEnabled?:boolean;spatial:SpatialFeature[];paleoRaster?:SensitivityRaster;paleoBand?:MultiPolygon;paleoBandFrame?:SundaFrame;paleoCoast?:MultiLineString;locations:MapLocation[];modernSurveyLocations:MapLocation[];dispersals:Dispersal[];political:PoliticalFeature[];age:number;selected:string|null;view:Camera;projectionId:ProjectionId;onViewChange:(view:Camera)=>void;onMapSize:(width:number,height:number)=>void;onSelect:(id:string)=>void;sources:GeographySource[];terrainEnabled:boolean;coastEnabled:boolean;detailEnabled:boolean;onGeographyStatus:(status:string)=>void
  /** Drawn over the point bubbles (the map tools: measured line, imported points, scale bar, graticule labels). */
  overlay?:(ctx:CanvasRenderingContext2D,projection:GeoProjection,viewport:Viewport)=>void
  /** While set, a click on the map gives its position here (a point bubble's own position when one is hit) instead of selecting. */
  onMapPoint?:(point:LonLat)=>void}
export function AtlasMap(props:Props){
  const host=useRef<HTMLDivElement>(null),base=useRef<HTMLCanvasElement>(null),points=useRef<HTMLCanvasElement>(null)
  const latest=useRef(props),api=useRef<(ReturnType<typeof mountCameraView>&{setCamera:(camera:ReturnType<typeof fromLegacyView>)=>void;drawPoints:()=>void})|null>(null)
  const sensitivity=useRef<SensitivityHandle>(null)
  const geography=useRef<GeographyHandle>(null),terrainReady=useRef(false),coasts=useRef<MultiLineString[]>([])
  const coastFrames=useRef<LatestFrameScheduler<CoastRequest,{shapes:MultiLineString[];vertices:number}>|null>(null)
  const basemap=useRef<typeof import('./geography/basemap').basemap|null>(null)
  const [hover,setHover]=useState<MapHover|null>(null)
  useLayoutEffect(()=>{latest.current=props},[props])
  useLayoutEffect(()=>{api.current?.drawPoints()},[props.locations,props.modernSurveyLocations,props.dispersals,props.age,props.selected,props.overlay])
  useLayoutEffect(()=>{api.current?.invalidate()},[props.spatial,props.political,props.paleoCoast,props.paleoBand,props.paleoBandFrame,props.quality])
  useLayoutEffect(()=>{api.current?.setCamera(fromLegacyView(props.view))},[props.view,props.projectionId])
  useEffect(()=>{const canvas=base.current;if(!canvas)return;if(props.onMapPoint)canvas.dataset.measuring='true';else delete canvas.dataset.measuring},[props.onMapPoint])
  useEffect(()=>{let live=true;void import('./geography/basemap').then(module=>{if(live){basemap.current=module.basemap;politicalPaths=module.politicalPaths;viewGeometry=module.viewGeometry;api.current?.invalidate()}});return()=>{live=false}},[])
  // An extended projection (shared/map.ts) needs the worker variant that registers it; the default one carries none.
  const extendedProjection=isExtendedProjection(props.projectionId)
  useEffect(()=>{const worker=extendedProjection?new Worker(new URL('./workers/coastExtended.worker.ts',import.meta.url),{type:'module'}):new Worker(new URL('./workers/coast.worker.ts',import.meta.url),{type:'module'})
    // The worker serves WorkerRpc requests. A newer request is sent at once; the superseded one is aborted right after it, so tile loads both need keep running.
    // A request identical to the newest accepted one is not posted again unless it failed.
    const frames=new LatestFrameScheduler<CoastRequest,{shapes:MultiLineString[];vertices:number}>({preempt:true,abortAfterSend:true,abortOnCancel:true,abort:id=>worker.postMessage({id,cancel:true}),
      same:(a,b)=>a.source===b.source&&a.key===b.key,
      send:(id,{source,view,size,projection})=>{worker.postMessage({id,source,bounds:visibleBounds(view,projection,size),view,size,projection})},
      present:result=>{coasts.current=result.shapes;if(base.current)base.current.dataset.coastVertices=String(result.vertices);api.current?.invalidate()}})
    coastFrames.current=frames
    // A failure is reported only while it belongs to the current, uncancelled request.
    worker.onmessage=event=>{const{id,data,error}=event.data;if(error===undefined)return frames.complete(id,data);if(frames.fail(id))latest.current.onGeographyStatus('海岸线细节暂不可用')}
    return()=>{worker.terminate();frames.dispose();coastFrames.current=null}
  },[extendedProjection])
  // Rapid camera commits coalesce into one trailing request.
  const requestCoast=useDebouncedCallback((request:CoastRequest)=>coastFrames.current?.request(request),180)
  useEffect(()=>{
    const source=props.sources.find(s=>s.data.type==='gshhg');if(!source||!props.coastEnabled){requestCoast.cancel();coastFrames.current?.cancel();coasts.current=[];api.current?.invalidate();return}
    const element=host.current!,size={width:element.clientWidth,height:element.clientHeight},view=props.view,projection=props.projectionId,key=JSON.stringify([view,projection,size])
    requestCoast({source,key,view,size,projection})
    return()=>requestCoast.cancel()
  },[props.view,props.projectionId,props.sources,props.coastEnabled,requestCoast])
  useEffect(()=>{api.current?.invalidate()},[props.terrainEnabled,props.coastEnabled])
  useEffect(()=>{
    const canvas=base.current!,overlay=points.current!,container=host.current!
    let frame:MapViewFrame|undefined,interacting=false,width=0,height=0
    let spatialHits:{path:Path2D;line:boolean;id:string;label:string}[]|null=[],viewKey='',hitKey=''
    // One hit path per geometry object, rebuilt when the hit key changes; entries go away with their geometry.
    const spatialPath=memoWeak((geometry:SpatialFeature['geometry'],_hitKey:string,hitPath:ReturnType<typeof mapPath>)=>{const svg=hitPath(geometry);return svg?new Path2D(svg):null},(previous,next)=>previous[0]===next[0])
    // The projected outlines of the view-only underlay (globe, graticule, land and borders), kept as Path2D objects for one
    // view. d3 writes the same moveTo/lineTo calls into a Path2D as into the canvas, so filling and stroking them draws the same
    // pixels, while a redraw of an unmoved view (a timeline step, a new layer) skips projecting the basemap again.
    let underlay:{key:string;sphere:Path2D;grid:Path2D;land?:Path2D;borders?:Path2D}|null=null
    // Whether land outlines have been drawn yet, and the sliced projection of the first ones. Countries are streamed one by
    // one into one Path2D for land and the border mesh line by line into one for borders: d3 clips every polygon and line on
    // its own, so the paths hold the same commands as projecting the collections whole, and the picture is the same.
    let landShown=false,landBuild:AbortController|null=null
    // The border lines are wrapped once, so that viewGeometry keeps what it learns of each per line across views.
    const borderLines=memoWeak((borders:NonNullable<typeof basemap.current>['borders'])=>borders.coordinates.map(line=>({type:'LineString',coordinates:line}) as Drawable))
    function buildLandInSlices(view:MapViewFrame,key:string,land:NonNullable<typeof basemap.current>,needed:(object:Drawable)=>Drawable|null){
      const build=landBuild=new AbortController(),landPath=new Path2D(),borderPath=new Path2D()
      const into=(target:Path2D)=>mapPath(view,target as unknown as CanvasRenderingContext2D)
      const units:[Path2D,Drawable][]=[...land.land.features.map(feature=>[landPath,feature] as [Path2D,typeof feature]),...borderLines(land.borders).map(line=>[borderPath,line] as [Path2D,typeof line])]
      void eachInSlices(units,([target,object])=>{if(underlay?.key!==key)build.abort();else{const left=needed(object);if(left)into(target)(left)}},{signal:build.signal}).then(()=>{
        if(landBuild!==build||underlay?.key!==key)return
        landBuild=null;underlay={...underlay,land:landPath,borders:borderPath};api.current?.invalidate()
      },()=>{})
    }
    let pointGroups:ReturnType<typeof mapPointGroups>=[]
    let surveyGroups:ReturnType<typeof mapPointGroups>=[]
    // Keyed by the locations and the view key only; the projection, zoom and selection are fixed by those two.
    const groupPoints=memoLast((locations:MapLocation[],_viewKey:string,current:MapViewFrame,selected:string|null)=>mapPointGroups(projectMapPoints(current.projection,locations),current.camera.zoom,selected),
      (previous,next)=>previous[0]===next[0]&&previous[1]===next[1])
    const routeFrames=memoLast((dispersals:Dispersal[],age:number)=>dispersalFrames(dispersals,age).filter(frame=>containsAge(frame.leg.time,age)))
    function drawPoints(){
      if(!frame)return
      const ctx=prepareMapCanvas(overlay,frame),p=latest.current
      drawDispersals(ctx,frame.projection,routeFrames(p.dispersals,p.age),{
        color:()=>dispersalColor,selected:p.selected,pixelsPerKm:frame.projection.scale()/6371,showRemainder:true,
      })
      pointGroups=groupPoints(p.locations,viewKey,frame,p.selected)
      drawPointBubbles(ctx,pointGroups,{selected:p.selected,theme:mapTheme})
      surveyGroups=mapPointGroups(projectMapPoints(frame.projection,p.modernSurveyLocations),frame.camera.zoom,p.selected)
      drawPointBubbles(ctx,surveyGroups,{selected:p.selected,radius:6,selectedRadius:8,clusterRadius:9,fill:surveyColor,stroke:'#fff0fa',countColor:'#231421',font:'10px sans-serif'})
      p.overlay?.(ctx,frame.projection,frame.viewport)
    }
    function buildHits(next:MapViewFrame){
      const hitPath=mapPath(next),hits:NonNullable<typeof spatialHits>=[]
      for(const feature of latest.current.spatial){const line=feature.geometry.type==='LineString'||feature.geometry.type==='MultiLineString';const path=spatialPath(feature.geometry,hitKey,hitPath);if(path)hits.push({path,line,id:feature.properties.entityId,label:feature.properties.name+' · '+feature.properties.description})}
      return hits
    }
    function draw(next:MapViewFrame){
      const {viewport:size,projection,pixelRatio,interacting}=next
      if(size.width<2||size.height<2)return
      frame=next
      const reduced=interacting&&latest.current.quality.adaptiveResolution
      const kind=latest.current.projectionId
      const nextWidth=Math.round(size.width),nextHeight=Math.round(size.height)
      if(nextWidth!==width||nextHeight!==height){
        width=nextWidth;height=nextHeight
        latest.current.onMapSize(width,height)
        setHover(previous=>previous?{...previous,viewport:size}:null)
      }
      const ctx=prepareMapCanvas(canvas,next),path=mapPath(next,ctx)
      // Made for the projection as the frame gives it; the underlay below is drawn in that state, and nothing else uses it.
      const viewed=viewGeometry?.(projection) as ((object:Drawable)=>Drawable|null)|undefined,needed=(object:Drawable)=>viewed?viewed(object):object
      const draws=(object:Drawable)=>{const left=needed(object);if(left)path(left)}
      const camera=toLegacyView(next.camera)
      const terrainFrame={camera,projection:kind,size,pixelRatio,scale:projection.scale()}
      geography.current?.draw(terrainFrame)
      sensitivity.current?.draw(terrainFrame)
      const raster=latest.current.terrainEnabled&&terrainReady.current,land=basemap.current
      if(!raster){ctx.fillStyle=T.background;ctx.fillRect(0,0,size.width,size.height)}
      if(interacting){
        // A moving camera changes every frame, and building fresh Path2D objects costs more than drawing directly.
        underlay=null
        ctx.beginPath();path(sphere);if(!raster){ctx.fillStyle=T.ocean;ctx.fill()}ctx.strokeStyle=T.sphere.stroke;ctx.lineWidth=T.sphere.width;ctx.stroke()
        ctx.beginPath();draws(grid);ctx.strokeStyle=T.graticule.stroke;ctx.lineWidth=T.graticule.width;ctx.stroke()
        if(!raster&&land){ctx.beginPath();draws(land.land);ctx.fillStyle=T.region.land;ctx.fill();ctx.strokeStyle=T.region.stroke.stroke;ctx.lineWidth=T.region.stroke.width;ctx.stroke()}
        if(land){ctx.beginPath();draws(land.borders);ctx.strokeStyle=T.region.group.stroke;ctx.lineWidth=T.region.group.width;ctx.stroke();landShown=true}
      }else{
        const underlayKey=[kind,next.camera.longitude,next.camera.latitude,next.camera.zoom,size.width,size.height,projection.precision(),land?'basemap':''].join()
        let shapes=underlay
        if(shapes?.key!==underlayKey){
          const record=(object:Drawable|null)=>{const target=new Path2D();if(object)mapPath(next,target as unknown as CanvasRenderingContext2D)(object);return target}
          landBuild?.abort();landBuild=null
          // Until land has been on screen once (the basemap module has just arrived), its outlines are projected in time
          // slices while the picture without land stays up, instead of in one long task; then the view is drawn again.
          const sliced=land&&!landShown
          underlay=shapes={key:underlayKey,sphere:record(sphere),grid:record(needed(grid)),land:land&&!sliced?record(needed(land.land)):undefined,borders:land&&!sliced?record(needed(land.borders)):undefined}
          if(land&&sliced)buildLandInSlices(next,underlayKey,land,needed)
        }
        if(!raster){ctx.fillStyle=T.ocean;ctx.fill(shapes.sphere)}ctx.strokeStyle=T.sphere.stroke;ctx.lineWidth=T.sphere.width;ctx.stroke(shapes.sphere)
        ctx.strokeStyle=T.graticule.stroke;ctx.lineWidth=T.graticule.width;ctx.stroke(shapes.grid)
        if(!raster&&shapes.land){ctx.fillStyle=T.region.land;ctx.fill(shapes.land);ctx.strokeStyle=T.region.stroke.stroke;ctx.lineWidth=T.region.stroke.width;ctx.stroke(shapes.land)}
        if(shapes.borders){ctx.strokeStyle=T.region.group.stroke;ctx.lineWidth=T.region.group.width;ctx.stroke(shapes.borders);landShown=true}
      }
      const precision=projection.precision()
      // The political regions are resampled coarsely while the map is reduced (withPrecision puts the precision back, also if drawing throws).
      const drawPolitical=()=>{
        const features=latest.current.political
        if(features.length&&politicalPaths&&!(interacting&&next.camera.zoom<politicalDirectBelowZoom)){
          // Orbcraft builds the paths (or reuses those of this view) and draws nothing itself; each polity is then filled and
          // outlined as below, in the same order, so the pixels are the same and overlapping polities stack as they did.
          const shapes=politicalPaths(ctx,projection,features)
          for(let i=0;i<shapes.length;i++){
            const style=politicalStyles[features[i].properties.boundaryType],shape=shapes[i]
            ctx.fillStyle=style.fill
            ctx.fill(shape)
            if(interacting)continue
            ctx.strokeStyle=style.stroke
            ctx.setLineDash(style.dash)
            ctx.stroke(shape)
            ctx.setLineDash([])
          }
        }else for(const feature of features){
          const style=politicalStyles[feature.properties.boundaryType]
          ctx.beginPath()
          path(feature.geometry)
          ctx.fillStyle=style.fill
          ctx.fill()
          if(interacting)continue
          ctx.strokeStyle=style.stroke
          ctx.setLineDash(style.dash)
          ctx.stroke()
          ctx.setLineDash([])
        }
      }
      if(reduced)withPrecision(projection,2,drawPolitical);else drawPolitical()
      // Hit paths follow the camera and only serve picking and hover, so frames drawn while interacting leave them to the first hit test or settled frame; redraws of an unchanged view reuse them.
      viewKey=[kind,next.camera.longitude,next.camera.latitude,next.camera.zoom,size.width,size.height].join(',');hitKey=viewKey+','+precision
      spatialHits=interacting?null:buildHits(next)
      for(const feature of latest.current.spatial){
        const line=feature.geometry.type==='LineString'||feature.geometry.type==='MultiLineString'
        const ice=feature.properties.role==='ice-extent-area'?iceStyles[feature.properties.iceScenario??'optimal']:null
        const activity=feature.properties.role==='model-activity-area'
        ctx.beginPath();path(feature.geometry)
        ctx.strokeStyle=ice?ice.color:activity?'#efaa69':line?'#f2cf83':'#93a9e0'
        ctx.lineWidth=latest.current.selected===feature.properties.entityId?3:1.5
        if(!line){ctx.fillStyle=ice?ice.fill:activity?'#efaa6955':'#93a9e025';ctx.fill()}
        ctx.setLineDash(line?[6,4]:[]);ctx.stroke();ctx.setLineDash([])
      }
      // LOD is measured in projected pixels. Draw its chords directly rather
      // than introducing new great-circle bows between the retained samples. Since Orbcraft 0.14.4 viewGeometry reads the
      // clip rectangle at precision(0) on the globe and on Mercator maps, so it is made in that state and the coasts are
      // drawn in it: d3 is given only the stretches it draws anything of, with the same path (docs/performance.md, sixth round).
      // Orbcraft decides when a line goes to d3 whole: from 55% of the sphere on every view (0.15.3), and from 40% on the
      // first view of a fresh coast array, which it prepares in idle time for the views after (0.15.4). That replaced the
      // site's own Mercator exception (whole where the canvas covers half the map's square): on the 4×-slowed phone at zoom
      // 1.6 the first frame now costs what drawing whole costs and drag frames are 0.5 ms faster (docs/performance.md,
      // eleventh round).
      // The paleo coast is drawn unresampled; so is the band before it when the coasts were drawn (they leave the projection at 0).
      const drawBand=()=>{
        if(latest.current.paleoBand){ctx.beginPath();path(latest.current.paleoBand);ctx.fillStyle='#ffb45435';ctx.fill()}
        const bandFrame=latest.current.paleoBandFrame
        const matchingFrame=frameMatches(bandFrame,camera,kind,size)
        if(matchingFrame)ctx.drawImage(bandFrame.image,0,0,size.width,size.height)
      }
      const drawPaleoCoast=()=>{
        if(latest.current.paleoCoast)withPrecision(projection,0,()=>{ctx.beginPath();path(latest.current.paleoCoast!);ctx.strokeStyle='#ffb454';ctx.lineWidth=1.5;ctx.stroke()})
      }
      if(latest.current.coastEnabled){
        withPrecision(projection,0,()=>{
          const coastViewed=viewGeometry?.(projection) as ((object:Drawable)=>Drawable|null)|undefined
          ctx.beginPath()
          for(const shape of coasts.current){const left=coastViewed?coastViewed(shape):shape;if(left)path(left)}
          ctx.strokeStyle='#c8dcc280';ctx.lineWidth=.75;ctx.stroke()
          drawBand()
          drawPaleoCoast()
        })
      }else{drawBand();drawPaleoCoast()}
      drawPoints()
    }
    const hit=(x:number,y:number)=>{
      const group=pickMapPoint(surveyGroups,[x,y],12)??pickMapPoint(pointGroups,[x,y],12)
      if(group){
        const {point,count,members}=group
        return {...point,count,label:count>1?count+' 个地点记录'+gathered(members)+' · 点击放大':point.label}
      }
      if(!spatialHits)spatialHits=frame?buildHits(frame):[]
      const feature=pickMapPath(canvas.getContext('2d')!,spatialHits,[x,y])
      return feature?{x,y,id:feature.id,label:feature.label,count:1}:undefined
    }
    // The map's state as before (projection, limits and the settle delays read at every event), driven by Orbcraft's camera
    // view with the gestures listed here: drag, pinch, wheel and keys as mountMapView gave them, plus a double tap (or
    // double click) that zooms in one level about the pointer (Shift: out), and inertia after a flick, which
    // prefers-reduced-motion turns off; the map turns (rotateGesture, the view's bearing). A tap still picks (tapPick, added for onPick/onHover after these gestures).
    const state=()=>{
      const {view,projectionId,quality}=latest.current
      return {camera:fromLegacyView(view),projection:projectionId,cameras:mapCameraModel(projectionId),zoomLimits,refineDelayMs:quality.refineDelayMs}
    }
    const doubleTap=doubleTapZoom({step:1})
    const view=mountCameraView(container,{
      input:canvas,
      model:stateCameras(state),
      camera:state().camera,
      gestures:[
        // Two fingers that twist, or Alt + drag, turn the map about the middle; Shift + ←/→ turn it, Shift + ↑ north up.
        rotateGesture(),
        dragPan(),pinchZoom(),
        wheelZoom({sensitivity:.002,pinchSensitivity:.01,maxDelta:240,get settleMs(){return state().refineDelayMs}}),
        keyboardNav({zoomStep:.5,home:()=>({longitude:0,latitude:0,zoom:2}),get settleMs(){return state().refineDelayMs??120}}),
        // Not while the measuring tool takes clicks: two quick clicks there are two points of the line.
        {...doubleTap,up:(event,context)=>latest.current.onMapPoint?undefined:doubleTap.up?.(event,context)},
      ],
      pick:{travelLimit:4},
      pixelRatio:()=>{const quality=latest.current.quality;return interacting&&quality.adaptiveResolution?1:quality.pixelRatio},
      get precision(){return projectionPrecision(latest.current.projectionId)},
      render:draw,
      onCameraCommit:camera=>latest.current.onViewChange(toLegacyView(camera)),
      onInteractionChange:active=>{
        interacting=active
        canvas.dataset.interacting=String(active)
        if(active)setHover(null)
      },
      onPick:([x,y])=>{
        const measure=latest.current.onMapPoint
        if(measure){
          const group=pickMapPoint(surveyGroups,[x,y],12)??pickMapPoint(pointGroups,[x,y],12)
          const position=(group?.count===1?group.point.position:undefined)??frame?.projection.invert?.([x,y])
          if(position&&position.every(Number.isFinite))measure([position[0],position[1]])
          return
        }
        const point=hit(x,y)
        if(!point)return
        if(point.count===1){latest.current.onSelect(point.id);return}
        const location=frame?.projection.invert?.([point.x,point.y])
        if(location&&frame){
          const [longitude,latitude]=location
          view.controller.jumpTo({longitude,latitude,zoom:frame.camera.zoom+1,bearing:frame.camera.bearing},'api')
        }
      },
      onHover:pixel=>{
        const point=pixel&&hit(...pixel)
        if(!point||!frame){setHover(null);return}
        const {x,y,label}=point,viewport=frame.viewport
        setHover(previous=>previous?.label===label&&previous.anchor[0]===x&&previous.anchor[1]===y
          ? previous : {anchor:[x,y],viewport,label})
      },
    })
    const setCamera=(camera:ReturnType<typeof fromLegacyView>)=>view.controller.jumpTo(camera,'api')
    api.current={...view,setCamera,drawPoints}
    return()=>{landBuild?.abort();view.dispose();api.current=null}
  },[])
  const onReady=useCallback((ready:boolean)=>{terrainReady.current=ready;api.current?.invalidate()},[])
  return <div ref={host} className="world-map"><GeographyLayer ref={geography} age={props.paleoTerrainEnabled?props.age:undefined} view={props.view} projection={props.projectionId} sources={props.sources} enabled={props.terrainEnabled} detail={props.detailEnabled} onReady={onReady} onStatus={props.onGeographyStatus}/><canvas ref={base} className="map-canvas" tabIndex={0} role="application" aria-label="世界地图：拖动平移，双指或滚轮缩放，双指扭转或 Alt 加拖动旋转；方向键移动，加减号缩放，Shift 加左右键旋转，Shift 加上键正北朝上，Home 复位"/><SensitivityLayer ref={sensitivity} raster={props.paleoRaster}/><canvas ref={points} className="map-points" aria-hidden="true"/>{hover&&<MapPopup className="map-tooltip" anchor={hover.anchor} viewport={hover.viewport} options={tooltipOptions}>{hover.label}</MapPopup>}</div>
}
