import type{Bounds}from'./geography'
import{bitmaskBit}from'@dajiaohuang/orbcraft/terrain'
export const RED_WIDTH=1320,RED_HEIGHT=1140
export type RedCase='central'|'low'|'high'
export function redSelection(bp:number,selected:RedCase,global26:boolean){
 const global=bp>26000||(bp===26000&&global26)
 const scenario=global?selected:'central'
 const suffix=global?'global-'+scenario:'spatial-central'
 const globalAlternative=bp===26000&&global26
 return {global,scenario,suffix,geometry:globalAlternative?'26000-global-prior':String(bp),band:globalAlternative?'26000-global-prior':String(bp)}
}
export function redPixels(categories:Uint8Array,band?:Uint8Array){
 const n=RED_WIDTH*RED_HEIGHT
 if(categories.length!==n||band&&band.length!==Math.ceil(n/8))throw Error('Invalid Red Sea raster')
 const pixels=new Uint8Array(n)
 for(let y=0;y<RED_HEIGHT;y++)for(let x=0;x<RED_WIDTH;x++){
  const i=y*RED_WIDTH+x,category=categories[i]
  if(category>3)throw Error('Invalid Red Sea category')
  const sensitivity=band&&bitmaskBit(band,i)?4:0
  pixels[(RED_HEIGHT-1-y)*RED_WIDTH+x]=category+sensitivity
 }
 const x=34+1/480,y=8+1/480,step=1/60
 return{pixels,width:RED_WIDTH,height:RED_HEIGHT,bounds:[x-step/2,y-step/2,x+(RED_WIDTH-.5)*step,y+(RED_HEIGHT-.5)*step] as Bounds,mode:'red-topology' as const}
}
