import{revisionUrl}from'../../shared/geographyAsset'
import{forwardRef,memo,useEffect,useImperativeHandle,useRef,useState}from'react'
import type{Camera,ProjectionId}from'../../shared/map'
import{visibleBounds,type Bounds,type GeographySource}from'../../shared/geography'
import{GLOBAL_BOUNDS}from'../../shared/earth'
import{TerrainRenderer,type TerrainRenderFrame}from'./TerrainRenderer'
import{terrainBracket,terrainWaterOffset}from'../../shared/paleoTerrain'
import{LatestFrameScheduler}from'@dajiaohuang/orbcraft/render/worker'
import{memoLastAsync}from'@dajiaohuang/orbcraft/data/cache'
import{useDebouncedCallback}from'@dajiaohuang/orbcraft/react/hooks'
import{LatestRequest}from'@dajiaohuang/orbcraft'
// Worker replies are untyped structured clones, typed like MessageEvent.data.
type WorkerReply=any
type DemRequest={bounds:Bounds;width:number;height:number;url30:string;url90:string}
export interface GeographyHandle{draw:(frame:TerrainRenderFrame)=>void}
// Nearby views share one /api/terrain URL: the box grows outward to a power-of-two degree grid of about an eighth of its shorter side.
function snapTerrainBounds(bounds:Bounds):Bounds{
 const step=2**Math.floor(Math.log2(Math.min(bounds[2]-bounds[0],bounds[3]-bounds[1])/8))
 const snapped:Bounds=[Math.max(-180,Math.floor(bounds[0]/step)*step),Math.max(-90,Math.floor(bounds[1]/step)*step),Math.ceil(bounds[2]/step)*step,Math.min(90,Math.ceil(bounds[3]/step)*step)]
 return snapped[2]>360||snapped[2]-snapped[0]>360?bounds:snapped
}
interface Props{age?:number;view:Camera;projection:ProjectionId;sources:GeographySource[];enabled:boolean;detail:boolean;onReady:(ready:boolean)=>void;onStatus:(status:string)=>void}
export const GeographyLayer=memo(forwardRef<GeographyHandle,Props>(function GeographyLayer(props,ref){
 const{onReady,onStatus,age,view,projection,detail,enabled,sources}=props
 const canvas=useRef<HTMLCanvasElement>(null),renderer=useRef<TerrainRenderer|null>(null),worker=useRef<Worker|null>(null),detailReady=useRef(false)
 const current=useRef<TerrainRenderFrame|null>(null),demFrames=useRef<LatestFrameScheduler<DemRequest,WorkerReply>|null>(null),readyCallback=useRef(onReady),statusCallback=useRef(onStatus)
 const[available,setAvailable]=useState(false)
 const paleoFrames=useRef<LatestFrameScheduler<Record<string,unknown>,WorkerReply>|null>(null),paleoMessage=useRef(''),paleoDisplayed=useRef('')
 // The renderer's regional image, one snapped box at a time: a request for the box already shown or loading shares it, a new box aborts the
 // older load, and a failed box is forgotten so a later commit retries it. Only the newest request updates the status.
 const[regional]=useState(()=>memoLastAsync(async(signal:AbortSignal,bbox:string,bounds:Bounds)=>{
  const response=await fetch('/api/terrain?'+new URLSearchParams({bbox,width:'1024',height:'768'}),{signal});if(!response.ok)throw new Error('Regional terrain failed')
  const image=await createImageBitmap(await response.blob())
  try{signal.throwIfAborted();if(!renderer.current)throw new Error('Terrain renderer disposed');renderer.current.setImage(1,image,bounds)}finally{image.close()}
 },(previous,next)=>previous[0]===next[0])),[regionalShown]=useState(()=>new LatestRequest<void>()),[overviewRequest]=useState(()=>new LatestRequest<ImageBitmap>())
 const loadRegional=useDebouncedCallback((bbox:string,bounds:Bounds)=>{const element=canvas.current
  regionalShown.run(()=>regional(bbox,bounds),()=>{if(element)element.dataset.regionalStatus='ready';repaint()})
   .catch(()=>{if(element)element.dataset.regionalStatus='unavailable';if(!detailReady.current)statusCallback.current('GEBCO 全球底图 · 区域细节暂不可用')})},250)
 // A pending or newest regional request stops updating the view; a load already running still finishes into the renderer.
 const cancelRegional=()=>{loadRegional.cancel();regionalShown.cancel()}
 // Rapid commits coalesce into one trailing worker request: the global grid after 80 ms, a detail patch after 200 ms.
 const requestPaleo=useDebouncedCallback((request:Record<string,unknown>)=>paleoFrames.current?.request({...request,reuse:renderer.current?.paleoKey===request.key}),80)
 const requestPaleoDetail=useDebouncedCallback((request:Record<string,unknown>)=>paleoFrames.current?.request({...request,reuse:renderer.current?.paleoKey===request.key}),200)
 const requestDem=useDebouncedCallback((request:DemRequest)=>{statusCallback.current('正在按需加载陆地 DSM…');demFrames.current?.request(request)},350)
 const paleoSource=sources.find(s=>s.data.type==='paleo-terrain'),paleoActive=enabled&&age!==undefined&&age>=0&&age<=Number(paleoSource?.data.older_bp)
 const finePaleo=view.zoom>=3.5
 // The global paleo grid is camera-independent; only the fine patch follows the view, and only from zoom 5 with detail on.
 const paleoDetailView=detail&&view.zoom>=5?view:undefined
 useEffect(()=>{readyCallback.current=onReady;statusCallback.current=status=>{if(!paleoActive)onStatus(status)}},[onReady,onStatus,paleoActive])
 const repaint=()=>{const frame=current.current;if(frame)renderer.current?.draw(frame)}
 useImperativeHandle(ref,()=>({draw:frame=>{current.current=frame;renderer.current?.draw(frame)}}),[])
 useEffect(()=>{const unavailable=()=>{statusCallback.current('地形渲染不可用');readyCallback.current(false)}
  // The terrain program links while the first grids load; a program that fails later is reported as a failed creation is.
  try{const created=new TerrainRenderer(canvas.current!,{deferCompile:true,onFailure:()=>{if(renderer.current!==created)return;renderer.current=null;created.dispose();setAvailable(false);unavailable()}});renderer.current=created;setAvailable(true)}catch{unavailable()}return()=>{regional.clear();regionalShown.cancel();worker.current?.terminate();demFrames.current?.dispose();demFrames.current=null;renderer.current?.dispose();renderer.current=null;worker.current=null}},[regional,regionalShown])
 const gebco=sources.find(s=>s.data.type==='gebco'),dem=sources.find(s=>s.data.type==='copdem'),eligible=enabled&&!paleoActive&&detail&&view.zoom>=9
 useEffect(()=>{
  if(!available)return
  const instance=new Worker(new URL('../workers/paleoTerrain.worker.ts',import.meta.url),{type:'module'})
  // The worker serves WorkerRpc requests. A newer request is sent at once and the superseded one aborted right after it, so grid loads
  // both need keep running. A request may answer twice: the global grid as progress, then its detail patch as the result.
  const frames=new LatestFrameScheduler<Record<string,unknown>,WorkerReply>({preempt:true,abortAfterSend:true,abort:id=>instance.postMessage({id,cancel:true}),send:(id,message)=>instance.postMessage({id,...message}),present:(result,request)=>{
   if(result.detail){
    if(result.error){if(canvas.current)canvas.current.dataset.paleoDetailStatus='unavailable';onStatus(paleoMessage.current+' · 细地形暂不可用');return}
    renderer.current?.setPaleoDetail(result.pixels,result.width,result.height,result.bounds)
    if(canvas.current){canvas.current.dataset.paleoDetailStatus='ready';canvas.current.dataset.paleoDetailArcsec=String(result.resolution);canvas.current.dataset.paleoLandResolution=result.used30?'30':result.used90?'90':'none';canvas.current.dataset.paleoDetailSize=`${result.width}×${result.height}`}
    onStatus(paleoMessage.current+` · ETOPO ${result.resolution} 角秒${result.used30?' + GLO-30 陆地 DSM':result.used90?' + GLO-90 陆地 DSM':''}融合估算（历史变化场仍为 0.25°）`);repaint();return
   }
   if(result.error){if(canvas.current)canvas.current.dataset.paleoTerrainStatus='unavailable';onStatus(paleoDisplayed.current?`古地形更新失败 · 暂留 ${paleoDisplayed.current}`:'古地形暂不可用 · 显示现代参照');return}
   if(paleoDisplayed.current!==paleoMessage.current)renderer.current?.clearPaleoDetail()
   if(!result.reused)renderer.current?.setPaleoPixels(result.pixels,result.width,result.height,String(request.key))
   paleoDisplayed.current=paleoMessage.current
   if(canvas.current){canvas.current.dataset.paleoTerrain=paleoMessage.current;canvas.current.dataset.paleoTerrainStatus='ready';canvas.current.dataset.paleoTerrainOcean=String(result.oceanCells)}
   onStatus(paleoMessage.current);readyCallback.current(true);repaint()
  }})
  paleoFrames.current=frames
  instance.onmessage=event=>{const{id,data,progress,error}=event.data;if(error!==undefined)frames.complete(id,{error:true});else if(data)frames.complete(id,data);else frames.partial(id,progress)}
  return()=>{instance.terminate();frames.dispose();paleoFrames.current=null}
 },[available,onStatus])
 useEffect(()=>{
  // Any change invalidates the outstanding result at once, as the next request waits for its debounce; turning paleo terrain off also stops the worker.
  const off=!available||!paleoActive||!paleoSource;paleoFrames.current?.cancel({abort:off})
  if(off){requestPaleo.cancel();requestPaleoDetail.cancel();renderer.current?.clearPaleo();paleoDisplayed.current='';if(canvas.current){delete canvas.current.dataset.paleoTerrain;canvas.current.dataset.paleoTerrainStatus='idle'}if(available)onStatus(age!==undefined?'当前年代无可用古地形 · 现代 GEBCO 参照':'GEBCO · 现代全球陆海地形');repaint();return}
  if(age===undefined||!paleoSource)return
  const anchor=Number(paleoSource.data.published_older_bp),published=age<=anchor,epochs=paleoSource.data.epochs_bp as number[],bracket=terrainBracket(published?age:anchor,epochs)
  if(!bracket)return
  let waterOffset=0
  if(!published){const offset=terrainWaterOffset(age,anchor,paleoSource.data.water_levels as [number,number][]);if(offset===null)return;waterOffset=offset}
  const[a,b,mix]=bracket,baseUrl=String(paleoSource.data.baseUrl)+(finePaleo?'':'/overview'),key=[a,b,mix,waterOffset,baseUrl,paleoSource.updatedAt,finePaleo].join('|')
  paleoMessage.current=published?`PaleoMIST 已发表地形模型 · ${age.toLocaleString()} BP · ${a===b?'原始时片':'相邻 2,500 年时片线性插值'} · ${finePaleo?'0.25':'1'}° 网格`:`水位—地形连续估算 · ${age.toLocaleString()} BP · 相对 ${anchor.toLocaleString()} BP 水位 ${waterOffset.toFixed(1)} m · 保留锚点地形与冰盖，未重建其后变化`
  onStatus(paleoDisplayed.current?`正在更新古地形 · 暂留 ${paleoDisplayed.current}`:'正在读取古地形数值网格…')
  if(canvas.current)canvas.current.dataset.paleoTerrainStatus='loading'
  let detailRequest:{bounds:Bounds;width:number;height:number;resolution:number;apiUrl:string;bedTiles:string[];land?:{url30:string;url90:string}}|undefined
  const relief=paleoSource.data.relief as {apiUrl:string;bedTiles:string[]}|undefined
  if(relief&&paleoDetailView){
   const view=paleoDetailView,element=canvas.current!,bounds=visibleBounds(view,projection,{width:element.clientWidth,height:element.clientHeight}),spanX=bounds[2]-bounds[0],spanY=bounds[3]-bounds[1]
   if(spanX<=65&&spanY<=50){const resolution=spanX<=8&&spanY<=8?15:60,land=view.zoom>=10&&spanX<=3&&spanY<=3&&dem?.data.public30IndexUrl&&dem.data.public90IndexUrl?{url30:dem.data.public30IndexUrl,url90:dem.data.public90IndexUrl}:undefined,step=(land?1:resolution)/3600,limit=land?1536:1024;detailRequest={bounds,width:Math.min(limit,Math.max(64,Math.ceil(spanX/step))),height:Math.min(limit,Math.max(64,Math.ceil(spanY/step))),resolution,apiUrl:relief.apiUrl,bedTiles:relief.bedTiles,land}}
  }
  if(canvas.current)canvas.current.dataset.paleoDetailStatus=detailRequest?'loading':'idle'
  if(!detailRequest)renderer.current?.clearPaleoDetail()
  ;(detailRequest?requestPaleoDetail:requestPaleo)({key,a,b,mix,waterOffset,baseUrl,revision:paleoSource.updatedAt,width:finePaleo?1441:361,height:finePaleo?721:181,detail:detailRequest})
  return()=>{requestPaleo.cancel();requestPaleoDetail.cancel()}
 },[available,paleoActive,paleoSource,age,finePaleo,onStatus,paleoDetailView,paleoDetailView&&projection,dem])
 useEffect(()=>{
  if(!available||!gebco?.data.overviewUrl)return
  const url=revisionUrl(gebco.data.overviewUrl,gebco.updatedAt)
  // The image is uploaded and closed at once; one that arrives superseded or cancelled is closed unseen.
  overviewRequest.run(async signal=>{const response=await fetch(url,{signal});if(!response.ok)throw new Error('Overview failed');return createImageBitmap(await response.blob())},
   image=>{try{renderer.current?.setImage(0,image,[...GLOBAL_BOUNDS])}finally{image.close()}readyCallback.current(true);if(!detailReady.current)statusCallback.current('GEBCO 2026 · 全球陆海地形');repaint()},
   image=>image.close()).catch(()=>{readyCallback.current(false);statusCallback.current('全球地形加载失败')})
  return()=>overviewRequest.cancel()
 },[available,gebco,overviewRequest])
 useEffect(()=>{
  // One worker for the component's lifetime; the directory URLs travel with each tile request.
  if(!eligible||!available||worker.current)return
  const instance=new Worker(new URL('../workers/dem.worker.ts',import.meta.url),{type:'module'});worker.current=instance
  // The worker serves WorkerRpc requests: each tile request answers once, and superseded or cancelled ones are aborted in the worker.
  const frames=new LatestFrameScheduler<DemRequest,WorkerReply>({preempt:true,abortOnCancel:true,abort:id=>instance.postMessage({id,cancel:true}),send:(id,request)=>instance.postMessage({id,...request}),present:result=>{
   if(result.error){statusCallback.current('陆地细节加载失败');return}
   if(result.used30||result.used90){if(canvas.current){canvas.current.dataset.dem30=String(result.used30);canvas.current.dataset.dem90=String(result.used90);canvas.current.dataset.demFailed=String(result.failed)}renderer.current?.setPixels(result.pixels,result.width,result.height,result.bounds);detailReady.current=true;repaint();statusCallback.current(result.used90?`陆地 DSM · ${result.used30?'GLO-30 / ':''}GLO-90 补缺${result.failed?' · 部分瓦片不可用':''}`:`陆地 DSM · GLO-30${result.failed?' · 部分瓦片不可用':''}`)}else statusCallback.current(result.failed?'陆地细节暂不可用':'GEBCO · 当前视窗无陆地 DEM 瓦片')
  }})
  demFrames.current=frames
  instance.onmessage=(event:MessageEvent)=>{const{id,data,error}=event.data;frames.complete(id,error===undefined?data:{error})}
 },[eligible,available])
 useEffect(()=>{
  if(!available||!enabled||paleoActive||view.zoom<3.5){cancelRegional();if(canvas.current)canvas.current.dataset.regionalStatus='idle';return}
  const element=canvas.current!,size={width:element.clientWidth,height:element.clientHeight};if(!size.width){cancelRegional();return}
  const bounds=snapTerrainBounds(visibleBounds(view,projection,size));if(bounds[2]>360){cancelRegional();return}
  // The snapped box identifies the image; see `regional` for sharing and retries.
  const bbox=bounds.map(v=>v.toFixed(6)).join(',')
  element.dataset.regionalStatus='loading';loadRegional(bbox,bounds)
 },[available,enabled,paleoActive,view,projection])
 useEffect(()=>{
  demFrames.current?.cancel();renderer.current?.clearDetail();detailReady.current=false;if(canvas.current){delete canvas.current.dataset.dem30;delete canvas.current.dataset.dem90;delete canvas.current.dataset.demFailed}repaint()
  if(!eligible){requestDem.cancel();if(available&&gebco)statusCallback.current('GEBCO 2026 · 全球陆海地形');return}
  const url30=dem?.data.public30IndexUrl,url90=dem?.data.public90IndexUrl;if(!url30||!url90)return
  const element=canvas.current!,bounds:Bounds=visibleBounds(view,projection,{width:element.clientWidth,height:element.clientHeight})
  if(bounds[2]-bounds[0]>3||bounds[3]-bounds[1]>3)return
  requestDem({bounds,width:640,height:480,url30,url90})
  return()=>requestDem.cancel()
 },[eligible,available,gebco,dem,view,projection])
 return <canvas ref={canvas} className="terrain-canvas" hidden={!enabled} aria-hidden="true"/>
}))
