/// <reference lib="webworker" />
import{revisionUrl}from'../../shared/geographyAsset'
import{terrainPixels}from'../../shared/paleoTerrain'
import{sampleTerrain,fusedHeight,detailPixels}from'../../shared/terrainDetail'
import{ByteCache}from'@dajiaohuang/orbcraft/data/cache'
import{readMaybeGzip}from'@dajiaohuang/orbcraft/data/stream'
import{antimeridianOffset}from'@dajiaohuang/orbcraft'
// Bodies are capped at 32 MB as transmitted (published grids are at most 4.4 MB gzip, 8.3 MB decoded); decoded bytes must be exactly one grid.
// At most four grids; a 0.25° grid with its ice field is about 8.3 MB, so the byte budget never evicts first.
const cache=new ByteCache<Float32Array>(64_000_000,values=>values.byteLength,{maxEntries:4})
let latest=0
// Ocean mask of the last global grid computed here, so a view-only request can refine detail without regenerating that grid.
let computed:{key:string;ocean:Uint8Array;width:number;height:number;oceanCells:number}|undefined
let detailController:AbortController|undefined
function grid(url:string,width:number,height:number){
 return cache.get({resource:url,version:'',part:''},async()=>{const response=await fetch(url);if(!response.ok)throw Error('Paleo-terrain unavailable');const bytes=await readMaybeGzip(response.body,{maximumEncodedBytes:32_000_000,maximumBytes:width*height*8});if(bytes.byteLength!==width*height*8)throw Error('Invalid terrain dimensions');const values=new Float32Array(bytes);if(values.some(v=>!Number.isFinite(v)))throw Error('Invalid terrain values');return values})
}
self.onmessage=async(event:MessageEvent)=>{
 const m=event.data;latest=m.id;detailController?.abort()
 if(m.cancel)return
 try{
  const url=(bp:number)=>revisionUrl(`${m.baseUrl}/${bp}.bin.gz`,m.revision)
  const[a,b]=await Promise.all([grid(url(m.a),m.width,m.height),grid(url(m.b),m.width,m.height)])
  if(latest!==m.id)return
  const key=[m.a,m.b,m.mix,m.waterOffset,m.baseUrl,m.revision,m.width,m.height].join('|')
  let result=m.reuse&&computed?.key===key?computed:undefined
  // `final` marks a reply with no detail patch to follow.
  if(result)self.postMessage({id:m.id,reused:true,oceanCells:result.oceanCells,final:!m.detail})
  else{const made=terrainPixels(a,b,m.mix,m.width,m.height,m.waterOffset);result=computed={key,ocean:made.ocean,width:made.width,height:made.height,oceanCells:made.oceanCells};self.postMessage({id:m.id,pixels:made.pixels,width:made.width,height:made.height,oceanCells:made.oceanCells,final:!m.detail},[made.pixels.buffer])}
  const ocean=result.ocean
  if(!m.detail)return
  const controller=new AbortController();detailController=controller
  try{
   const{readRelief,refineLand}=await import('../geography/relief')
   const d=m.detail,base=await grid(url(0),m.width,m.height);let modern=await readRelief(d.bounds,d.width,d.height,d.resolution,d.apiUrl,d.bedTiles,controller.signal),used30=0,used90=0
   if(d.land){const bed=modern,refined=await refineLand(modern,d.bounds,d.width,d.height,d.land,controller.signal);modern=refined.values;used30=refined.used30;used90=refined.used90
    for(let y=0;y<d.height;y++)for(let x=0;x<d.width;x++){const lon=d.bounds[0]+(x+.5)/d.width*(d.bounds[2]-d.bounds[0]),lat=d.bounds[3]-(y+.5)/d.height*(d.bounds[3]-d.bounds[1]);if(sampleTerrain(base,m.width,m.height,lon,lat,m.width*m.height)>=1)modern[y*d.width+x]=bed[y*d.width+x]}
   }
   if(latest!==m.id)return
   const heights=new Float32Array(d.width*d.height),ice=new Float32Array(heights.length),boundary=new Uint8Array(heights.length),nodes=m.width*m.height
   for(let y=0;y<d.height;y++)for(let x=0;x<d.width;x++){
    const i=y*d.width+x,lon=d.bounds[0]+(x+.5)/d.width*(d.bounds[2]-d.bounds[0]),lat=d.bounds[3]-(y+.5)/d.height*(d.bounds[3]-d.bounds[1]),value=(field:Float32Array,offset=0)=>sampleTerrain(field,m.width,m.height,lon,lat,offset)
    const surface=value(a)+(value(b)-value(a))*m.mix,thickness=Math.max(0,value(a,nodes)+(value(b,nodes)-value(a,nodes))*m.mix)
    heights[i]=fusedHeight(modern[i],surface,thickness,value(base),Math.max(0,value(base,nodes)),m.waterOffset);ice[i]=thickness
    const cx=Math.min(result.width-1,Math.floor(antimeridianOffset(lon)/360*result.width)),cy=Math.max(0,Math.min(result.height-1,Math.floor((90-lat)/180*result.height)))
    boundary[i]=ocean[cy*result.width+cx]
   }
   const fine=detailPixels(heights,ice,d.width,d.height,d.bounds,boundary)
   if(latest===m.id)self.postMessage({id:m.id,detail:true,bounds:d.bounds,resolution:d.resolution,used30,used90,...fine},[fine.pixels.buffer])
  }catch{if(latest===m.id&&!controller.signal.aborted)self.postMessage({id:m.id,detail:true,error:true})}
 }catch{if(latest===m.id)self.postMessage({id:m.id,error:true})}
}
