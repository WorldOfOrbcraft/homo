import{groupMapPoints}from'@dajiaohuang/orbcraft/overlays'

export interface MapPoint{x:number;y:number;id:string;label:string;position?:[number,number]}
export function mapPointGroups(points:MapPoint[],zoom:number,selected:string|null){
 return groupMapPoints(points,zoom<3?40:zoom<6?24:0,selected)
}
