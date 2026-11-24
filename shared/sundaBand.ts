import type{MultiPolygon}from'geojson'
import type{Bounds}from'./geography'
export const SUNDA_WIDTH=1861,SUNDA_HEIGHT=1801
export function sundaPixels(bytes:Uint8Array){
 if(bytes.length!==Math.ceil(SUNDA_WIDTH*SUNDA_HEIGHT/8))throw Error('Invalid Sunda sensitivity mask')
 const pixels=new Uint8Array(SUNDA_WIDTH*SUNDA_HEIGHT)
 for(let y=0;y<SUNDA_HEIGHT;y++)for(let x=0;x<SUNDA_WIDTH;x++){const i=y*SUNDA_WIDTH+x;pixels[(SUNDA_HEIGHT-1-y)*SUNDA_WIDTH+x]=(bytes[i>>3]&(128>>(i&7)))?255:0}
 const step=1/60,originX=92+1/480,originY=-13+1/480
 return{pixels,width:SUNDA_WIDTH,height:SUNDA_HEIGHT,bounds:[originX-step/2,originY-step/2,originX+(SUNDA_WIDTH-.5)*step,originY+(SUNDA_HEIGHT-.5)*step] as Bounds}
}
// Original samples are cell centres, rows run south to north.
export function sundaBand(bytes:Uint8Array,bounds:Bounds):MultiPolygon{
 const expected=Math.ceil(SUNDA_WIDTH*SUNDA_HEIGHT/8)
 if(bytes.length!==expected)throw Error('Invalid Sunda sensitivity mask')
 const [west,south,east,north]=bounds,step=1/60,originX=92+1/480,originY=-13+1/480
 const x0=Math.max(0,Math.floor((west-originX)/step-.5)),x1=Math.min(SUNDA_WIDTH-1,Math.ceil((east-originX)/step+.5))
 const y0=Math.max(0,Math.floor((south-originY)/step-.5)),y1=Math.min(SUNDA_HEIGHT-1,Math.ceil((north-originY)/step+.5))
 const coordinates:MultiPolygon['coordinates']=[]
 const bit=(x:number,y:number)=>{const i=y*SUNDA_WIDTH+x;return (bytes[i>>3]&(128>>(i&7)))!==0}
 const active=new Map<string,{start:number;end:number;bottom:number;top:number}>()
 const emit=(r:{start:number;end:number;bottom:number;top:number})=>{
  if(coordinates.length>=40000)throw Error('Sensitivity range exceeds display limit; zoom in')
  const w=originX+(r.start-.5)*step,e=originX+(r.end+.5)*step,s=originY+(r.bottom-.5)*step,n=originY+(r.top+.5)*step
  coordinates.push([[[w,s],[w,n],[e,n],[e,s],[w,s]]])
 }
 for(let y=y0;y<=y1;y++){
  const seen=new Set<string>()
  for(let x=x0;x<=x1;x++){
   if(!bit(x,y))continue
   const start=x;while(x<x1&&bit(x+1,y))x++
   const key=start+':'+x;seen.add(key)
   const previous=active.get(key)
   if(previous)previous.top=y
   else active.set(key,{start,end:x,bottom:y,top:y})
  }
  for(const [key,r] of active)if(!seen.has(key)){emit(r);active.delete(key)}
 }
 for(const r of active.values())emit(r)
 return{type:'MultiPolygon',coordinates}
}
