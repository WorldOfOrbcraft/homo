import type{SpatialFeature}from'./useSpatialScene'
import{mapPointGroups,type MapPoint}from'../shared/mapPoints'
import {useCallback,useEffect,useLayoutEffect,useRef,useState} from 'react'
import {geoPath,geoGraticule10} from 'd3-geo'
import {visiblePointProjector,type QualitySettings} from '@dajiaohuang/orbcraft'
import type {Entity} from '../shared/model'
import{containsAge}from'../shared/time'
import{frameMatches,type SundaFrame}from'../shared/sundaFrame'
import type{MultiLineString,Feature,Polygon,MultiPolygon}from'geojson'
import{visibleBounds,type GeographySource}from'../shared/geography'
import{GeographyLayer,type GeographyHandle}from'./geography/GeographyLayer'
import {createProjection,normalizeCamera,panCamera,zoomCamera,type Camera,type ProjectionId} from '../shared/map'
import{SensitivityLayer,type SensitivityRaster,type SensitivityHandle}from'./geography/SensitivityLayer'
const grid=geoGraticule10()
export type PoliticalFeature=Feature<Polygon|MultiPolygon,{entityId:string;name:string;boundaryType:'control'|'claim'|'vassal'|'reconstruction';description:string}>
const politicalStyles = {
  control: {fill:'#e0a35155',stroke:'#e0a351',dash:[]},
  claim: {fill:'#d46d7655',stroke:'#d46d76',dash:[5,4]},
  vassal: {fill:'#8e8cdb55',stroke:'#aaa8ee',dash:[2,3]},
  reconstruction: {fill:'#52bebd3d',stroke:'#72d5d2',dash:[8,4,2,4]},
}
interface Props {quality:QualitySettings;paleoTerrainEnabled?:boolean;spatial:SpatialFeature[];paleoRaster?:SensitivityRaster;paleoBand?:MultiPolygon;paleoBandFrame?:SundaFrame;paleoCoast?:MultiLineString;entities:Entity[];political:PoliticalFeature[];age:number;selected:string|null;view:Camera;projectionId:ProjectionId;onViewChange:(view:Camera)=>void;onMapSize:(width:number,height:number)=>void;onSelect:(id:string)=>void;sources:GeographySource[];terrainEnabled:boolean;coastEnabled:boolean;detailEnabled:boolean;onGeographyStatus:(status:string)=>void}
export function AtlasMap(props:Props){
  const host=useRef<HTMLDivElement>(null),base=useRef<HTMLCanvasElement>(null),points=useRef<HTMLCanvasElement>(null)
  const latest=useRef(props),camera=useRef(props.view),api=useRef<{draw:()=>void;drawPoints:()=>void}|null>(null)
  const sensitivity=useRef<SensitivityHandle>(null)
  const geography=useRef<GeographyHandle>(null),terrainReady=useRef(false),coasts=useRef<MultiLineString[]>([])
  const coastWorker=useRef<Worker|null>(null),coastRequest=useRef(0)
  const basemap=useRef<typeof import('./geography/basemap').basemap|null>(null)
  const [tooltip,setTooltip]=useState<{x:number;y:number;text:string}|null>(null)
  useLayoutEffect(()=>{latest.current=props},[props])
  useLayoutEffect(()=>{api.current?.drawPoints()},[props.entities,props.age,props.selected])
  useLayoutEffect(()=>{api.current?.draw()},[props.spatial,props.political,props.paleoCoast,props.paleoBand,props.paleoBandFrame,props.quality])
  useLayoutEffect(()=>{camera.current=normalizeCamera(props.view,props.projectionId);api.current?.draw()},[props.view,props.projectionId])
  useEffect(()=>{let live=true;void import('./geography/basemap').then(module=>{if(live){basemap.current=module.basemap;api.current?.draw()}});return()=>{live=false}},[])
  useEffect(()=>{const worker=new Worker(new URL('./workers/coast.worker.ts',import.meta.url),{type:'module'});coastWorker.current=worker
    worker.onmessage=event=>{if(event.data.id!==coastRequest.current)return;if(event.data.error){latest.current.onGeographyStatus('海岸线细节暂不可用');return}coasts.current=event.data.shapes;if(base.current)base.current.dataset.coastVertices=String(event.data.vertices);api.current?.draw()}
    return()=>{worker.terminate();coastWorker.current=null}
  },[])
  useEffect(()=>{
    const id=++coastRequest.current
    const source=props.sources.find(s=>s.data.type==='gshhg');if(!source||!props.coastEnabled){coasts.current=[];api.current?.draw();return}
    const element=host.current!,size={width:element.clientWidth,height:element.clientHeight},bounds=visibleBounds(props.view,props.projectionId,size)
    coastWorker.current?.postMessage({id,source,bounds,view:props.view,size,projection:props.projectionId})
  },[props.view,props.projectionId,props.sources,props.coastEnabled])
  useEffect(()=>{api.current?.draw()},[props.terrainEnabled,props.coastEnabled])
  useEffect(()=>{
    const canvas=base.current!,overlay=points.current!,container=host.current!
    let size={width:1,height:1},frame=0,count=0,activeRatio=1,wheelTimer:ReturnType<typeof setTimeout>|undefined
    const pointers=new Map<number,{x:number;y:number}>()
    let drag:{id:number;x:number;y:number;distance:number}|null=null,pinched=false
    let pinch:{x:number;y:number;distance:number}|null=null
    let spatialHits:{path:Path2D;line:boolean;id:string;label:string}[]=[]
    let hits:{x:number;y:number;id:string;label:string;count:number}[]=[]
    const setup=(element:HTMLCanvasElement)=>{
      const ratio=activeRatio,width=Math.round(size.width*ratio),height=Math.round(size.height*ratio)
      if(element.width!==width||element.height!==height){element.width=width;element.height=height}
      const context=element.getContext('2d')!;context.setTransform(width/size.width,0,0,height/size.height,0,0);context.clearRect(0,0,size.width,size.height);return context
    }
    function drawPoints(){
      if(size.width<2)return
      const ctx=setup(overlay),p=latest.current,projection=createProjection(p.projectionId,camera.current,size)
      hits=[]
      const candidates:MapPoint[]=[]
      const projectPoint=visiblePointProjector(projection)
      for(const e of p.entities)for(const place of e.places){
        if(place.dated?!containsAge(place,p.age):p.selected!==e.id)continue
        const pixel=projectPoint([place.lon,place.lat])
        if(!pixel)continue
        const [x,y]=pixel
        candidates.push({x,y,id:e.id,label:`${e.name} · ${place.label}${place.dated?' · 材料年代窗口，非连续占据':' · 仅定位，年代未定'}`})
      }
      const groups=mapPointGroups(candidates,camera.current.zoom,p.selected)
      for(const {point,count}of groups){const{x,y,id,label}=point
        ctx.beginPath();ctx.arc(x,y,p.selected===id?8:count>1?9:5,0,Math.PI*2);ctx.fillStyle='#6ddab1';ctx.fill();ctx.strokeStyle='#d5f7e8';ctx.lineWidth=1;ctx.stroke()
        if(count>1){ctx.fillStyle='#071c18';ctx.font='10px sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(String(count),x,y)}
        hits.push({x,y,id,count,label:count>1?count+' 个地点记录 · 点击放大':label})
      }
      overlay.dataset.recordCount=String(candidates.length)
      overlay.dataset.age=String(p.age);overlay.dataset.pointCount=String(hits.length)
    }
    function draw(){
      if(size.width<2)return
      const interacting=pointers.size>0||wheelTimer!==undefined
      const {quality}=latest.current
      const reduced=interacting&&quality.adaptiveResolution
      activeRatio=Math.min(devicePixelRatio||1,reduced?1:quality.pixelRatio)
      const kind=latest.current.projectionId
      const started=performance.now(),ctx=setup(canvas),projection=createProjection(kind,camera.current,size),path=geoPath(projection,ctx)
      const terrainFrame={camera:camera.current,projection:kind,size,pixelRatio:activeRatio,scale:projection.scale()}
      geography.current?.draw(terrainFrame)
      sensitivity.current?.draw(terrainFrame)
      const raster=latest.current.terrainEnabled&&terrainReady.current
      if(!raster){ctx.fillStyle='#081115';ctx.fillRect(0,0,size.width,size.height)}
      ctx.beginPath();path({type:'Sphere'});if(!raster){ctx.fillStyle='#0c2129';ctx.fill()}ctx.strokeStyle='#28434b';ctx.lineWidth=1;ctx.stroke()
      ctx.beginPath();path(grid);ctx.strokeStyle='#28414b';ctx.lineWidth=.5;ctx.stroke()
      if(!raster&&basemap.current){ctx.beginPath();path(basemap.current.land);ctx.fillStyle='#1a3c3d';ctx.fill();ctx.strokeStyle='#3a6260';ctx.lineWidth=.65;ctx.stroke()}
      if(basemap.current){ctx.beginPath();path(basemap.current.borders);ctx.strokeStyle='#294a4b';ctx.lineWidth=.4;ctx.stroke()}
      const precision=projection.precision()
      if(reduced)projection.precision(2)
      for(const feature of latest.current.political){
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
      if(reduced)projection.precision(precision)
      spatialHits=[]
      for(const feature of latest.current.spatial){const line=feature.geometry.type==='LineString'||feature.geometry.type==='MultiLineString';ctx.beginPath();path(feature.geometry);ctx.strokeStyle=line?'#f2cf83':'#93a9e0';ctx.lineWidth=latest.current.selected===feature.properties.entityId?3:1.5;if(!line){ctx.fillStyle='#93a9e025';ctx.fill()}ctx.setLineDash(line?[6,4]:[]);ctx.stroke();ctx.setLineDash([]);const svg=geoPath(projection)(feature.geometry);if(svg)spatialHits.push({path:new Path2D(svg),line,id:feature.properties.entityId,label:feature.properties.name+' · '+feature.properties.description})}
      canvas.dataset.spatialFeatures=String(latest.current.spatial.length)
      // LOD is measured in projected pixels. Draw its chords directly rather
      // than introducing new great-circle bows between the retained samples.
      if(latest.current.coastEnabled){projection.precision(0);ctx.beginPath();for(const shape of coasts.current)path(shape);ctx.strokeStyle='#c8dcc280';ctx.lineWidth=.75;ctx.stroke()}
      if(latest.current.paleoBand){ctx.beginPath();path(latest.current.paleoBand);ctx.fillStyle='#ffb45435';ctx.fill()}
      const bandFrame=latest.current.paleoBandFrame
      const matchingFrame=frameMatches(bandFrame,camera.current,latest.current.projectionId,size)
      if(matchingFrame)ctx.drawImage(bandFrame.image,0,0,size.width,size.height)
      canvas.dataset.paleoRaster=latest.current.paleoRaster?'active':'inactive'
      canvas.dataset.paleoBandBitmap=matchingFrame?'visible':'hidden'
      canvas.dataset.paleoBandRuns=String(latest.current.paleoBand?.coordinates.length??0)
      if(latest.current.paleoCoast){projection.precision(0);ctx.beginPath();path(latest.current.paleoCoast);ctx.strokeStyle='#ffb454';ctx.lineWidth=1.5;ctx.stroke()}
      canvas.dataset.paleoCoastLines=String(latest.current.paleoCoast?.coordinates.length??0)
      canvas.dataset.renderCount=String(++count);canvas.dataset.center=camera.current.center.join(',');canvas.dataset.zoom=String(camera.current.zoom);canvas.dataset.renderMs=(performance.now()-started).toFixed(2);canvas.dataset.pixelRatio=String(activeRatio)
      drawPoints()
    }
    function schedule(){if(!frame)frame=requestAnimationFrame(()=>{frame=0;draw()})}
    function update(next:Camera,commit=false){camera.current=normalizeCamera(next,latest.current.projectionId);schedule();if(commit)latest.current.onViewChange(camera.current)}
    const local=(e:{clientX:number;clientY:number}):[number,number]=>{const rect=canvas.getBoundingClientRect();return[e.clientX-rect.left,e.clientY-rect.top]}
    const getPinch=()=>{const[a,b]=[...pointers.values()];return a&&b?{x:(a.x+b.x)/2,y:(a.y+b.y)/2,distance:Math.hypot(a.x-b.x,a.y-b.y)}:null}
    const hit=(x:number,y:number)=>{
      const point=hits.find(p=>Math.hypot(p.x-x,p.y-y)<12);if(point)return point
      const ctx=canvas.getContext('2d')!;ctx.save();ctx.lineWidth=10
      const px=x*canvas.width/size.width,py=y*canvas.height/size.height
      const feature=[...spatialHits].reverse().find(f=>f.line?ctx.isPointInStroke(f.path,px,py):ctx.isPointInPath(f.path,px,py));ctx.restore()
      return feature?{x,y,id:feature.id,label:feature.label,count:1}:undefined
    }
    const down=(e:PointerEvent)=>{
      if(e.button!==0)return
      e.preventDefault();canvas.focus({preventScroll:true});canvas.setPointerCapture(e.pointerId)
      if(!pointers.size)pinched=false
      pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});pinch=getPinch()
      if(pinch){pinched=true;drag=null}else drag={id:e.pointerId,x:e.clientX,y:e.clientY,distance:0}
      canvas.dataset.interacting='true';setTooltip(null)
    }
    const move=(e:PointerEvent)=>{
      const kind=latest.current.projectionId
      if(pointers.has(e.pointerId)){
        pointers.set(e.pointerId,{x:e.clientX,y:e.clientY})
        const current=getPinch()
        if(pinch&&current){const rect=canvas.getBoundingClientRect();const scaled=zoomCamera(camera.current,kind,size,camera.current.zoom+Math.log2(Math.max(1,current.distance)/Math.max(1,pinch.distance)),[pinch.x-rect.left,pinch.y-rect.top]);update(panCamera(scaled,kind,size,current.x-pinch.x,current.y-pinch.y));pinch=current;return}
      }
      if(drag&&drag.id===e.pointerId){const dx=e.clientX-drag.x,dy=e.clientY-drag.y;drag.distance+=Math.hypot(dx,dy);drag.x=e.clientX;drag.y=e.clientY;update(panCamera(camera.current,kind,size,dx,dy))}
      else if(!pointers.size){const[x,y]=local(e),point=hit(x,y);setTooltip(point?{x,y,text:point.label}:null)}
    }
    const finish=(e:PointerEvent)=>{
      if(!pointers.has(e.pointerId))return
      if(e.type==='pointerup'&&!pinched&&drag?.distance!==undefined&&drag.distance<4){const[x,y]=local(e),point=hit(x,y);if(point){if(point.count>1){const projection=createProjection(latest.current.projectionId,camera.current,size),geo=projection.invert?.([point.x,point.y]);if(geo)update({center:[geo[1],geo[0]],zoom:camera.current.zoom+1},true)}else latest.current.onSelect(point.id)}}
      pointers.delete(e.pointerId);pinch=getPinch();const remaining=[...pointers.entries()][0];drag=remaining?{id:remaining[0],...remaining[1],distance:5}:null
      if(!remaining){canvas.dataset.interacting='false';schedule();latest.current.onViewChange(camera.current)}
    }
    const wheel=(e:WheelEvent)=>{
      e.preventDefault();const unit=e.deltaMode===1?16:e.deltaMode===2?size.height:1,delta=Math.max(-240,Math.min(240,e.deltaY*unit))
      update(zoomCamera(camera.current,latest.current.projectionId,size,camera.current.zoom-delta*(e.ctrlKey?.01:.002),local(e)))
      canvas.dataset.interacting='true';setTooltip(null);clearTimeout(wheelTimer)
      wheelTimer=setTimeout(()=>{wheelTimer=undefined;canvas.dataset.interacting='false';schedule();latest.current.onViewChange(camera.current)},latest.current.quality.refineDelayMs)
    }
    const key=(e:KeyboardEvent)=>{
      const steps:Record<string,[number,number]>={ArrowLeft:[40,0],ArrowRight:[-40,0],ArrowUp:[0,40],ArrowDown:[0,-40]},kind=latest.current.projectionId
      if(steps[e.key])update(panCamera(camera.current,kind,size,...steps[e.key]),true)
      else if(['+','=','-'].includes(e.key))update({...camera.current,zoom:camera.current.zoom+(e.key==='-'?-.5:.5)},true)
      else if(e.key==='Home')update({center:[0,0],zoom:2},true)
      else return
      e.preventDefault()
    }
    const observer=new ResizeObserver(([entry])=>{size={width:entry.contentRect.width,height:entry.contentRect.height};latest.current.onMapSize(Math.round(size.width),Math.round(size.height));draw()});observer.observe(container)
    canvas.addEventListener('pointerdown',down);canvas.addEventListener('pointermove',move)
    for(const event of ['pointerup','pointercancel','lostpointercapture'])canvas.addEventListener(event,finish as EventListener)
    canvas.addEventListener('wheel',wheel,{passive:false});canvas.addEventListener('keydown',key)
    api.current={draw:schedule,drawPoints}
    return()=>{observer.disconnect();cancelAnimationFrame(frame);clearTimeout(wheelTimer);canvas.removeEventListener('pointerdown',down);canvas.removeEventListener('pointermove',move);for(const event of ['pointerup','pointercancel','lostpointercapture'])canvas.removeEventListener(event,finish as EventListener);canvas.removeEventListener('wheel',wheel);canvas.removeEventListener('keydown',key);api.current=null}
  },[])
  const onReady=useCallback((ready:boolean)=>{terrainReady.current=ready;api.current?.draw()},[])
  return <div ref={host} className="world-map"><GeographyLayer ref={geography} age={props.paleoTerrainEnabled?props.age:undefined} view={props.view} projection={props.projectionId} sources={props.sources} enabled={props.terrainEnabled} detail={props.detailEnabled} onReady={onReady} onStatus={props.onGeographyStatus}/><canvas ref={base} className="map-canvas" tabIndex={0} role="application" aria-label="世界地图：拖动平移，双指或滚轮缩放；方向键移动，加减号缩放，Home 复位"/><SensitivityLayer ref={sensitivity} raster={props.paleoRaster}/><canvas ref={points} className="map-points" aria-hidden="true"/>{tooltip&&<div className="map-tooltip" style={{left:tooltip.x+12,top:Math.max(8,tooltip.y-35)}}>{tooltip.text}</div>}</div>
}
