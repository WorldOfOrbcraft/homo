import{outsideRegion}from'../../shared/coastComposite'
import type{Bounds}from'../../shared/geography'
import{loadCoast}from'../geography/coastlines'
import{simplifyCoast}from'../../shared/coast'
import{createProjection,type Camera,type ProjectionId,type Viewport}from'../../shared/map'
import type{MultiPolygon}from'geojson'
import{maskPixels,sundaGrid,type CoastGrid}from'../../shared/coastMask'
import{redPixels,RED_WIDTH,RED_HEIGHT}from'../../shared/redSeaMask'
import{ByteCache}from'@dajiaohuang/orbcraft/data/cache'
import{decodeGzipBytes,readBoundedStream}from'@dajiaohuang/orbcraft/data/stream'
import{isGzip}from'@dajiaohuang/orbcraft/data/verified'
const bands=new ByteCache<MultiPolygon>(3,()=>1),masks=new ByteCache<Uint8Array>(3,()=>1),categories=new ByteCache<Uint8Array>(2,()=>1)
// Body and inflated sizes are bounded separately; a gzip header is detected from the bytes because hosts may already have decoded them.
async function readAsset(url:string,signal:AbortSignal,unavailable:string,encodedBytes:number,decodedBytes:number){
 const response=await fetch(url,{signal});if(!response.ok||!response.body)throw Error(unavailable)
 const bytes=new Uint8Array(await readBoundedStream(response.body,encodedBytes,signal))
 return isGzip(bytes)?new Uint8Array(await decodeGzipBytes(bytes,decodedBytes,signal)):bytes
}
const cached=<T>(cache:ByteCache<T>,url:string,signal:AbortSignal,load:(signal:AbortSignal)=>Promise<T>)=>cache.get({resource:url,version:'',part:''},load,{signal})
function loadCategories(url:string,signal:AbortSignal){
 return cached(categories,url,signal,async signal=>{const n=RED_WIDTH*RED_HEIGHT,bytes=await readAsset(url,signal,'Topology categories unavailable',n+65536,n);if(bytes.length!==n)throw Error('Invalid topology categories');return bytes})
}
// maskPixels and redPixels accept at most 1,000,000 mask bytes.
function loadMask(url:string,signal:AbortSignal){return cached(masks,url,signal,signal=>readAsset(url,signal,'Sensitivity mask unavailable',1_000_000,1_000_000))}
function loadBand(url:string,signal:AbortSignal){
 return cached(bands,url,signal,async signal=>{const band=JSON.parse(new TextDecoder().decode(await readAsset(url,signal,'Sensitivity range unavailable',5_000_000,5_000_000))) as MultiPolygon;if(band.type!=='MultiPolygon')throw Error('Invalid sensitivity range');return band})
}
let controller:AbortController|undefined,lastResource='',latest=0
self.onmessage=async(event:MessageEvent<{id:number;url:string;backgroundUrl?:string;regionBounds?:Bounds;bandUrl?:string;categoryUrl?:string;bandFormat?:string;bandGrid?:CoastGrid;view:Camera;projection:ProjectionId;size:Viewport}>)=>{
 const{id,url,backgroundUrl,regionBounds,bandUrl,categoryUrl,bandFormat,bandGrid,view,projection,size}=event.data;latest=id
 const resource=JSON.stringify([url,backgroundUrl,bandUrl,categoryUrl])
 if(resource!==lastResource){controller?.abort();controller=new AbortController();lastResource=resource}
 try{const raw=await loadCoast(url,controller?.signal);if(id!==latest)return
  let band:MultiPolygon|undefined,bandRaster:ReturnType<typeof maskPixels>|ReturnType<typeof redPixels>|undefined,bandError:string|undefined
  if(categoryUrl){
    if(!bandGrid||bandGrid.width!==RED_WIDTH||bandGrid.height!==RED_HEIGHT||![bandGrid.originX,bandGrid.originY,bandGrid.step].every(Number.isFinite)||Math.abs(bandGrid.originX-(34+1/480))>1e-8||Math.abs(bandGrid.originY-(8+1/480))>1e-8||Math.abs(bandGrid.step-1/60)>1e-10)throw Error('Unexpected Red Sea grid')
    const [category,water]=await Promise.all([loadCategories(categoryUrl,controller!.signal),bandUrl?loadMask(bandUrl,controller!.signal):undefined])
    bandRaster=redPixels(category,water)
  }else try{if(bandUrl&&bandFormat==='sunda-bitmask-v1'){
    bandRaster=maskPixels(await loadMask(bandUrl,controller!.signal),bandGrid??sundaGrid)
   }else if(bandUrl)band=await loadBand(bandUrl,controller!.signal)}catch(error){bandError=error instanceof Error?error.message:'Unavailable'}
  if(id!==latest)return
  let backgroundError:string|undefined
  let combined=raw
  if(backgroundUrl&&Array.isArray(regionBounds)&&regionBounds.length===4&&regionBounds.every(Number.isFinite)){
   try{const global=await loadCoast(backgroundUrl,controller?.signal);if(id!==latest)return
    const outside=outsideRegion(global,regionBounds)
    combined={type:'MultiLineString',coordinates:[...outside.coordinates,...raw.coordinates]}
   }catch{if(id!==latest)return;backgroundError='区外全球岸线背景不可用'}
  }
  const shape=simplifyCoast(combined,.45,createProjection(projection,view,size))
  if(bandRaster)self.postMessage({id,shape,bandRaster,bandError,backgroundError},{transfer:[bandRaster.pixels.buffer]})
  else self.postMessage({id,shape,band,bandError,backgroundError})
 }catch(error){if(id===latest)self.postMessage({id,error:error instanceof Error?error.message:'Unavailable'})}
}
