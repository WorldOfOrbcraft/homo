import type{Bounds}from'./geography'
import{unpackBitmask}from'@dajiaohuang/orbcraft/terrain'
export interface CoastGrid{width:number;height:number;originX:number;originY:number;step:number}
export const sundaGrid:CoastGrid={width:1861,height:1801,originX:92+1/480,originY:-13+1/480,step:1/60}
export function maskPixels(bytes:Uint8Array,grid:CoastGrid){
 const{width,height,originX,originY,step}=grid
 if(!Number.isInteger(width)||!Number.isInteger(height)||width<1||height<1||width>4096||height>4096||width*height>8_000_000||![originX,originY,step].every(Number.isFinite)||step<=0||bytes.length!==Math.ceil(width*height/8))throw Error('Invalid coastal sensitivity grid')
 // Rows are stored south to north, MSB first; displayed rows run north to south.
 const pixels=unpackBitmask(bytes,width,height,{flipY:true})
 return{pixels,width,height,bounds:[originX-step/2,originY-step/2,originX+(width-.5)*step,originY+(height-.5)*step] as Bounds}
}
