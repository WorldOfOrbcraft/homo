import type{Bounds}from'./geography'
export interface CoastGrid{width:number;height:number;originX:number;originY:number;step:number}
export const sundaGrid:CoastGrid={width:1861,height:1801,originX:92+1/480,originY:-13+1/480,step:1/60}
export function maskPixels(bytes:Uint8Array,grid:CoastGrid){
 const{width,height,originX,originY,step}=grid
 if(!Number.isInteger(width)||!Number.isInteger(height)||width<1||height<1||width>4096||height>4096||width*height>8_000_000||![originX,originY,step].every(Number.isFinite)||step<=0||bytes.length!==Math.ceil(width*height/8))throw Error('Invalid coastal sensitivity grid')
 const pixels=new Uint8Array(width*height)
 for(let y=0;y<height;y++)for(let x=0;x<width;x++){const i=y*width+x;pixels[(height-1-y)*width+x]=(bytes[i>>3]&(128>>(i&7)))?255:0}
 return{pixels,width,height,bounds:[originX-step/2,originY-step/2,originX+(width-.5)*step,originY+(height-.5)*step] as Bounds}
}
