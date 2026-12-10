import{geographyAsset}from'../shared/geographyAsset'
import{coastSource}from'../shared/coastSource'
import{useEffect,useMemo,useRef,useState}from'react'
import type{MultiLineString,MultiPolygon}from'geojson'
import type{GeographySource}from'../shared/geography'
import{isExtendedProjection,type Camera,type ProjectionId}from'../shared/map'
import type{SensitivityRaster}from'./geography/SensitivityLayer'
import{coastEpoch}from'../shared/coastEpoch'
import{redSelection,type RedCase}from'../shared/redSeaMask'
import{LatestFrameScheduler}from'@dajiaohuang/orbcraft/render/worker'
import{useDebouncedCallback}from'@dajiaohuang/orbcraft/react/hooks'
type PaleoResult={shape?:MultiLineString;band?:MultiPolygon;bandImage?:ImageBitmap;bandRaster?:SensitivityRaster;error?:string;backgroundError?:string;bandError?:string}
type PaleoRequest={key:string;bp:number;frameKey:string;sent:string;message:Record<string,unknown>}
export function usePaleoCoast(sources:GeographySource[],enabled:boolean,age:number,view:Camera,projection:ProjectionId,sourceId='',viewport:{width:number;height:number}){
 const choices=sources.filter(s=>s.data.type==='paleo-coastlines')
 const [previousSource,setPreviousSource]=useState('')
 const source=coastSource(choices,sourceId,age,view.center,view.zoom,previousSource),base=source?.data.coastlineBaseUrl
 useEffect(()=>{setPreviousSource(source?.id??'')},[source?.id])
 const [redCase,setRedCase]=useState<RedCase>('central'),[compare26,setCompare26]=useState(false)
 const bp=coastEpoch(source,age),red=source?.data.topology_schema==='red-sea-topology-v1'
 const selection=useMemo(()=>red&&bp!==null?redSelection(bp,redCase,compare26):undefined,[red,bp,redCase,compare26])
 const globalSource=choices.find(s=>s.id==='geography-paleo-coasts-de-groeve-2022'),globalBp=coastEpoch(globalSource,age)
 const backgroundUrl=source?.id!==globalSource?.id&&globalBp!==null&&typeof globalSource?.data.coastlineBaseUrl==='string'?geographyAsset(globalSource.data.coastlineBaseUrl,globalBp+'.json.gz',globalSource.updatedAt):undefined
 const key=String(source?.updatedAt)+':'+String(backgroundUrl)+':'+String(base)+':'+bp+':'+(selection?.suffix??'')
 const frames=useRef<LatestFrameScheduler<PaleoRequest,PaleoResult>|null>(null)
 const[state,setState]=useState<{id:number;key:string;displayBp?:number;shape?:MultiLineString;band?:MultiPolygon;bandImage?:ImageBitmap;bandRaster?:SensitivityRaster;frameKey?:string;error?:string;backgroundError?:string;bandError?:string}>({id:0,key:''})
 const frameKey=JSON.stringify([view.center,view.zoom,projection,viewport.width,viewport.height])
 useEffect(()=>()=>state.bandImage?.close(),[state.bandImage])
 // An extended projection (shared/map.ts) needs the worker variant that registers it; the default one carries none.
 const extended=isExtendedProjection(projection)
 useEffect(()=>{if(!enabled)return;const w=extended?new Worker(new URL('./workers/paleoCoastExtended.worker.ts',import.meta.url),{type:'module'}):new Worker(new URL('./workers/paleoCoast.worker.ts',import.meta.url),{type:'module'})
  const show=(id:number,{key,bp,frameKey}:PaleoRequest,result:PaleoResult)=>setState({id,key,displayBp:bp,frameKey,shape:result.shape,band:result.band,bandImage:result.bandImage,bandRaster:result.bandRaster,error:result.error,backgroundError:result.backgroundError,bandError:result.bandError})
  // The worker serves WorkerRpc requests. A newer request is sent at once and the superseded one aborted right after it, so asset loads both need keep running;
  // a request identical to the newest accepted one is not posted again unless it failed.
  const scheduler=new LatestFrameScheduler<PaleoRequest,PaleoResult>({preempt:true,same:(a,b)=>a.sent===b.sent,abortAfterSend:true,abort:id=>w.postMessage({id,cancel:true}),
   send:(id,request)=>w.postMessage({id,...request.message}),
   present:(result,request,id)=>show(id,request,result),discard:result=>result.bandImage?.close()})
  frames.current=scheduler
  w.onmessage=(event:MessageEvent<{id:number;data?:PaleoResult;error?:string}>)=>{const{id,data,error}=event.data
   // A current failure is shown, then forgotten so an identical request may be posted again.
   if(error!==undefined)scheduler.fail(id,{error});else if(data)scheduler.complete(id,data)}
  return()=>{w.terminate();scheduler.dispose();frames.current=null}
 },[enabled,extended])
 // Rapid camera commits coalesce into one trailing request.
 const requestCoast=useDebouncedCallback((request:PaleoRequest)=>frames.current?.request(request),180)
 useEffect(()=>{if(!enabled||bp===null||typeof base!=='string')return
  const sunda=(source?.data.epoch_scheme==='sunda-expanded-v1'||source?.data.epoch_scheme==='regional-coast-v1')
  const categoryUrl=selection?geographyAsset(String(base),'ambiguity/'+bp+'-'+selection.suffix+'.category.bin.gz',source?.updatedAt):undefined
  const geometry=selection?.geometry??String(bp),bandUrl=selection?(selection.global?geographyAsset(String(base),selection.band+'.band.bin.gz',source?.updatedAt):undefined):sunda?(bp>=27000?geographyAsset(String(base),bp+'.band.bin.gz',source?.updatedAt):undefined):source?.data.sensitivity_band?geographyAsset(String(base),bp+'.band.json.gz',source?.updatedAt):undefined
  const message={backgroundUrl,regionBounds:source?.data.bbox,url:geographyAsset(base,geometry+'.json.gz',source?.updatedAt),bandUrl,categoryUrl,bandFormat:sunda?'sunda-bitmask-v1':undefined,bandGrid:source?.data.band_grid,view,projection,size:viewport},sent=JSON.stringify([key,frameKey,message])
  requestCoast({key,bp,frameKey,sent,message})
  return()=>requestCoast.cancel()
 },[requestCoast,enabled,base,bp,key,source?.updatedAt,backgroundUrl,source?.data.bbox,frameKey,source?.data.sensitivity_band,source?.data.epoch_scheme,source?.data.band_grid,source?.data.topology_schema,selection,view,projection,viewport])
 const valid=enabled&&bp!==null&&state.key===key
 const retaining=enabled&&bp!==null&&!!state.shape&&!valid
 const shape=enabled&&bp!==null?state.shape:undefined
 const bandRaster=enabled&&bp!==null?state.bandRaster:undefined
 const band=enabled&&bp!==null?state.band:undefined,bandFrame=valid&&state.frameKey===frameKey&&state.bandImage?{image:state.bandImage,view,projection,width:viewport.width,height:viewport.height}:undefined,baseline=source?.data.model_status==='baseline-scenario'
 const resolution=Number(source?.data.sampling_arcsec??source?.data.spatial_resolution_arcsec)
 const sunda=(source?.data.epoch_scheme==='sunda-expanded-v1'||source?.data.epoch_scheme==='regional-coast-v1')
 const baseStatus=!enabled?'古海岸图层已关闭':!base?'古海岸数据尚未接入':bp===null?'当前年代超出所选岸线来源覆盖范围':valid&&state.error?'模型岸线或分类数据暂不可用':shape?(selection?`${selection.global?'全球先验':'空间 RSL'} ${bp.toLocaleString()} BP · 拓扑分类：${selection.scenario} · 金线为中心情景` :sunda?`${bp<=26000?'空间 RSL 模型估算 · 无空间敏感性范围':'全球先验基准情景 · 水位敏感性'} ${bp.toLocaleString()} BP · ${bp<=26000?'500':'1000'} 年采样${state.bandError?' · 敏感性范围暂不可用':bp>=27000&&!bandRaster?' · 敏感性范围更新中':''}`:`${baseline?'基准估算':'模型岸线'} ${bp.toLocaleString()} BP · ${resolution} 角秒${baseline?'采样 · 水位敏感性范围':'栅格 · 500 年时片'}`):'正在读取古海岸模型…'
 const status=(retaining?`正在更新至 ${bp?.toLocaleString()} BP · 暂留 ${state.displayBp?.toLocaleString()} BP 已加载岸线`:baseStatus)+(valid&&state.backgroundError?' · '+state.backgroundError:'')
 return{shape,band,bandFrame,bandRaster,status,bp,source,choices,baseline,available:typeof base==='string',red,redCase,setRedCase,compare26,setCompare26,selection}
}
