import{fromCustomClient}from'geotiff'
import{CogClient}from'./CogClient'
import type{Bounds}from'../../shared/geography'
const files=new Map<string,ReturnType<typeof fromCustomClient>>(),rasters=new Map<string,Float32Array>()
const options={allowFullFile:false,blockSize:65536,cacheSize:64}
const indexes=new Map<string,Promise<Set<string>>>()
export async function refineLand(values:Float32Array,bounds:Bounds,width:number,height:number,config:{url30:string;url90:string},signal:AbortSignal){
 const index=(url:string)=>{if(!indexes.has(url))indexes.set(url,fetch(url).then(async r=>{if(!r.ok)throw Error('DEM index unavailable');return new Set((await r.text()).split(/\s+/))}).catch(e=>{indexes.delete(url);throw e}));return indexes.get(url)!}
 const[i30,i90]=await Promise.all([index(config.url30),index(config.url90)]),output=values.slice(),[west,south,east,north]=bounds;let used30=0,used90=0,failed=0
 for(let lat=Math.floor(south);lat<Math.ceil(north);lat++)for(let lon=Math.floor(west);lon<Math.ceil(east);lon++){
  signal.throwIfAborted();const normalized=((lon+180)%360+360)%360-180
  const name=(resolution:number)=>`Copernicus_DSM_COG_${resolution===30?'10':'30'}_${lat>=0?'N':'S'}${String(Math.abs(lat)).padStart(2,'0')}_00_${normalized>=0?'E':'W'}${String(Math.abs(normalized)).padStart(3,'0')}_00_DEM`
  const choices=([30,90] as const).filter(r=>(r===30?i30:i90).has(name(r)))
  const l=Math.max(west,lon),r=Math.min(east,lon+1),s=Math.max(south,lat),n=Math.min(north,lat+1),x0=Math.max(0,Math.floor((l-west)/(east-west)*width)),x1=Math.min(width,Math.ceil((r-west)/(east-west)*width)),y0=Math.max(0,Math.floor((north-n)/(north-south)*height)),y1=Math.min(height,Math.ceil((north-s)/(north-south)*height))
  for(const resolution of choices){const url=new URL('/api/dem',self.location.origin);url.search=new URLSearchParams({lat:String(lat),lon:String(normalized),resolution:String(resolution)}).toString();const href=url.href
   try{if(!files.has(href)){while(files.size>=12)files.delete(files.keys().next().value!);files.set(href,fromCustomClient(new CogClient(href),options,signal))}
    const tiff=await files.get(href)!,raster=await tiff.readRasters({bbox:[l-lon+normalized,s,r-lon+normalized,n],width:x1-x0,height:y1-y0,interleave:true,samples:[0],resampleMethod:'bilinear',signal}) as unknown as Float32Array
    for(let y=0;y<y1-y0;y++)for(let x=0;x<x1-x0;x++){const i=(y0+y)*width+x0+x,v=Number(raster[y*(x1-x0)+x]);if(values[i]>0&&Number.isFinite(v)&&v>0&&v<10000)output[i]=v}
    if(resolution===30)used30++;else used90++;break
   }catch{files.delete(href);signal.throwIfAborted();failed++}
  }
 }
 return{values:output,used30,used90,failed}
}
export async function readRelief(bounds:Bounds,width:number,height:number,resolution:15|60,apiUrl:string,bedTiles:string[],signal:AbortSignal){
 const key=[...bounds,width,height,resolution,apiUrl].join('|'),cached=rasters.get(key);if(cached)return cached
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
     if(!files.has(href)){while(files.size>=6)files.delete(files.keys().next().value!);files.set(href,fromCustomClient(new CogClient(href,'ETOPO_2022_v1'),options,signal))}
     const tiff=await files.get(href)!,raster=await tiff.readRasters({bbox:[l-world*360,s,r-world*360,n],width:x1-x0,height:y1-y0,interleave:true,samples:[0],resampleMethod:'bilinear',signal}) as unknown as Float32Array
     for(let y=0;y<y1-y0;y++)for(let x=0;x<x1-x0;x++){const value=Number(raster[y*(x1-x0)+x]);if(Number.isFinite(value)&&value> -12000&&value<10000)values[(y0+y)*width+x0+x]=value}
    }catch(error){files.delete(href);throw error}
   }
  }
 }
 signal.throwIfAborted();if(values.some(v=>!Number.isFinite(v)))throw Error('Incomplete fine relief coverage')
 while(rasters.size>=3)rasters.delete(rasters.keys().next().value!);rasters.set(key,values);return values
}
