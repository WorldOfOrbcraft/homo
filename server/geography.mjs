import{abortOnClose,cacheHeaders,parseBbox,parseByteRange,rangeRequestHeaders,relayValidator,setHeaders}from'@dajiaohuang/orbcraft/server'
import{readBoundedStream}from'@dajiaohuang/orbcraft/data/stream'
import{deadlineSignal,retry}from'@dajiaohuang/orbcraft/data/concurrency'
import{validateRangeResponse}from'@dajiaohuang/orbcraft/data/cache'
const WMS='https://wms.gebco.net/mapserv'
// Terrain images: browsers keep an hour and may serve stale for a day; the Vercel CDN keeps a day.
const TERRAIN_CACHE=cacheHeaders({public:true,maxAge:3600,staleWhileRevalidate:86400},{public:true,maxAge:86400})
// DEM and relief byte ranges: only the browser keeps them, for a day; the CDN never stores them.
const RANGE_CACHE=cacheHeaders({maxAge:86400},{noStore:true})
const INVALID_TERRAIN='Invalid terrain bounds or image size'
// Read a body under its attempt's signal; a body over the limit throws and is answered with 502.
const readBody=async(response,limit,signal)=>Buffer.from(response.body?await readBoundedStream(response.body,limit,signal):new ArrayBuffer(0))
// An upstream answer that another attempt would not change.
class FinalUpstreamError extends Error{}
// Pass 404, 412 and 416 through; otherwise the upstream must answer exactly the requested byte range.
async function readRange(response,range,signal){
 if([404,412,416].includes(response.status)){await response.body?.cancel().catch(()=>undefined);return{status:response.status}}
 await validateRangeResponse(response,{start:range.start,end:range.end},message=>new FinalUpstreamError(message))
 return{status:206,contentRange:response.headers.get('content-range'),validator:response,bytes:await readBody(response,2_000_001,signal)}
}
function sendRange(res,result){
 if(result.status!==206){res.statusCode=result.status;res.end();return}
 relayValidator(result.validator,res)
 res.setHeader('Content-Type','image/tiff');res.setHeader('Content-Range',result.contentRange);res.setHeader('Accept-Ranges','bytes');setHeaders(res,RANGE_CACHE);res.statusCode=206;res.end(result.bytes)
}
export function terrainParameters(url){
 // Boxes east of the dateline are written on 0–360 longitudes: west from -180, east up to 360, west below east.
 const bbox=parseBbox(url.searchParams.get('bbox'),{antimeridian:false,maximumWest:360,maximumEast:360,maximumSpanDegrees:540,messages:{format:INVALID_TERRAIN,range:INVALID_TERRAIN}})
 const width=Number(url.searchParams.get('width')??1024),height=Number(url.searchParams.get('height')??1024)
 if(bbox[0]===bbox[2]||!Number.isInteger(width)||!Number.isInteger(height)||width<16||height<16||width>2048||height>2048)throw new Error(INVALID_TERRAIN)
 const upstream=new URL(WMS)
 upstream.search=new URLSearchParams({service:'WMS',version:'1.3.0',request:'GetMap',layers:'GEBCO_LATEST',crs:'EPSG:4326',bbox:[bbox[1],bbox[0],bbox[3],bbox[2]].join(','),width:String(width),height:String(height),format:'image/jpeg'}).toString()
 return upstream
}
export async function serveTerrain(url,res){
 let upstream;try{upstream=terrainParameters(url)}catch{res.statusCode=400;res.end(JSON.stringify({error:INVALID_TERRAIN}));return}
 const cancellation=abortOnClose(res)
 try{
  // One more attempt, at once, after a transport error, a 5xx or a failed body read (unless the client left); each attempt, body included, has its own 20 s deadline.
  const{bytes,type}=await retry(async(_attempt,signal)=>{
   const response=await fetch(upstream,{signal})
   if(response.status<500&&(!response.ok||!response.headers.get('content-type')?.startsWith('image/'))){await response.body?.cancel().catch(()=>undefined);throw new FinalUpstreamError('Terrain upstream unavailable')}
   if(!response.ok){await response.body?.cancel().catch(()=>undefined);throw new Error('Terrain upstream unavailable')}
   return{bytes:await readBody(response,8_000_000,signal),type:response.headers.get('content-type')}
  },{signal:cancellation.signal,attempts:2,attemptTimeoutMs:20000,retryIf:error=>!(error instanceof FinalUpstreamError)})
  res.setHeader('Content-Type',type)
  setHeaders(res,TERRAIN_CACHE)
  res.statusCode=200;res.end(bytes)
 }catch{if(!res.destroyed&&!res.writableEnded){res.statusCode=502;res.end(JSON.stringify({error:'GEBCO terrain service temporarily unavailable'}))}}finally{cancellation.dispose()}
}
export async function serveDem(url,req,res){
 if(url.searchParams.get('source')==='etopo')return serveRelief(url,req,res)
 const lat=Number(url.searchParams.get('lat')),lon=Number(url.searchParams.get('lon')),resolution=Number(url.searchParams.get('resolution'))
 const range=parseByteRange(req.headers.range,2_000_000)
 if(!Number.isInteger(lat)||lat< -90||lat>89||!Number.isInteger(lon)||lon< -180||lon>179||![30,90].includes(resolution)||!range){res.statusCode=416;res.end(JSON.stringify({error:'Valid DEM tile and bounded byte range required'}));return}
 const name=`Copernicus_DSM_COG_${resolution===30?'10':'30'}_${lat>=0?'N':'S'}${String(Math.abs(lat)).padStart(2,'0')}_00_${lon>=0?'E':'W'}${String(Math.abs(lon)).padStart(3,'0')}_00_DEM`
 const upstream=`https://copernicus-dem-${resolution}m.s3.amazonaws.com/${name}/${name}.tif`
 const cancellation=abortOnClose(res)
 try{
  // One more attempt after a transport error or a failed body read, unless the client left; each attempt, body included, has its own 20 s deadline.
  sendRange(res,await retry((_attempt,signal)=>fetch(upstream,{headers:rangeRequestHeaders(range.header,req.headers['if-match']),signal}).then(response=>readRange(response,range,signal)),
   {signal:cancellation.signal,attempts:2,attemptTimeoutMs:20000,retryIf:error=>!(error instanceof FinalUpstreamError)}))
 }catch{if(!res.destroyed&&!res.writableEnded){res.statusCode=502;res.end(JSON.stringify({error:'DEM range temporarily unavailable'}))}}finally{cancellation.dispose()}
}
export function reliefUrl(url){
 const resolution=Number(url.searchParams.get('resolution')),lat=Number(url.searchParams.get('lat')),lon=Number(url.searchParams.get('lon')),variant=url.searchParams.get('variant')??'bed'
 if(resolution===60)return'https://www.ngdc.noaa.gov/mgg/global/relief/ETOPO2022/data/60s/60s_bed_elev_gtif/ETOPO_2022_v1_60s_N90W180_bed.tif'
 if(resolution!==15||!Number.isInteger(lat)||lat< -75||lat>90||lat%15||!Number.isInteger(lon)||lon< -180||lon>165||lon%15||!['bed','surface'].includes(variant))throw Error('Invalid relief tile')
 const name=`ETOPO_2022_v1_15s_${lat>=0?'N':'S'}${String(Math.abs(lat)).padStart(2,'0')}${lon>=0?'E':'W'}${String(Math.abs(lon)).padStart(3,'0')}_${variant}.tif`
 return`https://www.ngdc.noaa.gov/mgg/global/relief/ETOPO2022/data/15s/15s_${variant}_elev_gtif/${name}`
}
async function serveRelief(url,req,res){
 let upstream;const range=parseByteRange(req.headers.range,2_000_000)
 try{upstream=reliefUrl(url);if(!range)throw Error('Invalid range')}catch{res.statusCode=416;res.end(JSON.stringify({error:'Valid relief tile and bounded byte range required'}));return}
 const cancellation=abortOnClose(res),deadline=deadlineSignal(25000,{signal:cancellation.signal}),signal=deadline.signal
 try{
  sendRange(res,await readRange(await fetch(upstream,{headers:rangeRequestHeaders(range.header,req.headers['if-match']),signal}),range,signal))
 }catch{if(!res.destroyed&&!res.writableEnded){res.statusCode=502;res.end(JSON.stringify({error:'ETOPO relief temporarily unavailable'}))}}finally{cancellation.dispose();deadline.clear()}
}
