import{elevationTiffs}from'./openElevationTiff'
import{ByteCache}from'@dajiaohuang/orbcraft/data/cache'
import{lazyOnce,type Lazy}from'@dajiaohuang/orbcraft/data/concurrency'
import type{Bounds}from'../../shared/geography'
import{wrapLongitude}from'@dajiaohuang/orbcraft'
const demFiles=elevationTiffs(12,64),reliefFiles=elevationTiffs(6,64,'ETOPO_2022_v1')
// Three fused rasters; at the 1536-pixel detail limit each is about 9.4 MB, so the byte budget never evicts first.
const rasters=new ByteCache<Float32Array>(48_000_000,values=>values.byteLength,{maxEntries:3})
// One shared directory load per URL; a failed load is retried by the next caller.
const indexes=new Map<string,Lazy<Set<string>>>()
export async function refineLand(values:Float32Array,bounds:Bounds,width:number,height:number,config:{url30:string;url90:string},signal:AbortSignal){
 const index=(url:string)=>{if(!indexes.has(url))indexes.set(url,lazyOnce(async()=>{const r=await fetch(url);if(!r.ok)throw Error('DEM index unavailable');return new Set((await r.text()).split(/\s+/))}));return indexes.get(url)!()}
 const[i30,i90]=await Promise.all([index(config.url30),index(config.url90)]),output=values.slice(),[west,south,east,north]=bounds;let used30=0,used90=0,failed=0
 for(let lat=Math.floor(south);lat<Math.ceil(north);lat++)for(let lon=Math.floor(west);lon<Math.ceil(east);lon++){
  signal.throwIfAborted();const normalized=wrapLongitude(lon)
  const name=(resolution:number)=>`Copernicus_DSM_COG_${resolution===30?'10':'30'}_${lat>=0?'N':'S'}${String(Math.abs(lat)).padStart(2,'0')}_00_${normalized>=0?'E':'W'}${String(Math.abs(normalized)).padStart(3,'0')}_00_DEM`
  const choices=([30,90] as const).filter(r=>(r===30?i30:i90).has(name(r)))
  const l=Math.max(west,lon),r=Math.min(east,lon+1),s=Math.max(south,lat),n=Math.min(north,lat+1),x0=Math.max(0,Math.floor((l-west)/(east-west)*width)),x1=Math.min(width,Math.ceil((r-west)/(east-west)*width)),y0=Math.max(0,Math.floor((north-n)/(north-south)*height)),y1=Math.min(height,Math.ceil((north-s)/(north-south)*height))
  for(const resolution of choices){const url=new URL('/api/dem',self.location.origin);url.search=new URLSearchParams({lat:String(lat),lon:String(normalized),resolution:String(resolution)}).toString();const href=url.href
   try{const tiff=await demFiles.open(href,signal),raster=await tiff.readRasters({bbox:[l-lon+normalized,s,r-lon+normalized,n],width:x1-x0,height:y1-y0,interleave:true,samples:[0],resampleMethod:'bilinear',signal}) as unknown as Float32Array
    for(let y=0;y<y1-y0;y++)for(let x=0;x<x1-x0;x++){const i=(y0+y)*width+x0+x,v=Number(raster[y*(x1-x0)+x]);if(values[i]>0&&Number.isFinite(v)&&v>0&&v<10000)output[i]=v}
    if(resolution===30)used30++;else used90++;break
   }catch{demFiles.forget(href);signal.throwIfAborted();failed++}
  }
 }
 return{values:output,used30,used90,failed}
}
export function readRelief(bounds:Bounds,width:number,height:number,resolution:15|60,apiUrl:string,bedTiles:string[],signal:AbortSignal){
 return rasters.get({resource:[...bounds,width,height,resolution,apiUrl].join('|'),version:'',part:''},load=>fuseRelief(bounds,width,height,resolution,apiUrl,bedTiles,load),{signal})
}
async function fuseRelief(bounds:Bounds,width:number,height:number,resolution:15|60,apiUrl:string,bedTiles:string[],signal:AbortSignal){
 const[west,south,east,north]=bounds,values=new Float32Array(width*height).fill(NaN),step=resolution===15?15:360
 for(let world=Math.floor((west+180)/360);world<=Math.floor((east+180-.000001)/360);world++){
  const left=Math.max(west,world*360-180),right=Math.min(east,world*360+180)
  for(let tx=resolution===15?Math.floor((left-world*360)/step)*step:-180;tx<right-world*360;tx+=step){
   for(let bottom=resolution===15?Math.floor(south/15)*15:-90;bottom<north;bottom+=resolution===15?15:180){
    signal.throwIfAborted();const tileWest=resolution===15?tx:-180,tileEast=resolution===15?tx+15:180,tileSouth=bottom,tileNorth=resolution===15?bottom+15:90
    const l=Math.max(left,tileWest+world*360),r=Math.min(right,tileEast+world*360),s=Math.max(south,tileSouth),n=Math.min(north,tileNorth);if(l>=r||s>=n)continue
    const x0=Math.max(0,Math.floor((l-west)/(east-west)*width)),x1=Math.min(width,Math.ceil((r-west)/(east-west)*width)),y0=Math.max(0,Math.floor((north-n)/(north-south)*height)),y1=Math.min(height,Math.ceil((north-s)/(north-south)*height))
    const variant=bedTiles.includes(`${tileNorth},${tileWest}`)?'bed':'surface',url=new URL(apiUrl,self.location.origin);url.searchParams.set('resolution',String(resolution));url.searchParams.set('lat',String(tileNorth));url.searchParams.set('lon',String(tileWest));url.searchParams.set('variant',variant)
    const href=url.href
    try{
     const tiff=await reliefFiles.open(href,signal),raster=await tiff.readRasters({bbox:[l-world*360,s,r-world*360,n],width:x1-x0,height:y1-y0,interleave:true,samples:[0],resampleMethod:'bilinear',signal}) as unknown as Float32Array
     for(let y=0;y<y1-y0;y++)for(let x=0;x<x1-x0;x++){const value=Number(raster[y*(x1-x0)+x]);if(Number.isFinite(value)&&value> -12000&&value<10000)values[(y0+y)*width+x0+x]=value}
    }catch(error){reliefFiles.forget(href);throw error}
   }
  }
 }
 signal.throwIfAborted();if(values.some(v=>!Number.isFinite(v)))throw Error('Incomplete fine relief coverage')
 return values
}
