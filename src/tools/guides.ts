// What the map tools draw over the map (src/AtlasMap.tsx calls it after the point bubbles, on the points canvas):
// the measured line and its vertices, the reader's imported points, graticule labels and a scale bar. Loaded with the
// tools chunk; nothing here runs until a tool is in use.
import {geoDistance,geoPath,type GeoProjection} from 'd3-geo'
import {graticuleLabels as placeLabels,scaleBar,type GraticuleLine} from '@dajiaohuang/orbcraft/guides'
import type {LonLat} from '@dajiaohuang/orbcraft'
import type {LineString} from 'geojson'
import {formatDistance,geodesicLine,meanEarthRadius,measurePath} from '../../shared/measure'

export interface GuideState {measure:LonLat[];imported:{name:string;position:LonLat}[];scale:boolean;labels:boolean}
interface Size {width:number;height:number}

// The measured line is resampled along the WGS84 geodesics once per list of points.
let lineFor:LonLat[]|null=null,line:LineString|null=null,totalText=''
function measuredLine(points:LonLat[]){
  if(points!==lineFor){lineFor=points;line=geodesicLine(points);totalText=points.length>1?'共 '+formatDistance(measurePath(points).total):''}
  return line!
}

// The band of the map left free by the timeline: its height is a CSS variable that changes with the window.
let bottomFor='',bottomValue=0
function freeBottom(size:Size){
  const key=size.width+'x'+size.height
  if(key!==bottomFor){bottomFor=key;bottomValue=(parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--timeline-height'))||174)+12}
  return size.height-bottomValue
}

/** Whether a position is on the drawn side of the map and on the canvas, and where. */
function place(projection:GeoProjection,center:LonLat|null,position:LonLat,size:Size):[number,number]|null{
  const angle=projection.clipAngle?.()
  if(angle&&center&&geoDistance(center,position)>=(angle-.5)*Math.PI/180)return null
  const pixel=projection(position)
  if(!pixel||!(pixel[0]>=0&&pixel[0]<=size.width&&pixel[1]>=0&&pixel[1]<=size.height))return null
  return pixel as [number,number]
}
function invert(projection:GeoProjection,pixel:[number,number]):LonLat|null{
  const point=projection.invert?.(pixel)
  if(!point||!point.every(Number.isFinite))return null
  const back=projection(point)
  return back&&Math.hypot(back[0]-pixel[0],back[1]-pixel[1])<1?point as LonLat:null
}
function text(ctx:CanvasRenderingContext2D,value:string,x:number,y:number,color:string){
  ctx.lineWidth=3;ctx.strokeStyle='#061014d9';ctx.strokeText(value,x,y);ctx.fillStyle=color;ctx.fillText(value,x,y)
}

const steps=[10,20,30,60,90]
// The lines of the site's 10° graticule (d3's geoGraticule10: parallels to 80°) whose values are multiples of the steps,
// meridians west to east, then parallels south to north, as graticule() gives them. graticuleLabels reads a line's kind
// and value, and its first position only for an anchor not given, so each line is a stub between two of its points.
const chosen=new Map<string,GraticuleLine[]>()
function linesAt(meridianStep:number,parallelStep:number){
  const key=meridianStep+' '+parallelStep
  let lines=chosen.get(key)
  if(!lines){
    const line=(kind:'meridian'|'parallel',value:number):GraticuleLine=>({type:'Feature',properties:{kind,value},geometry:{type:'LineString',coordinates:kind==='meridian'?[[value,-90],[value,90]]:[[-180,value],[180,value]]}})
    lines=[]
    for(let value=-180;value<180;value+=meridianStep)lines.push(line('meridian',value))
    for(let value=-80+80%parallelStep;value<=80;value+=parallelStep)lines.push(line('parallel',value))
    chosen.set(key,lines)
  }
  return lines
}
// Labels of the graticule: meridians along a parallel near the bottom of the free map, parallels along the central
// meridian, every 10, 20, 30, 60 or 90 degrees as the map's scale allows. Orbcraft's graticuleLabels leaves out a label
// whose text box would overlap one kept before it (where the row of meridians crosses the column of parallels; roundest
// values first) and labels a meridian on the map's seam on both edges.
function graticuleLabels(ctx:CanvasRenderingContext2D,projection:GeoProjection,size:Size,center:LonLat){
  const bottom=Math.max(size.height/2,freeBottom(size)-36)
  const along=invert(projection,[size.width/2,bottom])?.[1]??center[1]
  const spacing=(a:LonLat,b:LonLat)=>{const p=projection(a),q=projection(b);return p&&q?Math.hypot(p[0]-q[0],p[1]-q[1]):0}
  const east=spacing([center[0]-5,along],[center[0]+5,along]),north=spacing([center[0],Math.max(-85,center[1]-5)],[center[0],Math.min(85,center[1]+5)])
  const meridianStep=steps.find(step=>east*step/10>=56)??90,parallelStep=steps.find(step=>north*step/10>=26)??90
  ctx.font='10px ui-monospace,monospace';ctx.textBaseline='middle'
  // The box of the text and its 3 px halo: centred on a meridian's anchor, from 4 px right of a parallel's.
  const measure=(value:string,label:{kind:'meridian'|'parallel'})=>{const width=ctx.measureText(value).width+3;return label.kind==='meridian'?[width,13] as const:[width,13,4+width/2,0] as const}
  const labels=placeLabels(linesAt(meridianStep,parallelStep),{meridianLatitude:along,parallelLongitude:center[0],projection:position=>place(projection,center,position,size),measure,seamLabels:'both'})
  for(const label of labels){
    const at=place(projection,center,label.position,size);if(!at)continue
    const meridian=label.kind==='meridian';ctx.textAlign=meridian?'center':'left'
    text(ctx,label.text,meridian?at[0]:at[0]+4,at[1],'#a9c3c3')
  }
}

function scale(ctx:CanvasRenderingContext2D,projection:GeoProjection,size:Size,center:LonLat){
  const bar=scaleBar(projection,center,meanEarthRadius,{maxPixels:Math.min(140,size.width/3)})
  if(!bar||!(bar.pixels>2))return
  const right=size.width-20,y=freeBottom(size)-22,left=right-bar.pixels
  ctx.lineWidth=4;ctx.strokeStyle='#061014d9';ctx.beginPath();ctx.moveTo(left,y-5);ctx.lineTo(left,y);ctx.lineTo(right,y);ctx.lineTo(right,y-5);ctx.stroke()
  ctx.lineWidth=1.5;ctx.strokeStyle='#e6eee9';ctx.stroke()
  ctx.font='10px ui-sans-serif,system-ui,sans-serif';ctx.textAlign='right';ctx.textBaseline='bottom'
  text(ctx,formatDistance(bar.metres)+(bar.isotropic?'':' · 东西向')+' · 视图中心',right,y-7,'#e6eee9')
}

function measured(ctx:CanvasRenderingContext2D,projection:GeoProjection,size:Size,points:LonLat[]){
  const path=geoPath(projection,ctx),center=invert(projection,[size.width/2,size.height/2])
  if(points.length>1){
    ctx.beginPath();path(measuredLine(points));ctx.lineJoin='round'
    ctx.lineWidth=4;ctx.strokeStyle='#061014cc';ctx.stroke();ctx.lineWidth=2;ctx.strokeStyle='#ffffff';ctx.stroke()
  }
  for(let i=0;i<points.length;i++){
    const at=place(projection,center,points[i],size);if(!at)continue
    ctx.beginPath();ctx.arc(at[0],at[1],i===points.length-1?5:4,0,2*Math.PI);ctx.fillStyle='#ffffff';ctx.fill();ctx.lineWidth=2;ctx.strokeStyle='#061014';ctx.stroke()
  }
  const last=points.length>1&&place(projection,center,points[points.length-1],size)
  if(last){measuredLine(points);ctx.font='600 12px ui-sans-serif,system-ui,sans-serif';ctx.textAlign='left';ctx.textBaseline='middle';text(ctx,totalText,last[0]+9,last[1],'#ffffff')}
}

function imported(ctx:CanvasRenderingContext2D,projection:GeoProjection,size:Size,points:GuideState['imported']){
  const center=invert(projection,[size.width/2,size.height/2])
  ctx.beginPath()
  for(const point of points){const at=place(projection,center,point.position,size);if(!at)continue;ctx.moveTo(at[0],at[1]-5);ctx.lineTo(at[0]+5,at[1]);ctx.lineTo(at[0],at[1]+5);ctx.lineTo(at[0]-5,at[1]);ctx.closePath()}
  ctx.fillStyle='#f6f2c4';ctx.fill();ctx.lineWidth=1.5;ctx.strokeStyle='#1d1a08';ctx.stroke()
}

export function drawGuides(ctx:CanvasRenderingContext2D,projection:GeoProjection,size:Size,state:GuideState){
  ctx.save()
  try{
    const center=invert(projection,[size.width/2,size.height/2])
    if(state.labels&&center)graticuleLabels(ctx,projection,size,center)
    if(state.imported.length)imported(ctx,projection,size,state.imported)
    if(state.measure.length)measured(ctx,projection,size,state.measure)
    if(state.scale&&center)scale(ctx,projection,size,center)
  }finally{ctx.restore()}
}
