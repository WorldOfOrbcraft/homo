import type{Bounds}from'./geography'
import{wrapAngle}from'@dajiaohuang/orbcraft'
export function coastTileNames(bounds:Bounds){
 const[w,s,e,n]=bounds,names=new Set<string>()
 for(let x=Math.floor((w+180)/5);x<=Math.floor((e+180)/5);x++)for(let y=Math.max(0,Math.floor((s+90)/5));y<=Math.min(35,Math.floor((n+90)/5));y++)names.add(`${wrapAngle(x,72)}-${y}.json.gz`)
 return names
}
export function adjacentCoastTiles(bounds:Bounds,available:Set<string>,limit=12){
 const[w,s,e,n]=bounds,current=coastTileNames(bounds),near=coastTileNames([w-5,Math.max(-90,s-5),e+5,Math.min(90,n+5)])
 return[...near].filter(name=>!current.has(name)&&available.has(name)).slice(0,limit)
}
