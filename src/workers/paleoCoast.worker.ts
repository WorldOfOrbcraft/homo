import{outsideRegion}from'../../shared/coastComposite'
import type{Bounds}from'../../shared/geography'
import{loadCoast}from'../geography/coastlines'
import{simplifyCoast}from'../../shared/coast'
import{createProjection,type Camera,type ProjectionId,type Viewport}from'../../shared/map'
import type{MultiPolygon}from'geojson'
import{maskPixels,sundaGrid,type CoastGrid}from'../../shared/coastMask'
import{redPixels,RED_WIDTH,RED_HEIGHT}from'../../shared/redSeaMask'
const bands=new Map<string,MultiPolygon>()
const masks=new Map<string,Uint8Array>()
const categories=new Map<string,Uint8Array>()
async function bounded(stream:ReadableStream<Uint8Array>,max:number){
 const reader=stream.getReader(),result=new Uint8Array(max);let used=0
 try{while(true){const {done,value}=await reader.read();if(done)break;if(used+value.length>max){await reader.cancel();throw Error('Category data too large')}result.set(value,used);used+=value.length}return result.slice(0,used)}finally{reader.releaseLock()}
}
async function loadCategories(url:string,signal:AbortSignal){
 if(categories.has(url))return categories.get(url)!
 const response=await fetch(url,{signal});if(!response.ok||!response.body)throw Error('Topology categories unavailable')
 const n=RED_WIDTH*RED_HEIGHT;let bytes=await bounded(response.body,n+65536)
 if(bytes[0]===31&&bytes[1]===139)bytes=await bounded(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip')),n)
 if(bytes.length!==n)throw Error('Invalid topology categories')
 categories.set(url,bytes);while(categories.size>2)categories.delete(categories.keys().next().value!)
 return bytes
}
async function loadMask(url:string,signal:AbortSignal){
 if(masks.has(url))return masks.get(url)!
 const response=await fetch(url,{signal});if(!response.ok)throw Error('Sensitivity mask unavailable')
 let bytes=new Uint8Array(await response.arrayBuffer())
 if(bytes.byteLength>1000000)throw Error('Sensitivity mask too large')
 if(bytes[0]===31&&bytes[1]===139)bytes=new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer())

 masks.set(url,bytes);while(masks.size>3)masks.delete(masks.keys().next().value!)
 return bytes
}
async function loadBand(url:string,signal:AbortSignal){
 if(bands.has(url))return bands.get(url)!
 const r=await fetch(url,{signal});if(!r.ok)throw Error('Sensitivity range unavailable')
 let bytes=new Uint8Array(await r.arrayBuffer());if(bytes.byteLength>5_000_000)throw Error('Sensitivity range too large')
 if(bytes[0]===31&&bytes[1]===139)bytes=new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer())
 if(bytes.byteLength>5_000_000)throw Error('Sensitivity range too large')
 const band=JSON.parse(new TextDecoder().decode(bytes)) as MultiPolygon;if(band.type!=='MultiPolygon')throw Error('Invalid sensitivity range')
 bands.set(url,band);while(bands.size>3)bands.delete(bands.keys().next().value!)
 return band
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
