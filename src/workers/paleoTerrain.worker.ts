/// <reference lib="webworker" />
import{revisionUrl}from'../../shared/geographyAsset'
import{decodeIceGrid,loadEpochKernel}from'@dajiaohuang/orbcraft/terrain/epochs'
import{terrainPixels}from'../../shared/paleoTerrain'
import{sampleTerrain,fusedHeight,detailPixels}from'../../shared/terrainDetail'
import{ByteCache,memoLast}from'@dajiaohuang/orbcraft/data/cache'
import{readMaybeGzip}from'@dajiaohuang/orbcraft/data/stream'
import{EARTH_RADIUS_M}from'../../shared/earth'
import{antimeridianOffset}from'@dajiaohuang/orbcraft'
import{serveWorkerRpc}from'@dajiaohuang/orbcraft/render/worker'
// Bodies are capped at 32 MB as transmitted (published grids are at most 4.4 MB gzip, 8.3 MB decoded); decoded bytes must be exactly one grid.
// At most four grids; a 0.25° grid with its ice field is about 8.3 MB, so the byte budget never evicts first.
const cache=new ByteCache<Float32Array,string>(64_000_000,values=>values.byteLength,{maxEntries:4})
// The last global grid computed here, keyed by its inputs, so a view-only request can refine detail without regenerating that grid.
// Its pixels are transferred to the page; the ocean mask stays for the detail patch.
let generated=false
// Orbcraft's epoch kernel is a chunk of its own (0.42) that a first large paint would only start loading, painting with the
// TypeScript reference meanwhile. The first request loads and compiles it (0.45), with the small optimising run of 0.47, while
// its grids download, and the first paint waits for it: the same pixels, faster (scripts/perf/paleo-kernel.ts: 1441 × 721
// first paint 65.9 → 48.3 ms, 361 × 181 11.4 → 7.5 ms). A page that never asks for a paleo grid never fetches the chunk.
// Without WebAssembly, or if the chunk fails, it paints as before.
let kernel:Promise<boolean>|undefined
const computed=memoLast((_key:string,a:Float32Array,b:Float32Array,mix:number,width:number,height:number,waterOffset:number)=>{generated=true;return terrainPixels(a,b,mix,width,height,waterOffset)},(previous,next)=>previous[0]===next[0])
// Requests follow WorkerRpc. The page cancels a superseded request only after posting the newer one, which has by then joined the
// grid loads it needs. A grid load is shared by every request that needs it and is aborted only once none does (the default 'abort'):
// a superseded epoch stops downloading, while a grid the newest request also brackets keeps loading.
function grid(url:string,width:number,height:number,signal:AbortSignal){
 return cache.get(url,async signal=>{const response=await fetch(url,{signal});if(!response.ok)throw Error('Paleo-terrain unavailable');const bytes=await readMaybeGzip(response.body,{maximumEncodedBytes:32_000_000,maximumBytes:width*height*8,signal});return decodeIceGrid(bytes,width,height)},{signal})
}
// The global grid is a progress reply when a detail patch follows, otherwise the result; a failed patch is a result with `error`.
serveWorkerRpc<any,any>(async(m,{signal,progress})=>{
  const url=(bp:number)=>revisionUrl(`${m.baseUrl}/${bp}.bin.gz`,m.revision)
  const grids=Promise.all([grid(url(m.a),m.width,m.height,signal),grid(url(m.b),m.width,m.height,signal)])
  kernel??=loadEpochKernel({compile:true}).catch(()=>false)
  const[[a,b]]=await Promise.all([grids,kernel])
  signal.throwIfAborted()
  const key=[m.a,m.b,m.mix,m.waterOffset,m.baseUrl,m.revision,m.width,m.height].join('|')
  // Reuse only when the page still shows that grid; otherwise its pixels are regenerated and sent again.
  if(!m.reuse)computed.clear()
  generated=false
  const result=computed(key,a,b,m.mix,m.width,m.height,m.waterOffset)
  const global=generated?{pixels:result.pixels,width:result.width,height:result.height,oceanCells:result.oceanCells}:{reused:true,oceanCells:result.oceanCells}
  if(!m.detail)return global
  progress(global,generated?[result.pixels.buffer]:[])
  const ocean=result.ocean
  try{
   const{readRelief,refineLand}=await import('../geography/relief')
   const d=m.detail,base=await grid(url(0),m.width,m.height,signal);let modern=await readRelief(d.bounds,d.width,d.height,d.resolution,d.apiUrl,d.bedTiles,signal),used30=0,used90=0
   if(d.land){const bed=modern,refined=await refineLand(modern,d.bounds,d.width,d.height,d.land,signal);modern=refined.values;used30=refined.used30;used90=refined.used90
    for(let y=0;y<d.height;y++)for(let x=0;x<d.width;x++){const lon=d.bounds[0]+(x+.5)/d.width*(d.bounds[2]-d.bounds[0]),lat=d.bounds[3]-(y+.5)/d.height*(d.bounds[3]-d.bounds[1]);if(sampleTerrain(base,m.width,m.height,lon,lat,m.width*m.height)>=1)modern[y*d.width+x]=bed[y*d.width+x]}
   }
   signal.throwIfAborted()
   const heights=new Float32Array(d.width*d.height),ice=new Float32Array(heights.length),boundary=new Uint8Array(heights.length),nodes=m.width*m.height
   for(let y=0;y<d.height;y++)for(let x=0;x<d.width;x++){
    const i=y*d.width+x,lon=d.bounds[0]+(x+.5)/d.width*(d.bounds[2]-d.bounds[0]),lat=d.bounds[3]-(y+.5)/d.height*(d.bounds[3]-d.bounds[1]),value=(field:Float32Array,offset=0)=>sampleTerrain(field,m.width,m.height,lon,lat,offset)
    const surface=value(a)+(value(b)-value(a))*m.mix,thickness=Math.max(0,value(a,nodes)+(value(b,nodes)-value(a,nodes))*m.mix)
    heights[i]=fusedHeight(modern[i],surface,thickness,value(base),Math.max(0,value(base,nodes)),m.waterOffset);ice[i]=thickness
    const cx=Math.min(result.width-1,Math.floor(antimeridianOffset(lon)/360*result.width)),cy=Math.max(0,Math.min(result.height-1,Math.floor((90-lat)/180*result.height)))
    boundary[i]=ocean[cy*result.width+cx]
   }
   const fine=detailPixels(heights,ice,d.width,d.height,d.bounds,boundary,{radiusM:EARTH_RADIUS_M})
   return{detail:true,bounds:d.bounds,resolution:d.resolution,used30,used90,...fine}
  }catch{signal.throwIfAborted();return{detail:true,error:true}}
},{transfer:result=>{const{pixels}=result as{pixels?:Uint8Array};return pixels?[pixels.buffer]:[]}})
