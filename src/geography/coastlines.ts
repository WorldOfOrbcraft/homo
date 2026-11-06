import type{MultiLineString}from'geojson'
import type{Bounds,GeographySource}from'../../shared/geography'
import{decodeCoast}from'../../shared/coastBinary'
const cache=new Map<string,Promise<MultiLineString>>()
const sizes=new Map<string,number>();let cacheBytes=0
const indexes=new Map<string,Promise<{files:string[]}>>()
export async function loadCoast(url:string,signal?:AbortSignal):Promise<MultiLineString>{
 if(!cache.has(url)){
  cache.set(url,(async()=>{const response=await fetch(url,{signal});if(!response.ok)throw new Error('Coastline load failed');let bytes=new Uint8Array(await response.arrayBuffer());if(bytes[0]===31&&bytes[1]===139)bytes=new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());const geometry=(bytes[0]===72&&bytes[1]===67?decodeCoast(bytes):JSON.parse(new TextDecoder().decode(bytes))) as MultiLineString;if(geometry.type!=='MultiLineString')throw new Error('Invalid coastline geometry');const size=geometry.coordinates.reduce((n,line)=>n+line.length*80,0);sizes.set(url,size);cacheBytes+=size;while(cacheBytes>32_000_000&&sizes.size){const oldest=sizes.keys().next().value!;cacheBytes-=sizes.get(oldest)!;sizes.delete(oldest);cache.delete(oldest)}return geometry})().catch(error=>{cache.delete(url);throw error}))
 }
 return cache.get(url)!
}
export async function coastlineChunks(source:GeographySource,bounds:Bounds,zoom:number,signal:AbortSignal):Promise<MultiLineString[]>{
 const base=source.data.tileBaseUrl;if(!base)return[]
 if(zoom<4)return[await loadCoast(source.data.overviewPackedUrl??base+'/overview.json.gz')]
 const indexUrl=source.data.tileIndexUrl!;if(!indexes.has(indexUrl))indexes.set(indexUrl,fetch(indexUrl).then(async response=>{if(!response.ok)throw new Error('Coastline index failed');return await response.json() as{files:string[]}}).catch(error=>{indexes.delete(indexUrl);throw error}))
 const index=await indexes.get(indexUrl)!,available=new Set(index.files),urls=new Set<string>()
 const[west,south,east,north]=bounds
 for(let x=Math.floor((west+180)/5);x<=Math.floor((east+180)/5);x++)for(let y=Math.max(0,Math.floor((south+90)/5));y<=Math.min(35,Math.floor((north+90)/5));y++){const name=`${((x%72)+72)%72}-${y}.json.gz`;if(available.has(name))urls.add(base+'/'+name)}
 const list=[...urls];if(list.length>160)return[await loadCoast(source.data.overviewPackedUrl??base+'/overview.json.gz')]
 const geometries:MultiLineString[]=[];let cursor=0
 await Promise.all(Array.from({length:Math.min(6,list.length)},async()=>{while(cursor<list.length){if(signal.aborted)throw new DOMException('Aborted','AbortError');const url=list[cursor++];geometries.push(await loadCoast(url))}}))
 return geometries
}
