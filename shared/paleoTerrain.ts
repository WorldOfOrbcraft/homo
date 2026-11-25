export function terrainBracket(age:number,epochs:number[]):[number,number,number]|null{
 if(!Number.isFinite(age)||!epochs.length||age<epochs[0]||age>epochs.at(-1)!)return null
 const upper=epochs.findIndex(t=>t>=age),b=epochs[upper]
 if(b===age)return[b,b,0]
 const a=epochs[upper-1]
 return[a,b,(age-a)/(b-a)]
}
export function terrainWaterOffset(age:number,anchor:number,levels:[number,number][]){
 const value=(time:number)=>{const interval=terrainBracket(time,levels.map(p=>p[0]));if(!interval)return null;const[a,b,mix]=interval,ha=levels.find(p=>p[0]===a)![1],hb=levels.find(p=>p[0]===b)![1];return ha+(hb-ha)*mix}
 const current=value(age),reference=value(anchor);return current===null||reference===null?null:current-reference
}
// Grid nodes include both dateline endpoints. Output pixels are cell centres.
export function terrainPixels(a:Float32Array,b:Float32Array,mix:number,width:number,height:number,waterOffset=0,seeds:[number,number][]=[[-30,0],[-150,0],[-110,-40],[80,-30],[0,-60],[-150,80],[150,80]]){
 const cols=width-1,rows=height-1,count=cols*rows,nodes=width*height
 if(a.length!==nodes*2||b.length!==nodes*2||!Number.isFinite(mix)||mix<0||mix>1)throw Error('Invalid paleo-terrain grid')
 const elevations=new Float32Array(count),ice=new Float32Array(count),ocean=new Uint8Array(count),queue=new Int32Array(count)
 const sample=(field:Float32Array,x:number,y:number,offset=0)=>(field[offset+y*width+x]+field[offset+y*width+x+1]+field[offset+(y+1)*width+x]+field[offset+(y+1)*width+x+1])*.25
 let head=0,tail=0
 for(let y=0;y<rows;y++)for(let x=0;x<cols;x++){
  const i=y*cols+x,ha=sample(a,x,y),hb=sample(b,x,y)
  elevations[i]=ha+(hb-ha)*mix-waterOffset
  const ia=sample(a,x,y,nodes),ib=sample(b,x,y,nodes);ice[i]=Math.max(0,ia+(ib-ia)*mix)
 }
 // Explicit open-ocean coordinates avoid declaring deep inland basins ocean.
 for(const[lon,lat]of seeds){const x=Math.min(cols-1,Math.max(0,Math.floor((lon+180)/360*cols))),y=Math.min(rows-1,Math.max(0,Math.floor((90-lat)/180*rows))),i=y*cols+x;if(!ocean[i]&&elevations[i]<0&&ice[i]<1){ocean[i]=1;queue[tail++]=i}}
 const visit=(i:number)=>{if(!ocean[i]&&elevations[i]<0&&ice[i]<1){ocean[i]=1;queue[tail++]=i}}
 while(head<tail){const i=queue[head++],x=i%cols,y=Math.floor(i/cols);visit(y*cols+(x+cols-1)%cols);visit(y*cols+(x+1)%cols);if(y)visit(i-cols);if(y<rows-1)visit(i+cols)}
 const pixels=new Uint8Array(count*4)
 for(let i=0;i<count;i++){
  const h=elevations[i],j=i*4;let r:number,g:number,bl:number
  if(ice[i]>=1){const v=Math.min(1,ice[i]/3500);r=202+25*v;g=218+19*v;bl=227+17*v}
  else if(ocean[i]){const v=Math.min(1,-h/5000);r=40-26*v;g=104-65*v;bl=125-64*v}
  else if(h<0){r=91;g=105;bl=104} // Isolated wet depression: unresolved, not inferred dry land.
  else{const v=Math.min(1,h/3500);r=91+95*v;g=122+43*v;bl=80+62*v;if(h>3500){const s=Math.min(1,(h-3500)/4000);r+=45*s;g+=62*s;bl+=80*s}}
  const x=i%cols,y=Math.floor(i/cols),west=elevations[y*cols+(x+cols-1)%cols],east=elevations[y*cols+(x+1)%cols],north=elevations[Math.max(0,y-1)*cols+x],south=elevations[Math.min(rows-1,y+1)*cols+x]
  const shade=Math.max(.72,Math.min(1.16,1+(west-east+south-north)/9000))
  pixels[j]=Math.min(255,Math.max(0,r*shade));pixels[j+1]=Math.min(255,Math.max(0,g*shade));pixels[j+2]=Math.min(255,Math.max(0,bl*shade));pixels[j+3]=255
 }
 return{pixels,width:cols,height:rows,oceanCells:tail,ocean}
}
