import{outsideRegion}from'../../shared/coastComposite'
import type{Bounds}from'../../shared/geography'
import{loadCoast}from'../geography/coastlines'
import{simplifyCoast}from'../../shared/coast'
import{createProjection,type Camera,type ProjectionId,type Viewport}from'../../shared/map'
import type{MultiPolygon}from'geojson'
import{maskPixels,sundaGrid,type CoastGrid}from'../../shared/coastMask'
import{redPixels,RED_WIDTH,RED_HEIGHT}from'../../shared/redSeaMask'
import{ByteCache,memoLast}from'@dajiaohuang/orbcraft/data/cache'
import{Generation,LatestRequestGate}from'@dajiaohuang/orbcraft/render/worker'
import{readMaybeGzip}from'@dajiaohuang/orbcraft/data/stream'
// Count-bounded by revisioned asset URL: three sensitivity bands, three masks and two Red Sea category grids.
const bands=ByteCache.count<MultiPolygon,string>(3),masks=ByteCache.count<Uint8Array,string>(3),categories=ByteCache.count<Uint8Array,string>(2)
// Body and inflated sizes are bounded separately; a gzip header is detected from the bytes because hosts may already have decoded them.
async function readAsset(url:string,signal:AbortSignal,unavailable:string,encodedBytes:number,decodedBytes:number){
 const response=await fetch(url,{signal});if(!response.ok||!response.body)throw Error(unavailable)
 return new Uint8Array(await readMaybeGzip(response.body,{maximumEncodedBytes:encodedBytes,maximumBytes:decodedBytes,signal}))
}
const cached=<T>(cache:ByteCache<T,string>,url:string,signal:AbortSignal,load:(signal:AbortSignal)=>Promise<T>)=>cache.get(url,load,{signal})
function loadCategories(url:string,signal:AbortSignal){
 return cached(categories,url,signal,async signal=>{const n=RED_WIDTH*RED_HEIGHT,bytes=await readAsset(url,signal,'Topology categories unavailable',n+65536,n);if(bytes.length!==n)throw Error('Invalid topology categories');return bytes})
}
// maskPixels and redPixels accept at most 1,000,000 mask bytes.
function loadMask(url:string,signal:AbortSignal){return cached(masks,url,signal,signal=>readAsset(url,signal,'Sensitivity mask unavailable',1_000_000,1_000_000))}
function loadBand(url:string,signal:AbortSignal){
 return cached(bands,url,signal,async signal=>{const band=JSON.parse(new TextDecoder().decode(await readAsset(url,signal,'Sensitivity range unavailable',5_000_000,5_000_000))) as MultiPolygon;if(band.type!=='MultiPolygon')throw Error('Invalid sensitivity range');return band})
}
// Loads run under one request per resource set: a message for the same assets keeps the loads in flight, new assets abort them.
const resources=new LatestRequestGate(),resourceRequest=memoLast((_resource:string)=>resources.begin())
// Only the newest message may reply.
const messages=new Generation()
self.onmessage=async(event:MessageEvent<{id:number;url:string;backgroundUrl?:string;regionBounds?:Bounds;bandUrl?:string;categoryUrl?:string;bandFormat?:string;bandGrid?:CoastGrid;view:Camera;projection:ProjectionId;size:Viewport}>)=>{
 const{id,url,backgroundUrl,regionBounds,bandUrl,categoryUrl,bandFormat,bandGrid,view,projection,size}=event.data,message=messages.bump(),stale=()=>!messages.isCurrent(message)
 const{signal}=resourceRequest(JSON.stringify([url,backgroundUrl,bandUrl,categoryUrl])).controller
 try{const raw=await loadCoast(url,signal);if(stale())return
  let band:MultiPolygon|undefined,bandRaster:ReturnType<typeof maskPixels>|ReturnType<typeof redPixels>|undefined,bandError:string|undefined
  if(categoryUrl){
    if(!bandGrid||bandGrid.width!==RED_WIDTH||bandGrid.height!==RED_HEIGHT||![bandGrid.originX,bandGrid.originY,bandGrid.step].every(Number.isFinite)||Math.abs(bandGrid.originX-(34+1/480))>1e-8||Math.abs(bandGrid.originY-(8+1/480))>1e-8||Math.abs(bandGrid.step-1/60)>1e-10)throw Error('Unexpected Red Sea grid')
    const [category,water]=await Promise.all([loadCategories(categoryUrl,signal),bandUrl?loadMask(bandUrl,signal):undefined])
    bandRaster=redPixels(category,water)
  }else try{if(bandUrl&&bandFormat==='sunda-bitmask-v1'){
    bandRaster=maskPixels(await loadMask(bandUrl,signal),bandGrid??sundaGrid)
   }else if(bandUrl)band=await loadBand(bandUrl,signal)}catch(error){bandError=error instanceof Error?error.message:'Unavailable'}
  if(stale())return
  let backgroundError:string|undefined
  let combined=raw
  if(backgroundUrl&&Array.isArray(regionBounds)&&regionBounds.length===4&&regionBounds.every(Number.isFinite)){
   try{const global=await loadCoast(backgroundUrl,signal);if(stale())return
    const outside=outsideRegion(global,regionBounds)
    combined={type:'MultiLineString',coordinates:[...outside.coordinates,...raw.coordinates]}
   }catch{if(stale())return;backgroundError='区外全球岸线背景不可用'}
  }
  const shape=simplifyCoast(combined,.45,createProjection(projection,view,size))
  if(bandRaster)self.postMessage({id,shape,bandRaster,bandError,backgroundError},{transfer:[bandRaster.pixels.buffer]})
  else self.postMessage({id,shape,band,bandError,backgroundError})
 }catch(error){if(!stale())self.postMessage({id,error:error instanceof Error?error.message:'Unavailable'})}
}
