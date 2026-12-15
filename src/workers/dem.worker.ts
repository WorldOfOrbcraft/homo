import{elevationTiffs}from'../geography/openElevationTiff'
import{demTileName,type Bounds}from'../../shared/geography'
import{EARTH_RADIUS_M}from'../../shared/earth'
import{defineElevationPalette,hillshadeGridInto,packElevationPalette,resolveHillshadeGrid,writeShadedElevationColor,type HillshadeStyle}from'@dajiaohuang/orbcraft/terrain'
import{mapBounded,retry}from'@dajiaohuang/orbcraft/data/concurrency'
import{demDirectory}from'../geography/demDirectory'
import{wrapLongitude}from'@dajiaohuang/orbcraft'
import{serveWorkerRpc}from'@dajiaohuang/orbcraft/render/worker'
const files=elevationTiffs(6,32)
// Modern land relief: a linear ramp from lowland green (0 m) to pale highland (4500 m); not a bathymetric scale.
const LAND_STOPS=packElevationPalette(defineElevationPalette([[0,[80,115,83]],[4500,[230,230,223]]]))
const DEM_HILLSHADE:HillshadeStyle={light:[.8,.8,1],clamp:[.35,1.25]}
// Requests follow WorkerRpc; the page cancels a superseded or cancelled tile request. The tile directories load once per URL and are shared.
serveWorkerRpc<{bounds:Bounds;width:number;height:number;url30:string;url90:string},unknown>(async({bounds,width,height,url30,url90},{signal})=>{
 const[index30,index90]=await Promise.all([demDirectory(url30,signal),demDirectory(url90,signal)])
  const[west,south,east,north]=bounds,values=new Float32Array(width*height).fill(NaN),failureMessages:string[]=[];let used30=0,used90=0,failed=0
  const tiles:{url:string;resolution:30|90;bbox:[number,number,number,number];x0:number;y0:number;tileWidth:number;tileHeight:number}[]=[]
  for(let y=Math.floor(south);y<Math.ceil(north);y++)for(let x=Math.floor(west);x<Math.ceil(east);x++){
   const thirty=demTileName(y,x,30),ninety=demTileName(y,x,90),resolution:30|90=index30.has(thirty)?30:90
   if(resolution===90&&!index90.has(ninety))continue
   const normalizedX=wrapLongitude(x)
   const url=new URL('/api/dem?'+new URLSearchParams({lat:String(y),lon:String(normalizedX),resolution:String(resolution)}),self.location.origin).href
    const left=Math.max(west,x),right=Math.min(east,x+1),bottom=Math.max(south,y),top=Math.min(north,y+1)
    const x0=Math.max(0,Math.floor((left-west)/(east-west)*width)),x1=Math.min(width,Math.ceil((right-west)/(east-west)*width)),y0=Math.max(0,Math.floor((north-top)/(north-south)*height)),y1=Math.min(height,Math.ceil((north-bottom)/(north-south)*height))
    const tileWidth=x1-x0,tileHeight=y1-y0;if(tileWidth<=0||tileHeight<=0)continue
    tiles.push({url,resolution,bbox:[left-x+normalizedX,bottom,right-x+normalizedX,top],x0,y0,tileWidth,tileHeight})
  }
  // Tiles are read four at a time; rasters and failures are then applied in the original tile order.
  const outcomes=await mapBounded(tiles,4,async({url,bbox,tileWidth,tileHeight}):Promise<Float32Array|string>=>{
   try{
    signal.throwIfAborted()
    // A failed open or read drops the handle, so the one retry opens the file again.
    const read=async()=>await files.read(url,signal,tiff=>tiff.readRasters({bbox,width:tileWidth,height:tileHeight,interleave:true,samples:[0],signal})) as unknown as Float32Array
    return await retry(read,{signal,attempts:2})
   }catch(error){signal.throwIfAborted();return error instanceof Error?error.message:String(error)}
  },signal)
  for(let index=0;index<tiles.length;index++){
    const{resolution,x0,y0,tileWidth,tileHeight}=tiles[index],raster=outcomes[index]
    if(typeof raster==='string'){failed++;if(failureMessages.length<4)failureMessages.push(raster);continue}
    for(let row=0;row<tileHeight;row++)for(let col=0;col<tileWidth;col++){const value=Number(raster[row*tileWidth+col]);if(Number.isFinite(value)&&value>-1000&&value<10000&&value!==0)values[(y0+row)*width+x0+col]=value}
    if(resolution===30)used30++;else used90++
  }
  // The library's grid hillshade (0.24, TypeScript kernel: the WASM form of shadeElevationGrid would add ~43 KB to this worker): slopes in metres on the WGS84 sphere with cos(latitude) per row, then the registered ramp times the shade, transparent where a value is missing.
  const bounds4=[west,south,east,north],shades=new Float32Array(width*height),pixels=new Uint8ClampedArray(width*height*4)
  hillshadeGridInto(values,width,height,bounds4,undefined,EARTH_RADIUS_M,resolveHillshadeGrid({width,height,bounds:bounds4},{radiusM:EARTH_RADIUS_M,registration:'cell',style:DEM_HILLSHADE}),shades)
  for(let index=0;index<values.length;index++)if(Number.isFinite(values[index]))writeShadedElevationColor(LAND_STOPS,values[index],shades[index],pixels,index*4)
  return{pixels,width,height,bounds,used30,used90,failed,failureMessages}
 },{transfer:result=>{const{pixels}=result as{pixels?:Uint8Array};return pixels?[pixels.buffer]:[]},errorMessage:error=>error instanceof Error?error.message:'DEM loading failed'})
