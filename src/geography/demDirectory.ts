import{ByteCache}from'@dajiaohuang/orbcraft/data/cache'
import{fetchText}from'@dajiaohuang/orbcraft/data/verified'
// Copernicus DEM tile directories (GLO-30 and GLO-90, whitespace-separated tile names), one shared load per URL; four entries never evict a
// live pair. A transport error or transient status gets one immediate second attempt; a failed load is otherwise retried by the next caller. A caller that aborts leaves at once
// ('detach'), while the load continues and is kept for the next caller.
const directories=ByteCache.count<Set<string>>(4)
export function demDirectory(url:string,signal?:AbortSignal):Promise<Set<string>>{
 return directories.get(url,async()=>new Set((await fetchText(url,{maximumBytes:16_000_000,retry:{attempts:2,delayMs:0},createError:()=>new Error('DEM directory unavailable')})).split(/\s+/).filter(Boolean)),{signal,abandon:'detach'})
}
