import type{MultiLineString}from'geojson'
import type{Bounds,GeographySource}from'../../shared/geography'
const cache=new Map<string,Promise<MultiLineString>>()
export async function loadCoast(url:string,signal?:AbortSignal):Promise<MultiLineString>{
 if(!cache.has(url)){
  if(cache.size>100)cache.delete(cache.keys().next().value!)
  cache.set(url,(async()=>{const response=await fetch(url,{signal});if(!response.ok)throw new Error('Coastline load failed');const bytes=new Uint8Array(await response.arrayBuffer());const text=bytes[0]===31&&bytes[1]===139?await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).text():new TextDecoder().decode(bytes);const geometry=JSON.parse(text) as MultiLineString;if(geometry.type!=='MultiLineString')throw new Error('Invalid coastline geometry');return geometry})().catch(error=>{cache.delete(url);throw error}))
 }
 return cache.get(url)!
}
export async function coastlineChunks(source:GeographySource,bounds:Bounds,zoom:number,signal:AbortSignal):Promise<MultiLineString[]>{
 const base=source.data.tileBaseUrl;if(!base)return[]
 if(zoom<4)return[await loadCoast(base+'/overview.json.gz')]
 const response=await fetch(source.data.tileIndexUrl!,{signal});if(!response.ok)throw new Error('Coastline index failed');const index=await response.json() as{files:string[]};const available=new Set(index.files),urls=new Set<string>()
 const[west,south,east,north]=bounds
 for(let x=Math.floor((west+180)/5);x<=Math.floor((east+180)/5);x++)for(let y=Math.max(0,Math.floor((south+90)/5));y<=Math.min(35,Math.floor((north+90)/5));y++){const name=`${((x%72)+72)%72}-${y}.json.gz`;if(available.has(name))urls.add(base+'/'+name)}
 const list=[...urls];if(list.length>160)return[await loadCoast(base+'/overview.json.gz')]
 const geometries:MultiLineString[]=[];let cursor=0
 await Promise.all(Array.from({length:Math.min(6,list.length)},async()=>{while(cursor<list.length){if(signal.aborted)throw new DOMException('Aborted','AbortError');const url=list[cursor++];geometries.push(await loadCoast(url))}}))
 return geometries
}
