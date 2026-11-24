export interface MapPoint{x:number;y:number;id:string;label:string}
export function mapPointGroups(points:MapPoint[],zoom:number,selected:string|null){
 const cell=zoom<3?40:zoom<6?24:0,groups=new Map<string,{point:MapPoint;count:number}>(),pinned:MapPoint[]=[]
 for(const point of [...points].sort((a,b)=>a.id.localeCompare(b.id))){
  if(point.id===selected){pinned.push(point);continue}
  const key=cell?Math.floor(point.x/cell)+':'+Math.floor(point.y/cell):String(groups.size)
  const group=groups.get(key);if(group)group.count++;else groups.set(key,{point,count:1})
 }
 return[...groups.values(),...pinned.map(point=>({point,count:1}))]
}
