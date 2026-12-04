import {createProjection,type Camera,type ProjectionId,type Viewport}from'./map'
import{GLOBAL_BOUNDS}from'./earth'
export interface GeographySource{updatedAt?:string;id:string;name:string;summary:string;data:{[key:string]:unknown;type:string;overviewUrl?:string;overviewPackedUrl?:string;tileBaseUrl?:string;tileIndexUrl?:string;public30IndexUrl?:string;public90IndexUrl?:string}}
export type Bounds=[number,number,number,number]
export function visibleBounds(camera:Camera,projectionId:ProjectionId,size:Viewport):Bounds{
 const projection=createProjection(projectionId,camera,size),longitudes:number[]=[],latitudes:number[]=[]
 for(let y=0;y<=6;y++)for(let x=0;x<=6;x++){
  const pixel:[number,number]=[size.width*x/6,size.height*y/6],point=projection.invert?.(pixel)
  if(!point||!point.every(Number.isFinite)||Math.abs(point[1])>90)continue
  const roundTrip=projection(point);if(!roundTrip||Math.hypot(roundTrip[0]-pixel[0],roundTrip[1]-pixel[1])>1)continue
  let lon=point[0];while(lon-camera.center[1]>180)lon-=360;while(lon-camera.center[1]<-180)lon+=360
  longitudes.push(lon);latitudes.push(point[1])
 }
 if(camera.zoom<3||!longitudes.length)return[...GLOBAL_BOUNDS]
 let west=Math.min(...longitudes),east=Math.max(...longitudes),south=Math.max(-90,Math.min(...latitudes)),north=Math.min(90,Math.max(...latitudes))
 const padX=Math.max(.0001,(east-west)*.08),padY=Math.max(.0001,(north-south)*.08)
 west-=padX;east+=padX;south=Math.max(-90,south-padY);north=Math.min(90,north+padY)
 if(west< -180){west+=360;east+=360}
 return[west,south,Math.min(west+359.99,east),north]
}
export function demTileName(lat:number,lon:number,resolution:30|90):string{
 const y=Math.floor(lat),x=Math.floor(((lon+180)%360+360)%360-180)
 return `Copernicus_DSM_COG_${resolution===30?'10':'30'}_${y>=0?'N':'S'}${String(Math.abs(y)).padStart(2,'0')}_00_${x>=0?'E':'W'}${String(Math.abs(x)).padStart(3,'0')}_00_DEM`
}
