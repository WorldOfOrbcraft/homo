import{openElevationTiff}from'../geography/openElevationTiff'
import{demTileName,type Bounds}from'../../shared/geography'
import{METRES_PER_DEGREE}from'../../shared/earth'
let index30=new Set<string>(),index90=new Set<string>()
const cache=new Map<string,ReturnType<typeof openElevationTiff>>()
let active:AbortController|undefined
self.onmessage=async(event:MessageEvent)=>{
 const message=event.data
 if(message.type==='indexes'){try{const read=async(url:string)=>{let response:Response|undefined;for(let i=0;i<2;i++){try{response=await fetch(url);if(response.ok)break}catch{if(i)throw new Error('DEM directory unavailable')}}if(!response?.ok)throw new Error('DEM directory unavailable');return new Set((await response.text()).split(/\s+/).filter(Boolean))};[index30,index90]=await Promise.all([read(message.url30),read(message.url90)]);self.postMessage({type:'ready'})}catch{self.postMessage({type:'index-error'})}return}
 active?.abort();if(message.type==='cancel')return
 const controller=new AbortController();active=controller;const signal=controller.signal
 const {id,bounds,width,height}=message as{id:number;bounds:Bounds;width:number;height:number}
 try{
  const[west,south,east,north]=bounds,values=new Float32Array(width*height).fill(NaN),failureMessages:string[]=[];let used30=0,used90=0,failed=0
  const tiles:{url:string;resolution:30|90;bbox:[number,number,number,number];x0:number;y0:number;tileWidth:number;tileHeight:number}[]=[]
  for(let y=Math.floor(south);y<Math.ceil(north);y++)for(let x=Math.floor(west);x<Math.ceil(east);x++){
   const thirty=demTileName(y,x,30),ninety=demTileName(y,x,90),resolution:30|90=index30.has(thirty)?30:90
   if(resolution===90&&!index90.has(ninety))continue
   const normalizedX=((x+180)%360+360)%360-180
   const url=new URL('/api/dem?'+new URLSearchParams({lat:String(y),lon:String(normalizedX),resolution:String(resolution)}),self.location.origin).href
    const left=Math.max(west,x),right=Math.min(east,x+1),bottom=Math.max(south,y),top=Math.min(north,y+1)
    const x0=Math.max(0,Math.floor((left-west)/(east-west)*width)),x1=Math.min(width,Math.ceil((right-west)/(east-west)*width)),y0=Math.max(0,Math.floor((north-top)/(north-south)*height)),y1=Math.min(height,Math.ceil((north-bottom)/(north-south)*height))
    const tileWidth=x1-x0,tileHeight=y1-y0;if(tileWidth<=0||tileHeight<=0)continue
    tiles.push({url,resolution,bbox:[left-x+normalizedX,bottom,right-x+normalizedX,top],x0,y0,tileWidth,tileHeight})
  }
  // Tiles are read four at a time; rasters and failures are then applied in the original tile order.
  const outcomes:(Float32Array|string)[]=[];let next=0
  await Promise.all(Array.from({length:Math.min(4,tiles.length)},async()=>{while(next<tiles.length){
   const index=next++,{url,bbox,tileWidth,tileHeight}=tiles[index]
   try{
    signal.throwIfAborted()
    const read=async()=>{if(!cache.has(url)){if(cache.size>=6)cache.delete(cache.keys().next().value!);cache.set(url,openElevationTiff(url,32,signal))}const tiff=await cache.get(url)!;return await tiff.readRasters({bbox,width:tileWidth,height:tileHeight,interleave:true,samples:[0],signal}) as unknown as Float32Array}
    let raster:Float32Array;try{raster=await read()}catch{cache.delete(url);signal.throwIfAborted();raster=await read()}
    outcomes[index]=raster
   }catch(error){cache.delete(url);signal.throwIfAborted();outcomes[index]=error instanceof Error?error.message:String(error)}
  }}))
  for(let index=0;index<tiles.length;index++){
    const{resolution,x0,y0,tileWidth,tileHeight}=tiles[index],raster=outcomes[index]
    if(typeof raster==='string'){failed++;if(failureMessages.length<4)failureMessages.push(raster);continue}
    for(let row=0;row<tileHeight;row++)for(let col=0;col<tileWidth;col++){const value=Number(raster[row*tileWidth+col]);if(Number.isFinite(value)&&value>-1000&&value<10000&&value!==0)values[(y0+row)*width+x0+col]=value}
    if(resolution===30)used30++;else used90++
  }
  const pixels=new Uint8Array(width*height*4),metersY=(north-south)*METRES_PER_DEGREE/height,metersX=(east-west)*METRES_PER_DEGREE*Math.max(.05,Math.cos((north+south)*Math.PI/360))/width
  for(let y=0;y<height;y++)for(let x=0;x<width;x++){
   const index=y*width+x,value=values[index];if(!Number.isFinite(value))continue
   const left=values[y*width+Math.max(0,x-1)],right=values[y*width+Math.min(width-1,x+1)],up=values[Math.max(0,y-1)*width+x],down=values[Math.min(height-1,y+1)*width+x]
   const dx=(Number.isFinite(right-left)?right-left:0)/(2*metersX),dy=(Number.isFinite(down-up)?down-up:0)/(2*metersY),shade=Math.max(.35,Math.min(1.25,(1+(-dx+dy)*.8)/Math.sqrt(1+dx*dx+dy*dy)))
   const t=Math.max(0,Math.min(1,value/4500)),r=80+t*150,g=115+t*115,b=83+t*140
   pixels[index*4]=Math.min(255,r*shade);pixels[index*4+1]=Math.min(255,g*shade);pixels[index*4+2]=Math.min(255,b*shade);pixels[index*4+3]=255
  }
  ;(self as unknown as{postMessage:(message:unknown,transfer:Transferable[])=>void}).postMessage({id,pixels,width,height,bounds,used30,used90,failed,failureMessages},[pixels.buffer])
 }catch(error){if(!signal.aborted)self.postMessage({id,error:error instanceof Error?error.message:'DEM loading failed'})}
}
