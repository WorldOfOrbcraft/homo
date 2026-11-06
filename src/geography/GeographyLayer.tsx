import{forwardRef,memo,useEffect,useImperativeHandle,useRef,useState}from'react'
import type{Camera,ProjectionId,Viewport}from'../../shared/map'
import{visibleBounds,type Bounds,type GeographySource}from'../../shared/geography'
import{TerrainRenderer}from'./TerrainRenderer'
export interface GeographyHandle{draw:(camera:Camera,projection:ProjectionId,size:Viewport,pixelRatio?:number)=>void}
interface Props{view:Camera;projection:ProjectionId;sources:GeographySource[];enabled:boolean;detail:boolean;onReady:(ready:boolean)=>void;onStatus:(status:string)=>void}
export const GeographyLayer=memo(forwardRef<GeographyHandle,Props>(function GeographyLayer(props,ref){
 const canvas=useRef<HTMLCanvasElement>(null),renderer=useRef<TerrainRenderer|null>(null),worker=useRef<Worker|null>(null),workerSource=useRef(''),detailReady=useRef(false)
 const current=useRef<{camera:Camera;projection:ProjectionId;size:Viewport;pixelRatio?:number}|null>(null),requestId=useRef(0),readyCallback=useRef(props.onReady),statusCallback=useRef(props.onStatus)
 const[available,setAvailable]=useState(false),[indexesReady,setIndexesReady]=useState(false)
 useEffect(()=>{readyCallback.current=props.onReady;statusCallback.current=props.onStatus},[props.onReady,props.onStatus])
 const repaint=()=>{const state=current.current;if(state)renderer.current?.draw(state.camera,state.projection,state.size,state.pixelRatio)}
 useImperativeHandle(ref,()=>({draw:(camera,projection,size,pixelRatio)=>{current.current={camera,projection,size,pixelRatio};renderer.current?.draw(camera,projection,size,pixelRatio)}}),[])
 useEffect(()=>{try{renderer.current=new TerrainRenderer(canvas.current!);setAvailable(true)}catch{statusCallback.current('地形渲染不可用');readyCallback.current(false)}return()=>{worker.current?.terminate();renderer.current?.dispose();renderer.current=null;worker.current=null;workerSource.current=''}},[])
 const gebco=props.sources.find(s=>s.data.type==='gebco'),dem=props.sources.find(s=>s.data.type==='copdem'),eligible=props.enabled&&props.detail&&props.view.zoom>=9
 useEffect(()=>{
  if(!available||!gebco?.data.overviewUrl)return
  const controller=new AbortController();let image:ImageBitmap|null=null
  void(async()=>{try{const response=await fetch(gebco.data.overviewUrl!,{signal:controller.signal});if(!response.ok)throw new Error('Overview failed');image=await createImageBitmap(await response.blob());if(controller.signal.aborted){image.close();return}renderer.current?.setImage(0,image,[-180,-90,180,90]);readyCallback.current(true);if(!detailReady.current)statusCallback.current('GEBCO 2026 · 全球陆海地形');repaint();image.close();image=null}catch{if(!controller.signal.aborted){readyCallback.current(false);statusCallback.current('全球地形加载失败')}}})()
  return()=>{controller.abort();image?.close()}
 },[available,gebco])
 useEffect(()=>{
  if(!eligible||!available||!dem?.data.public30IndexUrl||!dem.data.public90IndexUrl)return
  const key=dem.data.public30IndexUrl+'|'+dem.data.public90IndexUrl;if(worker.current&&workerSource.current===key)return
  worker.current?.terminate();setIndexesReady(false)
  const instance=new Worker(new URL('../workers/dem.worker.ts',import.meta.url),{type:'module'});worker.current=instance;workerSource.current=key
  instance.onmessage=(event:MessageEvent)=>{const result=event.data
   if(result.type==='ready'){setIndexesReady(true);return}
   if(result.type==='index-error'){statusCallback.current('陆地 DEM 目录暂不可用');return}
   if(result.id!==requestId.current)return
   if(result.error){statusCallback.current('陆地细节加载失败');return}
   if(result.used30||result.used90){if(canvas.current){canvas.current.dataset.dem30=String(result.used30);canvas.current.dataset.dem90=String(result.used90);canvas.current.dataset.demFailed=String(result.failed)}renderer.current?.setPixels(result.pixels,result.width,result.height,result.bounds);detailReady.current=true;repaint();statusCallback.current(result.used90?`陆地 DSM · ${result.used30?'GLO-30 / ':''}GLO-90 补缺${result.failed?' · 部分瓦片不可用':''}`:`陆地 DSM · GLO-30${result.failed?' · 部分瓦片不可用':''}`)}else statusCallback.current(result.failed?'陆地细节暂不可用':'GEBCO · 当前视窗无陆地 DEM 瓦片')
  }
  instance.postMessage({type:'indexes',url30:dem.data.public30IndexUrl,url90:dem.data.public90IndexUrl})
 },[eligible,available,dem])
 useEffect(()=>{
  if(!available||!props.enabled||props.view.zoom<3.5)return
  const element=canvas.current!,size={width:element.clientWidth,height:element.clientHeight};if(!size.width)return
  const bounds=visibleBounds(props.view,props.projection,size);if(bounds[2]>360)return
  const controller=new AbortController();let image:ImageBitmap|null=null
  const timer=setTimeout(()=>{void(async()=>{try{const response=await fetch('/api/terrain?'+new URLSearchParams({bbox:bounds.map(v=>v.toFixed(6)).join(','),width:'1024',height:'768'}),{signal:controller.signal});if(!response.ok)throw new Error('Regional terrain failed');image=await createImageBitmap(await response.blob());if(controller.signal.aborted){image.close();return}renderer.current?.setImage(1,image,bounds);repaint();image.close();image=null}catch{if(!controller.signal.aborted&&!detailReady.current)statusCallback.current('GEBCO 全球底图 · 区域细节暂不可用')}})()},250)
  return()=>{clearTimeout(timer);controller.abort();image?.close()}
 },[available,props.enabled,props.view,props.projection])
 useEffect(()=>{
  requestId.current++;renderer.current?.clearDetail();detailReady.current=false;worker.current?.postMessage({type:'cancel'});if(canvas.current){delete canvas.current.dataset.dem30;delete canvas.current.dataset.dem90;delete canvas.current.dataset.demFailed}repaint()
  if(!eligible){if(available&&gebco)statusCallback.current('GEBCO 2026 · 全球陆海地形');return}
  if(!indexesReady)return
  const element=canvas.current!,bounds:Bounds=visibleBounds(props.view,props.projection,{width:element.clientWidth,height:element.clientHeight})
  if(bounds[2]-bounds[0]>3||bounds[3]-bounds[1]>3)return
  const id=requestId.current,timer=setTimeout(()=>{statusCallback.current('正在按需加载陆地 DSM…');worker.current?.postMessage({id,bounds,width:640,height:480})},350)
  return()=>clearTimeout(timer)
 },[indexesReady,eligible,available,gebco,props.view,props.projection])
 return <canvas ref={canvas} className="terrain-canvas" hidden={!props.enabled} aria-hidden="true"/>
}))
