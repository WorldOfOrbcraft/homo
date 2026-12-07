import{revisionUrl}from'../../shared/geographyAsset'
import type{MultiLineString}from'geojson'
import type{Bounds,GeographySource}from'../../shared/geography'
import{decodeCoast}from'../../shared/coastBinary'
import{adjacentCoastTiles,coastTileNames}from'../../shared/coastTiles'
import{ByteCache}from'@dajiaohuang/orbcraft/data/cache'
import{mapBounded}from'@dajiaohuang/orbcraft/data/concurrency'
import{readMaybeGzip}from'@dajiaohuang/orbcraft/data/stream'
import{fetchJson}from'@dajiaohuang/orbcraft/data/verified'
// Coastline bodies are capped at 16 MB as transmitted and 64 MB decoded (published tiles are at most 0.9 MB gzip, 6 MB decoded).
// The budget estimates retained geometry at 80 bytes per vertex.
const cache=new ByteCache<MultiLineString>(32_000_000,geometry=>geometry.coordinates.reduce((n,line)=>n+line.length*80,0))
// One shared index load per revisioned URL, the latest eight kept; a failed load is retried by the next coastlineChunks call.
// A caller that aborts leaves at once ('detach'), while the index load continues and is kept for the next caller.
const indexes=ByteCache.count<{files:string[]}>(8)
export function loadCoast(url:string,signal?:AbortSignal):Promise<MultiLineString>{
 return cache.get(url,async signal=>{const response=await fetch(url,{signal});if(!response.ok)throw new Error('Coastline load failed');const bytes=new Uint8Array(await readMaybeGzip(response.body,{maximumEncodedBytes:16_000_000,maximumBytes:64_000_000,signal}));const geometry=(bytes[0]===72&&bytes[1]===67?decodeCoast(bytes):JSON.parse(new TextDecoder().decode(bytes))) as MultiLineString;if(geometry.type!=='MultiLineString')throw new Error('Invalid coastline geometry');return geometry},{signal})
}
export async function coastlineChunks(source:GeographySource,bounds:Bounds,zoom:number,signal:AbortSignal):Promise<MultiLineString[]>{
 const base=source.data.tileBaseUrl;if(!base)return[]
 if(zoom<4)return[await loadCoast(revisionUrl(source.data.overviewPackedUrl??base+'/overview.json.gz',source.updatedAt),signal)]
 const indexUrl=revisionUrl(source.data.tileIndexUrl!,source.updatedAt)
 const index=await indexes.get(indexUrl,()=>fetchJson<{files:string[]}>(indexUrl,{maximumBytes:4_000_000,validate:value=>{if(!Array.isArray((value as {files?:unknown})?.files))throw Error('Invalid index')},createError:()=>new Error('Coastline index failed')}),{signal,abandon:'detach'}),available=new Set(index.files),urls=new Set<string>()
 for(const name of coastTileNames(bounds))if(available.has(name))urls.add(revisionUrl(base+'/'+name,source.updatedAt))
 const list=[...urls];if(list.length>160)return[await loadCoast(revisionUrl(source.data.overviewPackedUrl??base+'/overview.json.gz',source.updatedAt),signal)]
 return mapBounded(list,6,url=>loadCoast(url,signal),signal)
}
export async function prefetchCoast(source:GeographySource,bounds:Bounds,zoom:number,signal:AbortSignal){
 if(zoom<4||!source.data.tileBaseUrl||!source.data.tileIndexUrl||signal.aborted)return
 // Prefetch waits only on an index load in flight or already successful; it never starts or retries one.
 const indexUrl=revisionUrl(source.data.tileIndexUrl,source.updatedAt)
 const index=indexes.peek(indexUrl)??(indexes.loading(indexUrl)?await indexes.get(indexUrl,()=>Promise.reject(new Error('Coastline index not loading')),{signal,abandon:'detach'}):undefined);if(!index||signal.aborted)return
 await mapBounded(adjacentCoastTiles(bounds,new Set(index.files)),2,name=>loadCoast(revisionUrl(source.data.tileBaseUrl+'/'+name,source.updatedAt),signal),signal)
}
