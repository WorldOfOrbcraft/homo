import {useCallback,useEffect,useLayoutEffect,useRef,useState} from 'react'
import {geoPath,geoGraticule10} from 'd3-geo'
import type {Entity} from '../shared/model'
import{containsAge}from'../shared/time'
import type{MultiLineString}from'geojson'
import{visibleBounds,type GeographySource}from'../shared/geography'
import{GeographyLayer,type GeographyHandle}from'./geography/GeographyLayer'
import {createProjection,normalizeCamera,panCamera,zoomCamera,type Camera,type ProjectionId} from '../shared/map'
const grid=geoGraticule10()
interface Props {entities:Entity[];age:number;selected:string|null;view:Camera;projectionId:ProjectionId;onViewChange:(view:Camera)=>void;onSelect:(id:string)=>void;sources:GeographySource[];terrainEnabled:boolean;coastEnabled:boolean;detailEnabled:boolean;onGeographyStatus:(status:string)=>void}
export function AtlasMap(props:Props){
  const host=useRef<HTMLDivElement>(null),base=useRef<HTMLCanvasElement>(null),points=useRef<HTMLCanvasElement>(null)
  const latest=useRef(props),camera=useRef(props.view),api=useRef<{draw:()=>void;drawPoints:()=>void}|null>(null)
  const geography=useRef<GeographyHandle>(null),terrainReady=useRef(false),coasts=useRef<MultiLineString[]>([])
  const coastWorker=useRef<Worker|null>(null),coastRequest=useRef(0)
  const basemap=useRef<typeof import('./geography/basemap').basemap|null>(null)
  const [tooltip,setTooltip]=useState<{x:number;y:number;text:string}|null>(null)
  useLayoutEffect(()=>{latest.current=props},[props])
  useLayoutEffect(()=>{api.current?.drawPoints()},[props.entities,props.age,props.selected])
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
    let size={width:1,height:1},frame=0,count=0,activeRatio=Math.min(devicePixelRatio||1,2),wheelTimer:ReturnType<typeof setTimeout>|undefined
    const pointers=new Map<number,{x:number;y:number}>()
    let drag:{id:number;x:number;y:number;distance:number}|null=null,pinched=false
    let pinch:{x:number;y:number;distance:number}|null=null
    let hits:{x:number;y:number;id:string;label:string}[]=[]
    const setup=(element:HTMLCanvasElement)=>{
      const ratio=activeRatio,width=Math.round(size.width*ratio),height=Math.round(size.height*ratio)
      if(element.width!==width||element.height!==height){element.width=width;element.height=height}
      const context=element.getContext('2d')!;context.setTransform(ratio,0,0,ratio,0,0);context.clearRect(0,0,size.width,size.height);return context
    }
    function drawPoints(){
      if(size.width<2)return
      const ctx=setup(overlay),p=latest.current,projection=createProjection(p.projectionId,camera.current,size)
      hits=[]
      for(const e of p.entities)for(const place of e.places.filter(item=>item.dated?containsAge(item,p.age):p.selected===e.id)){
        let pixel:[number,number]|null=null
        const stream=projection.stream({point:(x,y)=>{pixel=[x,y]},lineStart(){},lineEnd(){},polygonStart(){},polygonEnd(){},sphere(){}})
        stream.point(place.lon,place.lat)
        if(!pixel)continue
        const [x,y]=pixel as [number,number]
        ctx.beginPath();ctx.arc(x,y,p.selected===e.id?8:5,0,Math.PI*2);ctx.fillStyle='#6ddab1';ctx.fill();ctx.strokeStyle='#d5f7e8';ctx.lineWidth=1;ctx.stroke()
        hits.push({x,y,id:e.id,label:`${e.name} · ${place.label}${place.dated?' · 材料年代窗口，非连续占据':' · 仅定位，年代未定'}`})
      }
      overlay.dataset.age=String(p.age);overlay.dataset.pointCount=String(hits.length)
    }
    function draw(){
      if(size.width<2)return
      activeRatio=pointers.size||wheelTimer!==undefined?1:Math.min(devicePixelRatio||1,2)
      const started=performance.now(),ctx=setup(canvas),projection=createProjection(latest.current.projectionId,camera.current,size),path=geoPath(projection,ctx)
      geography.current?.draw(camera.current,latest.current.projectionId,size,activeRatio)
      const raster=latest.current.terrainEnabled&&terrainReady.current
      if(!raster){ctx.fillStyle='#081115';ctx.fillRect(0,0,size.width,size.height)}
      ctx.beginPath();path({type:'Sphere'});if(!raster){ctx.fillStyle='#0c2129';ctx.fill()}ctx.strokeStyle='#28434b';ctx.lineWidth=1;ctx.stroke()
      ctx.beginPath();path(grid);ctx.strokeStyle='#28414b';ctx.lineWidth=.5;ctx.stroke()
      if(!raster&&basemap.current){ctx.beginPath();path(basemap.current.land);ctx.fillStyle='#1a3c3d';ctx.fill();ctx.strokeStyle='#3a6260';ctx.lineWidth=.65;ctx.stroke()}
      if(basemap.current){ctx.beginPath();path(basemap.current.borders);ctx.strokeStyle='#294a4b';ctx.lineWidth=.4;ctx.stroke()}
      // LOD is measured in projected pixels. Draw its chords directly rather
      // than introducing new great-circle bows between the retained samples.
      if(latest.current.coastEnabled){projection.precision(0);ctx.beginPath();for(const shape of coasts.current)path(shape);ctx.strokeStyle='#c8dcc280';ctx.lineWidth=.75;ctx.stroke()}
      canvas.dataset.renderCount=String(++count);canvas.dataset.center=camera.current.center.join(',');canvas.dataset.zoom=String(camera.current.zoom);canvas.dataset.renderMs=(performance.now()-started).toFixed(2);canvas.dataset.pixelRatio=String(activeRatio)
      drawPoints()
    }
    function schedule(){if(!frame)frame=requestAnimationFrame(()=>{frame=0;draw()})}
    function update(next:Camera,commit=false){camera.current=normalizeCamera(next,latest.current.projectionId);schedule();if(commit)latest.current.onViewChange(camera.current)}
    const local=(e:{clientX:number;clientY:number}):[number,number]=>{const rect=canvas.getBoundingClientRect();return[e.clientX-rect.left,e.clientY-rect.top]}
    const getPinch=()=>{const[a,b]=[...pointers.values()];return a&&b?{x:(a.x+b.x)/2,y:(a.y+b.y)/2,distance:Math.hypot(a.x-b.x,a.y-b.y)}:null}
    const hit=(x:number,y:number)=>hits.find(p=>Math.hypot(p.x-x,p.y-y)<12)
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
      if(e.type==='pointerup'&&!pinched&&drag?.distance!==undefined&&drag.distance<4){const[x,y]=local(e),point=hit(x,y);if(point)latest.current.onSelect(point.id)}
      pointers.delete(e.pointerId);pinch=getPinch();const remaining=[...pointers.entries()][0];drag=remaining?{id:remaining[0],...remaining[1],distance:5}:null
      if(!remaining){canvas.dataset.interacting='false';schedule();latest.current.onViewChange(camera.current)}
    }
    const wheel=(e:WheelEvent)=>{
      e.preventDefault();const unit=e.deltaMode===1?16:e.deltaMode===2?size.height:1,delta=Math.max(-240,Math.min(240,e.deltaY*unit))
      update(zoomCamera(camera.current,latest.current.projectionId,size,camera.current.zoom-delta*(e.ctrlKey?.01:.002),local(e)))
      canvas.dataset.interacting='true';setTooltip(null);clearTimeout(wheelTimer)
      wheelTimer=setTimeout(()=>{wheelTimer=undefined;canvas.dataset.interacting='false';schedule();latest.current.onViewChange(camera.current)},140)
    }
    const key=(e:KeyboardEvent)=>{
      const steps:Record<string,[number,number]>={ArrowLeft:[40,0],ArrowRight:[-40,0],ArrowUp:[0,40],ArrowDown:[0,-40]},kind=latest.current.projectionId
      if(steps[e.key])update(panCamera(camera.current,kind,size,...steps[e.key]),true)
      else if(['+','=','-'].includes(e.key))update({...camera.current,zoom:camera.current.zoom+(e.key==='-'?-.5:.5)},true)
      else if(e.key==='Home')update({center:[0,0],zoom:2},true)
      else return
      e.preventDefault()
    }
    const observer=new ResizeObserver(([entry])=>{size={width:entry.contentRect.width,height:entry.contentRect.height};draw()});observer.observe(container)
    canvas.addEventListener('pointerdown',down);canvas.addEventListener('pointermove',move)
    for(const event of ['pointerup','pointercancel','lostpointercapture'])canvas.addEventListener(event,finish as EventListener)
    canvas.addEventListener('wheel',wheel,{passive:false});canvas.addEventListener('keydown',key)
    api.current={draw:schedule,drawPoints}
    return()=>{observer.disconnect();cancelAnimationFrame(frame);clearTimeout(wheelTimer);canvas.removeEventListener('pointerdown',down);canvas.removeEventListener('pointermove',move);for(const event of ['pointerup','pointercancel','lostpointercapture'])canvas.removeEventListener(event,finish as EventListener);canvas.removeEventListener('wheel',wheel);canvas.removeEventListener('keydown',key);api.current=null}
  },[])
  const onReady=useCallback((ready:boolean)=>{terrainReady.current=ready;api.current?.draw()},[])
  return <div ref={host} className="world-map"><GeographyLayer ref={geography} view={props.view} projection={props.projectionId} sources={props.sources} enabled={props.terrainEnabled} detail={props.detailEnabled} onReady={onReady} onStatus={props.onGeographyStatus}/><canvas ref={base} className="map-canvas" tabIndex={0} role="application" aria-label="世界地图：拖动平移，双指或滚轮缩放；方向键移动，加减号缩放，Home 复位"/><canvas ref={points} className="map-points" aria-hidden="true"/>{tooltip&&<div className="map-tooltip" style={{left:tooltip.x+12,top:Math.max(8,tooltip.y-35)}}>{tooltip.text}</div>}</div>
}
