// What the map tools draw over the map (src/AtlasMap.tsx calls it after the point bubbles, on the points canvas):
// the measured line and its vertices, the reader's imported points, graticule labels and a scale bar. Loaded with the
// tools chunk; nothing here runs until a tool is in use.
import {geoPath,type GeoProjection} from 'd3-geo'
import {graticule,graticuleLabels as placeLabels,scaleBar,type GraticuleLabel,type GraticuleLine} from '@dajiaohuang/orbcraft/guides'
import {centralAngle,RAD,type LonLat} from '@dajiaohuang/orbcraft'
import {createMapLabels,drawMapLabel,type LabelBox} from '@dajiaohuang/orbcraft/labels'
import {drawScaleBar} from '@dajiaohuang/orbcraft/overlays'
import {labelStyle,type LabelTheme} from '@dajiaohuang/orbcraft/themes'
import {HALO,mapTheme} from '../mapTheme'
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
  if(angle&&center&&centralAngle(center,position)>=(angle-.5)*RAD)return null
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
// The site's map style (src/mapTheme.ts, over Orbcraft's darkScientific): graticule labels, scale bar, imported names, total.
const theme=mapTheme
const GRATICULE=labelStyle(theme,'graticule'),SCALE=labelStyle(theme,'scale'),NAMES=labelStyle(theme,'place'),TOTAL=labelStyle(theme,'line')
function text(ctx:CanvasRenderingContext2D,value:string,x:number,y:number,style:LabelTheme){
  ctx.lineWidth=style.haloWidth;ctx.lineJoin='round';ctx.strokeStyle=style.halo;ctx.strokeText(value,x,y);ctx.fillStyle=style.fill;ctx.fillText(value,x,y)
}

const steps=[10,20,30,60,90]
// The site's 10° graticule (parallels to 80°, as d3's geoGraticule10), made on first use. graticuleLabels' step labels
// only the lines on multiples of the zoom's steps; the others take no room.
let grid:GraticuleLine[]|null=null
// Labels of the graticule: meridians along a parallel near the bottom of the free map, parallels along the central
// meridian, every 10, 20, 30, 60 or 90 degrees as the map's scale allows. Orbcraft's graticuleLabels leaves out a label
// whose text box would overlap one kept before it (where the row of meridians crosses the column of parallels; roundest
// values first) and labels a meridian on the map's seam on both edges, its text running inwards from each edge (side).
function graticuleLabels(ctx:CanvasRenderingContext2D,projection:GeoProjection,size:Size,center:LonLat):LabelBox[]{
  const bottom=Math.max(size.height/2,freeBottom(size)-36)
  const along=invert(projection,[size.width/2,bottom])?.[1]??center[1]
  const spacing=(a:LonLat,b:LonLat)=>{const p=projection(a),q=projection(b);return p&&q?Math.hypot(p[0]-q[0],p[1]-q[1]):0}
  const east=spacing([center[0]-5,along],[center[0]+5,along]),north=spacing([center[0],Math.max(-85,center[1]-5)],[center[0],Math.min(85,center[1]+5)])
  const meridianStep=steps.find(step=>east*step/10>=56)??90,parallelStep=steps.find(step=>north*step/10>=26)??90
  ctx.font=GRATICULE.font;ctx.textBaseline='middle'
  // The box of the text and its 3 px halo: centred on a meridian's anchor (from it inwards at a seam), from 4 px right of
  // a parallel's.
  const measure=(value:string,label:GraticuleLabel)=>{const width=ctx.measureText(value).width+3;return label.kind==='meridian'?[width,13,label.side==='left'?width/2:label.side==='right'?-width/2:0,0] as const:[width,13,4+width/2,0] as const}
  const labels=placeLabels(grid??=graticule({step:[10,10]}),{step:[meridianStep,parallelStep],meridianLatitude:along,parallelLongitude:center[0],projection:position=>place(projection,center,position,size),measure,seamLabels:'both'})
  const boxes:LabelBox[]=[]
  for(const label of labels){
    const at=place(projection,center,label.position,size);if(!at)continue
    const meridian=label.kind==='meridian';ctx.textAlign=!meridian||label.side==='left'?'left':label.side==='right'?'right':'center'
    text(ctx,label.text,meridian?at[0]:at[0]+4,at[1],GRATICULE)
    const [width,height,dx]=measure(label.text,label),x=at[0]+dx
    boxes.push([x-width/2,at[1]-height/2,x+width/2,at[1]+height/2])
  }
  return boxes
}

// Orbcraft's drawScaleBar (the theme's plate, bar and haloed text), its right end 20 px from the map's right edge.
function scale(ctx:CanvasRenderingContext2D,projection:GeoProjection,size:Size,center:LonLat):LabelBox|null{
  const bar=scaleBar(projection,center,meanEarthRadius,{maxPixels:Math.min(140,size.width/3)})
  if(!bar||!(bar.pixels>2))return null
  const caption=formatDistance(bar.metres)+(bar.isotropic?'':' · 东西向')+' · 视图中心'
  ctx.font=SCALE.font
  const right=size.width-20,width=Math.max(bar.pixels,ctx.measureText(caption).width)
  return drawScaleBar(ctx,bar,{x:right-width,y:freeBottom(size)-22,text:caption,theme,padding:4})
}

function measured(ctx:CanvasRenderingContext2D,projection:GeoProjection,size:Size,points:LonLat[]){
  const path=geoPath(projection,ctx),center=invert(projection,[size.width/2,size.height/2])
  if(points.length>1){
    ctx.beginPath();path(measuredLine(points));ctx.lineJoin='round'
    ctx.lineWidth=4;ctx.strokeStyle=HALO;ctx.stroke();ctx.lineWidth=2;ctx.strokeStyle='#ffffff';ctx.stroke()
  }
  for(let i=0;i<points.length;i++){
    const at=place(projection,center,points[i],size);if(!at)continue
    ctx.beginPath();ctx.arc(at[0],at[1],i===points.length-1?5:4,0,2*Math.PI);ctx.fillStyle='#ffffff';ctx.fill();ctx.lineWidth=2;ctx.strokeStyle='#061014';ctx.stroke()
  }
  const last=points.length>1&&place(projection,center,points[points.length-1],size)
  if(last){measuredLine(points);ctx.font=TOTAL.font;ctx.textAlign='left';ctx.textBaseline='middle';text(ctx,totalText,last[0]+9,last[1],TOTAL)}
}

function imported(ctx:CanvasRenderingContext2D,projection:GeoProjection,size:Size,points:GuideState['imported']){
  const center=invert(projection,[size.width/2,size.height/2]),shown:{name:string;at:[number,number]}[]=[]
  ctx.beginPath()
  for(const point of points){const at=place(projection,center,point.position,size);if(!at)continue;shown.push({name:point.name,at});ctx.moveTo(at[0],at[1]-5);ctx.lineTo(at[0]+5,at[1]);ctx.lineTo(at[0],at[1]+5);ctx.lineTo(at[0]-5,at[1]);ctx.closePath()}
  ctx.fillStyle='#f6f2c4';ctx.fill();ctx.lineWidth=1.5;ctx.strokeStyle='#1d1a08';ctx.stroke()
  return shown
}

// The names of the reader's imported points, laid out by Orbcraft's label set (createMapLabels) in one pass: each name
// beside its diamond, clear of every diamond (markers), of the graticule labels and the scale bar drawn before
// (keepOut) and of the measured line's points; a name with no free place is left out rather than drawn over another.
const NAME_FONT=NAMES.font
function importedNames(ctx:CanvasRenderingContext2D,size:Size,shown:{name:string;at:[number,number]}[],keepOut:LabelBox[],vertices:[number,number][]){
  const labels=createMapLabels()
  ctx.font=NAME_FONT
  for(const [x,y] of vertices)labels.marker(x,y,5)
  shown.forEach(({name,at},i)=>{if(name)labels.point(at[0],at[1],ctx.measureText(name).width+4,14,name,{marker:6,id:String(i),font:NAME_FONT,offset:8})})
  for(const label of labels.layout({width:size.width,height:freeBottom(size),keepOut}))drawMapLabel(ctx,label,NAMES)
}

export function drawGuides(ctx:CanvasRenderingContext2D,projection:GeoProjection,size:Size,state:GuideState){
  ctx.save()
  try{
    const center=invert(projection,[size.width/2,size.height/2])
    const keepOut=state.labels&&center?graticuleLabels(ctx,projection,size,center):[]
    const shown=state.imported.length?imported(ctx,projection,size,state.imported):[]
    if(state.measure.length)measured(ctx,projection,size,state.measure)
    const bar=state.scale&&center?scale(ctx,projection,size,center):null
    if(bar)keepOut.push(bar)
    if(shown.length){
      const vertices=state.measure.map(point=>place(projection,center,point,size)).filter((at):at is [number,number]=>!!at)
      importedNames(ctx,size,shown,keepOut,vertices)
    }
  }finally{ctx.restore()}
}
