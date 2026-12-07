import{abortOnClose,cacheHeaders,parseBbox,parseByteRange,rangeRequestHeaders,relayValidator}from'@dajiaohuang/orbcraft/server'
import{readBoundedStream}from'@dajiaohuang/orbcraft/data/stream'
import{deadlineSignal,retry}from'@dajiaohuang/orbcraft/data/concurrency'
import{fetchWithRetry}from'@dajiaohuang/orbcraft/data/verified'
const WMS='https://wms.gebco.net/mapserv'
// Terrain images: browsers keep an hour and may serve stale for a day; the Vercel CDN keeps a day.
const TERRAIN_CACHE=cacheHeaders({public:true,maxAge:3600,staleWhileRevalidate:86400},{public:true,maxAge:86400})
// DEM and relief byte ranges: only the browser keeps them, for a day; the CDN never stores them.
const RANGE_CACHE=cacheHeaders({maxAge:86400},{noStore:true})
const setHeaders=(res,headers)=>{for(const[name,value]of Object.entries(headers))res.setHeader(name,value)}
const INVALID_TERRAIN='Invalid terrain bounds or image size'
// Read a body under its attempt's signal; a body over the limit throws and is answered with 502.
const readBody=async(response,limit,signal)=>Buffer.from(response.body?await readBoundedStream(response.body,limit,signal):new ArrayBuffer(0))
// Per-attempt deadlines linked to the client's cancellation: each attempt stops the previous attempt's timer; the last stays armed for its body read until cleared.
function attemptDeadlines(cancellation,timeoutMs){
 let current
 return{next(){current?.clear();current=deadlineSignal(timeoutMs,{signal:cancellation.signal});return current.signal},get signal(){return current?.signal??cancellation.signal},clear(){current?.clear()}}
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
 const cancellation=abortOnClose(res),deadlines=attemptDeadlines(cancellation,20000)
 try{
  // One more attempt after a thrown error (unless the client left) or a 5xx, at once and ignoring Retry-After; each attempt has its own 20 s deadline.
  const response=await fetchWithRetry(upstream,{},{signal:cancellation.signal,attempts:2,delayMs:0,maxRetryAfterMs:0,retryStatus:status=>status>=500,
   fetch:(input,init)=>fetch(input,{...init,signal:deadlines.next()})})
  if(!response.ok||!response.headers.get('content-type')?.startsWith('image/'))throw new Error('Terrain upstream unavailable')
  const bytes=await readBody(response,8_000_000,deadlines.signal)
  res.setHeader('Content-Type',response.headers.get('content-type'))
  setHeaders(res,TERRAIN_CACHE)
  res.statusCode=200;res.end(bytes)
 }catch{if(!res.destroyed&&!res.writableEnded){res.statusCode=502;res.end(JSON.stringify({error:'GEBCO terrain service temporarily unavailable'}))}}finally{cancellation.dispose();deadlines.clear()}
}
export async function serveDem(url,req,res){
 if(url.searchParams.get('source')==='etopo')return serveRelief(url,req,res)
 const lat=Number(url.searchParams.get('lat')),lon=Number(url.searchParams.get('lon')),resolution=Number(url.searchParams.get('resolution'))
 const range=parseByteRange(req.headers.range,2_000_000)
 if(!Number.isInteger(lat)||lat< -90||lat>89||!Number.isInteger(lon)||lon< -180||lon>179||![30,90].includes(resolution)||!range){res.statusCode=416;res.end(JSON.stringify({error:'Valid DEM tile and bounded byte range required'}));return}
 const name=`Copernicus_DSM_COG_${resolution===30?'10':'30'}_${lat>=0?'N':'S'}${String(Math.abs(lat)).padStart(2,'0')}_00_${lon>=0?'E':'W'}${String(Math.abs(lon)).padStart(3,'0')}_00_DEM`
 const upstream=`https://copernicus-dem-${resolution}m.s3.amazonaws.com/${name}/${name}.tif`
 const cancellation=abortOnClose(res),deadlines=attemptDeadlines(cancellation,20000)
 try{
  // One more attempt only after a thrown error, unless the client left; each attempt has its own 20 s deadline.
  const response=await retry(()=>fetch(upstream,{headers:rangeRequestHeaders(range.header,req.headers['if-match']),signal:deadlines.next()}),{signal:cancellation.signal,attempts:2})
  if(response.status===404){res.statusCode=404;res.end();return}
  if(response.status===412||response.status===416){await response.body?.cancel();res.statusCode=response.status;res.end();return}
  if(response.status!==206)throw new Error('DEM byte ranges unavailable')
  const bytes=await readBody(response,2_000_001,deadlines.signal)
  relayValidator(response,res)
  res.setHeader('Content-Type','image/tiff');res.setHeader('Content-Range',response.headers.get('content-range'));res.setHeader('Accept-Ranges','bytes');setHeaders(res,RANGE_CACHE);res.statusCode=206;res.end(bytes)
 }catch{if(!res.destroyed&&!res.writableEnded){res.statusCode=502;res.end(JSON.stringify({error:'DEM range temporarily unavailable'}))}}finally{cancellation.dispose();deadlines.clear()}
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
  const response=await fetch(upstream,{headers:rangeRequestHeaders(range.header,req.headers['if-match']),signal})
  if(response.status===404){res.statusCode=404;res.end();return}
  if(response.status===412||response.status===416){await response.body?.cancel();res.statusCode=response.status;res.end();return}
  if(response.status!==206)throw Error('Relief range unavailable')
  const bytes=await readBody(response,2_000_001,signal)
  relayValidator(response,res)
  res.setHeader('Content-Type','image/tiff');res.setHeader('Content-Range',response.headers.get('content-range'));res.setHeader('Accept-Ranges','bytes');setHeaders(res,RANGE_CACHE);res.statusCode=206;res.end(bytes)
 }catch{if(!res.destroyed&&!res.writableEnded){res.statusCode=502;res.end(JSON.stringify({error:'ETOPO relief temporarily unavailable'}))}}finally{cancellation.dispose();deadline.clear()}
}
