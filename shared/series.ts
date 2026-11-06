export function prepareSeries(input:[number,number][],recent:boolean,buckets=500){
 const points=input.filter(p=>p.every(Number.isFinite)&&(!recent||p[0]<=150000)).sort((a,b)=>b[0]-a[0])
 let min=Infinity,max=-Infinity;for(const[,value]of points){min=Math.min(min,value);max=Math.max(max,value)}
 const oldest=points[0]?.[0]??0,younger=points.at(-1)?.[0]??0,span=max-min||1
 const x=(age:number)=>42+(oldest-age)/(oldest-younger||1)*492,y=(value:number)=>18+(max-value)/span*160
 const step=Math.max(1,Math.ceil(points.length/buckets)),visible:[number,number][]=[]
 for(let i=0;i<points.length;i+=step){let lo=i,hi=i;for(let j=i+1;j<Math.min(points.length,i+step);j++){if(points[j][1]<points[lo][1])lo=j;if(points[j][1]>points[hi][1])hi=j}for(const index of lo<hi?[lo,hi]:lo===hi?[lo]:[hi,lo])visible.push(points[index])}
 return{points,min,max,oldest,younger,span,path:visible.map((p,i)=>`${i?'L':'M'}${x(p[0]).toFixed(2)},${y(p[1]).toFixed(2)}`).join(' ')}
}
