import{revisionUrl}from'../../shared/geographyAsset'
import type{MultiLineString}from'geojson'
import type{Bounds,GeographySource}from'../../shared/geography'
import{decodeCoast}from'../../shared/coastBinary'
import{adjacentCoastTiles}from'../../shared/coastTiles'
import{ByteCache}from'@dajiaohuang/orbcraft/data/cache'
import{lazyOnce,mapBounded,type Lazy}from'@dajiaohuang/orbcraft/data/concurrency'
import{readMaybeGzip}from'@dajiaohuang/orbcraft/data/stream'
// Coastline bodies are capped at 16 MB as transmitted and 64 MB decoded (published tiles are at most 0.9 MB gzip, 6 MB decoded).
// The budget estimates retained geometry at 80 bytes per vertex.
const cache=new ByteCache<MultiLineString>(32_000_000,geometry=>geometry.coordinates.reduce((n,line)=>n+line.length*80,0))
// One shared index load per URL; a failed load is retried by the next coastlineChunks call.
const indexes=new Map<string,Lazy<{files:string[]}>>()
export function loadCoast(url:string,signal?:AbortSignal):Promise<MultiLineString>{
 return cache.get({resource:url,version:'',part:''},async signal=>{const response=await fetch(url,{signal});if(!response.ok)throw new Error('Coastline load failed');const bytes=new Uint8Array(await readMaybeGzip(response.body,{maximumEncodedBytes:16_000_000,maximumBytes:64_000_000,signal}));const geometry=(bytes[0]===72&&bytes[1]===67?decodeCoast(bytes):JSON.parse(new TextDecoder().decode(bytes))) as MultiLineString;if(geometry.type!=='MultiLineString')throw new Error('Invalid coastline geometry');return geometry},{signal})
}
export async function coastlineChunks(source:GeographySource,bounds:Bounds,zoom:number,signal:AbortSignal):Promise<MultiLineString[]>{
 const base=source.data.tileBaseUrl;if(!base)return[]
 if(zoom<4)return[await loadCoast(revisionUrl(source.data.overviewPackedUrl??base+'/overview.json.gz',source.updatedAt),signal)]
 const indexUrl=revisionUrl(source.data.tileIndexUrl!,source.updatedAt);if(!indexes.has(indexUrl))indexes.set(indexUrl,lazyOnce(async()=>{const response=await fetch(indexUrl);if(!response.ok)throw new Error('Coastline index failed');return await response.json() as{files:string[]}}))
 const index=await indexes.get(indexUrl)!(),available=new Set(index.files),urls=new Set<string>()
 const[west,south,east,north]=bounds
 for(let x=Math.floor((west+180)/5);x<=Math.floor((east+180)/5);x++)for(let y=Math.max(0,Math.floor((south+90)/5));y<=Math.min(35,Math.floor((north+90)/5));y++){const name=`${((x%72)+72)%72}-${y}.json.gz`;if(available.has(name))urls.add(revisionUrl(base+'/'+name,source.updatedAt))}
 const list=[...urls];if(list.length>160)return[await loadCoast(revisionUrl(source.data.overviewPackedUrl??base+'/overview.json.gz',source.updatedAt),signal)]
 return mapBounded(list,6,url=>loadCoast(url,signal),signal)
}
export async function prefetchCoast(source:GeographySource,bounds:Bounds,zoom:number,signal:AbortSignal){
 if(zoom<4||!source.data.tileBaseUrl||!source.data.tileIndexUrl||signal.aborted)return
 // Prefetch waits only on an index load in flight or already successful; it never starts or retries one.
 const index=await indexes.get(revisionUrl(source.data.tileIndexUrl,source.updatedAt))?.peek();if(!index||signal.aborted)return
 await mapBounded(adjacentCoastTiles(bounds,new Set(index.files)),2,name=>loadCoast(revisionUrl(source.data.tileBaseUrl+'/'+name,source.updatedAt),signal),signal)
}
