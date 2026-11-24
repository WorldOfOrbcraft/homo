import{createProjection,normalizeCamera,type Camera,type ProjectionId,type Viewport}from'./map'
export function coastView(b:unknown,size:Viewport,kind:ProjectionId):Camera|null{
 if(!Array.isArray(b)||b.length!==4||!b.every(v=>typeof v==='number'&&Number.isFinite(v))||b[2]<=b[0]||b[3]<=b[1])return null
 const view=normalizeCamera({center:[(b[1]+b[3])/2,(b[0]+b[2])/2],zoom:0},kind),p=createProjection(kind,view,size),points=[]
 for(let y=0;y<=8;y++)for(let x=0;x<=8;x++){const point=p([b[0]+(b[2]-b[0])*x/8,b[1]+(b[3]-b[1])*y/8]);if(point)points.push(point)}
 const width=Math.max(...points.map(v=>v[0]))-Math.min(...points.map(v=>v[0])),height=Math.max(...points.map(v=>v[1]))-Math.min(...points.map(v=>v[1]))
 return normalizeCamera({...view,zoom:Math.log2(Math.min(size.width*.8/width,size.height*.65/height))},kind)
}
