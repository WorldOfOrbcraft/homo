// What the timeline draws besides its cursor: the chronology band rows and the density of dated places. Both are pure
// functions of the window, the scale and the width, so they are tested without a page (tests/timeline-view.test.ts).
import {indexChronoScale,visibleChronoBands,type ChronoIndex,type ChronoScale} from '@dajiaohuang/orbcraft/content'
import {chronologyScales,type BandScale} from './chronology'
import {axisValue,axisWindow,formatAge,timePosition,type TimeScale,type TimeWindow} from './time'

export interface BandRect {id:string;row:number;x:number;w:number;label:string;title:string;color?:string}

// Orbcraft's visibleChronoBands maps ages with its own linear or log mapping; the page's log axis is its own (shared/time.ts),
// so each scale is indexed once with its ages mapped to the page's axis and banded on a linear axis. Positions are then
// those of timePosition exactly, on either scale.
const indexes=new Map<string,ChronoIndex>()
function axisIndex(bands:BandScale,scale:TimeScale):ChronoIndex{
  const key=bands+'/'+scale
  let index=indexes.get(key)
  if(!index){
    const source=chronologyScales[bands]
    const mapped:ChronoScale={...source,units:source.units.map(unit=>({...unit,older:axisValue(unit.older,scale),younger:axisValue(unit.younger,scale)}))}
    indexes.set(key,index=indexChronoScale(mapped))
  }
  return index
}

/**
 * The band rows of a scale across a window `width` pixels wide, coarse to fine, each a rank of the scale (Orbcraft's
 * visibleChronoBands: a finer rank appears once its median visible unit is at least `minPixels` wide, so zooming in
 * reveals the stages inside an epoch). At most the finest `rows` ranks are kept, renumbered from 0. A unit narrower than
 * 0.75 px is left out; a name is written where it fits (10 px a character, the abbreviation at 7 px a character).
 */
export function bandRects(bands:BandScale,scale:TimeScale,window:TimeWindow,width:number,{rows=2,minPixels=18}:{rows?:number;minPixels?:number}={}):{ranks:string[];rects:BandRect[]}{
  if(!(width>0))return {ranks:[],rects:[]}
  const visible=visibleChronoBands(axisIndex(bands,scale),axisWindow(window,scale),width,{minPixels})
  const first=Math.max(0,visible.ranks.length-rows),source=chronologyScales[bands].units
  const rects:BandRect[]=[]
  for(const band of visible.bands){
    if(band.row<first)continue
    const w=band.end-band.start
    if(w<.75)continue
    // The title gives the unit's own ages, not the mapped ones the index holds.
    const unit=source.find(item=>item.id===band.unit.id)??band.unit
    const name=unit.name.zh??unit.name.en,short=unit.abbreviation??name
    rects.push({id:unit.id,row:band.row-first,x:band.start,w,
      label:w>=name.length*10+8?name:w>=short.length*7+6?short:'',
      title:`${name} · ${formatAge(unit.older)} — ${formatAge(unit.younger)}`,color:unit.color})
  }
  return {ranks:visible.ranks.slice(first),rects}
}

export interface DatedSpan {older:number|null;younger:number|null;dated?:boolean}

/**
 * How many dated places of the listed records each of `bins` equal slices of the window overlaps. A place counts in
 * every slice its own dated range reaches (a single age in one slice); undated places and places with neither age are
 * left out. This is the catalogue's coverage over time, not a measure of population or of how many sites existed.
 */
export function placeDensity(records:readonly {places?:readonly DatedSpan[]}[],scale:TimeScale,window:TimeWindow,bins:number):Uint32Array{
  const n=Math.max(1,Math.floor(bins)),steps=new Int32Array(n+1)
  for(const record of records)for(const place of record.places??[]){
    if(!place.dated||(place.older===null&&place.younger===null))continue
    const older=place.older??place.younger!,younger=place.younger??place.older!
    const from=timePosition(older,scale,window),to=timePosition(younger,scale,window)
    if(to<0||from>1||Number.isNaN(from)||Number.isNaN(to))continue
    const a=Math.min(n-1,Math.max(0,Math.floor(from*n))),b=Math.min(n-1,Math.max(0,Math.floor(to*n)))
    steps[Math.min(a,b)]++;steps[Math.max(a,b)+1]--
  }
  const counts=new Uint32Array(n)
  for(let i=0,run=0;i<n;i++){run+=steps[i];counts[i]=run}
  return counts
}

/**
 * The density as a closed SVG area along the axis: `x0` to `x0 + width`, from `base` up by at most `height` pixels.
 * Heights grow with the square root of the count, so a few sparse periods stay visible next to the densest one.
 */
export function densityPath(counts:ArrayLike<number>,x0:number,width:number,base:number,height:number):string{
  let max=0
  for(let i=0;i<counts.length;i++)max=Math.max(max,counts[i])
  if(!max||!counts.length)return ''
  const step=width/counts.length,y=(count:number)=>(base-Math.sqrt(count/max)*height).toFixed(1)
  let d=`M${x0.toFixed(1)} ${base}`
  for(let i=0;i<counts.length;i++)d+=`L${(x0+i*step).toFixed(1)} ${y(counts[i])}L${(x0+(i+1)*step).toFixed(1)} ${y(counts[i])}`
  return d+`L${(x0+width).toFixed(1)} ${base}Z`
}
