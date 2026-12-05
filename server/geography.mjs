import{parseBbox}from'@dajiaohuang/orbcraft/server'
const WMS='https://wms.gebco.net/mapserv'
const INVALID_TERRAIN='Invalid terrain bounds or image size'
function downstreamCancellation(res){const controller=new AbortController(),close=()=>{if(!res.writableEnded)controller.abort()};res.once('close',close);return{signal:controller.signal,dispose:()=>res.off('close',close)}}
function upstreamRangeHeaders(req,range){
 const headers={Range:range},etag=req.headers['if-match']
 if(typeof etag==='string'&&/^"[\x21\x23-\x7e\x80-\xff]*"$/.test(etag))headers['If-Match']=etag
 return headers
}
function relayRangeValidator(response,res){
 const etag=response.headers.get('etag')
 if(etag)res.setHeader('ETag',etag)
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
 const cancellation=downstreamCancellation(res)
 try{
  let response
  for(let attempt=0;attempt<2;attempt++){cancellation.signal.throwIfAborted();try{response=await fetch(upstream,{signal:AbortSignal.any([cancellation.signal,AbortSignal.timeout(20000)])});if(response.status>=500&&attempt===0){await response.body?.cancel();continue}break}catch(error){if(attempt||cancellation.signal.aborted)throw error}}
  if(!response?.ok||!response.headers.get('content-type')?.startsWith('image/'))throw new Error('Terrain upstream unavailable')
  const bytes=Buffer.from(await response.arrayBuffer())
  if(bytes.length>8_000_000)throw new Error('Terrain response too large')
  res.setHeader('Content-Type',response.headers.get('content-type'))
  res.setHeader('Cache-Control','public, max-age=3600, stale-while-revalidate=86400')
  res.setHeader('Vercel-CDN-Cache-Control','public, max-age=86400')
  res.statusCode=200;res.end(bytes)
 }catch{if(!res.destroyed&&!res.writableEnded){res.statusCode=502;res.end(JSON.stringify({error:'GEBCO terrain service temporarily unavailable'}))}}finally{cancellation.dispose()}
}
export async function serveDem(url,req,res){
 if(url.searchParams.get('source')==='etopo')return serveRelief(url,req,res)
 const lat=Number(url.searchParams.get('lat')),lon=Number(url.searchParams.get('lon')),resolution=Number(url.searchParams.get('resolution'))
 const range=req.headers.range,match=typeof range==='string'?/^bytes=(\d+)-(\d+)$/.exec(range):null
 if(!Number.isInteger(lat)||lat< -90||lat>89||!Number.isInteger(lon)||lon< -180||lon>179||![30,90].includes(resolution)||!match||!Number.isSafeInteger(Number(match[1]))||!Number.isSafeInteger(Number(match[2]))||Number(match[2])<Number(match[1])||Number(match[2])-Number(match[1])>2_000_000){res.statusCode=416;res.end(JSON.stringify({error:'Valid DEM tile and bounded byte range required'}));return}
 const name=`Copernicus_DSM_COG_${resolution===30?'10':'30'}_${lat>=0?'N':'S'}${String(Math.abs(lat)).padStart(2,'0')}_00_${lon>=0?'E':'W'}${String(Math.abs(lon)).padStart(3,'0')}_00_DEM`
 const upstream=`https://copernicus-dem-${resolution}m.s3.amazonaws.com/${name}/${name}.tif`
 const cancellation=downstreamCancellation(res)
 try{
  let response
  for(let attempt=0;attempt<2;attempt++){cancellation.signal.throwIfAborted();try{response=await fetch(upstream,{headers:upstreamRangeHeaders(req,range),signal:AbortSignal.any([cancellation.signal,AbortSignal.timeout(20000)])});break}catch(error){if(attempt||cancellation.signal.aborted)throw error}}
  if(response?.status===404){res.statusCode=404;res.end();return}
  if(response?.status===412||response?.status===416){await response.body?.cancel();res.statusCode=response.status;res.end();return}
  if(response?.status!==206)throw new Error('DEM byte ranges unavailable')
  const bytes=Buffer.from(await response.arrayBuffer());if(bytes.length>2_000_001)throw new Error('DEM range too large')
  relayRangeValidator(response,res)
  res.setHeader('Content-Type','image/tiff');res.setHeader('Content-Range',response.headers.get('content-range'));res.setHeader('Accept-Ranges','bytes');res.setHeader('Cache-Control','private, max-age=86400');res.setHeader('Vercel-CDN-Cache-Control','no-store');res.statusCode=206;res.end(bytes)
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
 let upstream;const range=req.headers.range,match=typeof range==='string'?/^bytes=(\d+)-(\d+)$/.exec(range):null
 try{upstream=reliefUrl(url);if(!match||!Number.isSafeInteger(Number(match[1]))||!Number.isSafeInteger(Number(match[2]))||Number(match[2])<Number(match[1])||Number(match[2])-Number(match[1])>2_000_000)throw Error('Invalid range')}catch{res.statusCode=416;res.end(JSON.stringify({error:'Valid relief tile and bounded byte range required'}));return}
 const cancellation=downstreamCancellation(res)
 try{
  const response=await fetch(upstream,{headers:upstreamRangeHeaders(req,range),signal:AbortSignal.any([cancellation.signal,AbortSignal.timeout(25000)])})
  if(response.status===404){res.statusCode=404;res.end();return}
  if(response.status===412||response.status===416){await response.body?.cancel();res.statusCode=response.status;res.end();return}
  if(response.status!==206)throw Error('Relief range unavailable')
  const bytes=Buffer.from(await response.arrayBuffer());if(bytes.length>2_000_001)throw Error('Range too large')
  relayRangeValidator(response,res)
  res.setHeader('Content-Type','image/tiff');res.setHeader('Content-Range',response.headers.get('content-range'));res.setHeader('Accept-Ranges','bytes');res.setHeader('Cache-Control','private, max-age=86400');res.setHeader('Vercel-CDN-Cache-Control','no-store');res.statusCode=206;res.end(bytes)
 }catch{if(!res.destroyed&&!res.writableEnded){res.statusCode=502;res.end(JSON.stringify({error:'ETOPO relief temporarily unavailable'}))}}finally{cancellation.dispose()}
}
