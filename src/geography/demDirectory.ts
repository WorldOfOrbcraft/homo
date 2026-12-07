import{ByteCache}from'@dajiaohuang/orbcraft/data/cache'
import{retry}from'@dajiaohuang/orbcraft/data/concurrency'
import{readBoundedStream}from'@dajiaohuang/orbcraft/data/stream'
// Copernicus DEM tile directories (GLO-30 and GLO-90, whitespace-separated tile names), one shared load per URL; four entries never evict a
// live pair. A failed load gets one immediate second attempt and is otherwise retried by the next caller. A caller that aborts leaves at once
// ('detach'), while the load continues and is kept for the next caller.
const directories=ByteCache.count<Set<string>>(4)
export function demDirectory(url:string,signal?:AbortSignal):Promise<Set<string>>{
 return directories.get(url,()=>retry(async()=>{
  const response=await fetch(url);if(!response.ok||!response.body){await response.body?.cancel().catch(()=>undefined);throw new Error('DEM directory unavailable')}
  return new Set(new TextDecoder().decode(await readBoundedStream(response.body,16_000_000)).split(/\s+/).filter(Boolean))
 },{attempts:2}),{signal,abandon:'detach'})
}
