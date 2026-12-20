import {memo,useEffect,useLayoutEffect,useMemo,useRef,useState} from 'react'
import {ChevronDown,ChevronLeft,ChevronRight,ChevronUp,Pause,Play,Plus,Minus,RotateCcw} from 'lucide-react'
import type {Category,Entity} from '../shared/model'
import {CIVILIZATION_WINDOW,formatAge,MAX_AGE,MIN_AGE,timeAt,timePosition,zoomTimeWindow,type TimeScale,type TimeWindow} from '../shared/time'
import {bandNotes,bandUnits,type BandScale} from '../shared/chronology'
import './TimelineFocus.css'
import {frameCoalesce,frameLoop} from '@dajiaohuang/orbcraft/data/concurrency'
import {useProgressiveCount} from '@dajiaohuang/orbcraft/react/hooks'
const focusWindows = [
  {id:'erectus',label:'直立人聚焦',older:2_000_000,younger:100_000},
  {id:'sapiens',label:'智人聚焦',older:350_000,younger:-100},
  {id:'civilization',label:'文明史聚焦',...CIVILIZATION_WINDOW},
] as const
interface Props {age:number;scale:TimeScale;window:TimeWindow;entities:Entity[];categories:Category[];onAgeChange:(age:number)=>void;onWindowChange:(window:TimeWindow)=>void;onSelect:(entity:Entity)=>void;selected?:string|null;collapsed?:boolean;onCollapsedChange?:(collapsed:boolean)=>void}
export function Timeline(props:Props){
  const [playing,setPlaying]=useState(false),[speed,setSpeed]=useState(10000),[width,setWidth]=useState(1000)
  const [bands,setBands]=useState<BandScale|'off'>(()=>{const value=new URLSearchParams(location.search).get('bands');return value==='mis'||value==='off'?value:'ics'})
  const svg=useRef<SVGSVGElement>(null),latest=useRef(props)
  // Dragged ages are applied once per frame with the latest pointer position.
  const [pickAge]=useState(()=>frameCoalesce((age:number)=>latest.current.onAgeChange(age)))
  useLayoutEffect(()=>{latest.current=props},[props])
  useEffect(()=>{const observer=new ResizeObserver(([entry])=>setWidth(entry.contentRect.width));observer.observe(svg.current!);return()=>{observer.disconnect();pickAge.cancel()}},[pickAge])
  useEffect(()=>{const url=new URL(location.href);if(bands==='ics')url.searchParams.delete('bands');else url.searchParams.set('bands',bands);history.replaceState(null,'',url)},[bands])
  useEffect(()=>{
    if(!playing)return
    // Each frame moves the age by the elapsed time (at most 0.1 s per frame) and stops at the window's youngest edge.
    let value=latest.current.age
    const loop=frameLoop(elapsed=>{
      if(elapsed>0){value=Math.max(latest.current.window.younger,value-speed*Math.min(elapsed/1000,.1));latest.current.onAgeChange(value)}
      if(value<=latest.current.window.younger){setPlaying(false);return false}
      return true
    })
    return()=>loop.stop()
  },[playing,speed])
  const pick=(clientX:number)=>{
    const rect=svg.current!.getBoundingClientRect()
    pickAge(timeAt((clientX-rect.left-12)/(rect.width-24),props.scale,props.window))
  }
  const position=Math.max(0,Math.min(1,timePosition(props.age,props.scale,props.window))),inner=Math.max(1,width-24),x=12+position*inner
  const stepAge=(direction:1|-1)=>{setPlaying(false);pickAge.cancel();props.onAgeChange(timeAt(position+direction*.01,props.scale,props.window))}
  // The band strip: the units of the chosen scale that tile the time line, clipped to the window; a name is written inside only where it fits.
  const bandRects=useMemo(()=>bands==='off'?[]:bandUnits(bands).flatMap(unit=>{
    const from=timePosition(unit.older,props.scale,props.window),to=timePosition(unit.younger,props.scale,props.window)
    if(to<=0||from>=1)return []
    const x0=12+Math.max(0,from)*inner,x1=12+Math.min(1,to)*inner,w=x1-x0
    if(w<.75)return []
    const name=unit.name.zh??unit.name.en,short=unit.abbreviation??name
    return [{id:unit.id,x:x0,w,label:w>=name.length*10+8?name:w>=short.length*7+6?short:'',title:`${name} · ${formatAge(unit.older)} — ${formatAge(unit.younger)}`,color:unit.color}]
  }),[bands,props.scale,props.window,inner])
  const focus = focusWindows.find(({older,younger})=>older===props.window.older&&younger===props.window.younger)
  const fullWindow = props.window.older===MAX_AGE&&props.window.younger===MIN_AGE
  const datedPlaces = useMemo(()=>focus
    ? props.entities.reduce((count,entity)=>count+(entity.places??[]).filter(place=>
        place.dated&&(place.older??Infinity)>=focus.younger&&(place.younger??-Infinity)<=focus.older).length,0)
    : 0,[focus,props.entities])
  const selectFocus = (id:string) => {
    const {older,younger} = focusWindows.find(window=>window.id===id) ?? {older:MAX_AGE,younger:MIN_AGE}
    setPlaying(false)
    pickAge.cancel()
    props.onAgeChange(Math.max(younger,Math.min(older,props.age)))
    props.onWindowChange({older,younger})
  }
  return <section className="timeline" aria-label="时间控制" data-collapsed={props.collapsed||undefined}>
    <div className="timeline-toolbar"><div className="time-heading"><span>时间</span><output aria-live={playing?'off':'polite'}>{formatAge(props.age)}</output></div>
      <div className="playback"><button className="step-button" aria-label="向更古老一步" onClick={()=>stepAge(-1)}><ChevronLeft size={15}/></button><button aria-label={playing?'暂停时间':'播放时间'} aria-pressed={playing} onClick={()=>{if(props.age<=props.window.younger)props.onAgeChange(props.window.older);setPlaying(v=>!v)}}>{playing?<Pause size={15}/>:<Play size={15}/>}</button><button className="step-button" aria-label="向更近一步" onClick={()=>stepAge(1)}><ChevronRight size={15}/></button><select aria-label="播放速度" value={speed} onChange={e=>setSpeed(Number(e.target.value))}>{[100,1000,10000,100000].map(value=><option key={value} value={value}>{formatAge(value)}/秒</option>)}</select></div>
      <div className="timeline-zoom"><button aria-label="缩小时间范围" onClick={()=>props.onWindowChange(zoomTimeWindow(props.window,props.scale,props.age,.5))}><Plus size={14}/></button><button aria-label="扩大时间范围" onClick={()=>props.onWindowChange(zoomTimeWindow(props.window,props.scale,props.age,2))}><Minus size={14}/></button><button aria-label="显示全部时间" onClick={()=>props.onWindowChange({older:MAX_AGE,younger:MIN_AGE})}><RotateCcw size={14}/></button></div>
      <select className="timeline-focus" aria-label="时间轴聚焦" value={focus?.id??(fullWindow?'all':'custom')} onChange={e=>selectFocus(e.target.value)}>
        {!focus&&!fullWindow&&<option value="custom" disabled>自定义范围</option>}
        <option value="all">全部年代</option>
        {focusWindows.map(({id,label})=><option key={id} value={id}>{label}</option>)}
      </select>
      <select className="timeline-focus timeline-bands" aria-label="时间轴背景分期" title={bands==='off'?'不显示分期':bandNotes[bands]} value={bands} onChange={e=>setBands(e.target.value as BandScale|'off')}><option value="ics">国际地层表</option><option value="mis">海洋同位素阶段</option><option value="off">不显示分期</option></select>
      <label className="exact-age">BP<input aria-label="输入年代 BP" type="number" min={MIN_AGE} max={MAX_AGE} value={Math.round(props.age)} onChange={e=>{setPlaying(false);const value=Number(e.target.value);if(Number.isFinite(value)){const age=Math.max(MIN_AGE,Math.min(MAX_AGE,value));if(age<props.window.younger||age>props.window.older)props.onWindowChange({older:MAX_AGE,younger:MIN_AGE});props.onAgeChange(age)}}}/></label>
      {props.collapsed&&<input className="timeline-mini" type="range" min={0} max={1000} step={1} aria-label="浏览年代" aria-valuetext={formatAge(props.age)} value={Math.round(position*1000)} onChange={e=>{setPlaying(false);pickAge(timeAt(Number(e.target.value)/1000,props.scale,props.window))}}/>}
      {props.onCollapsedChange&&<button className="timeline-collapse" aria-label={props.collapsed?'展开时间轴':'收起时间轴'} aria-expanded={!props.collapsed} onClick={()=>props.onCollapsedChange!(!props.collapsed)}>{props.collapsed?<ChevronUp size={16}/>:<ChevronDown size={16}/>}</button>}
    </div>
    <svg ref={svg} className="time-axis" viewBox={`0 0 ${width} 66`} role="slider" tabIndex={0} aria-label="浏览年代" aria-valuemin={Math.round(props.window.younger)} aria-valuemax={Math.round(props.window.older)} aria-valuenow={Math.round(props.age)} aria-valuetext={formatAge(props.age)}
      onPointerDown={e=>{if(e.button!==0)return;e.preventDefault();setPlaying(false);e.currentTarget.focus();e.currentTarget.setPointerCapture(e.pointerId);e.currentTarget.dataset.dragging='true';pick(e.clientX)}}
      onPointerMove={e=>{if(e.currentTarget.hasPointerCapture(e.pointerId))pick(e.clientX)}}
      onPointerUp={e=>{if(e.currentTarget.hasPointerCapture(e.pointerId)){pick(e.clientX);pickAge.flush();e.currentTarget.releasePointerCapture(e.pointerId);e.currentTarget.dataset.dragging='false'}}}
      onPointerCancel={e=>{pickAge.cancel();e.currentTarget.dataset.dragging='false'}}
      onKeyDown={e=>{let value=position;if(e.key==='ArrowRight')value+=.01;else if(e.key==='ArrowLeft')value-=.01;else if(e.key==='Home')value=0;else if(e.key==='End')value=1;else return;e.preventDefault();setPlaying(false);props.onAgeChange(timeAt(value,props.scale,props.window))}}>
      <rect width={width} height={66} fill="transparent"/>
      <line x1={12} x2={width-12} y1={40} y2={40} stroke="#2a4248"/>
      {Array.from({length:width<500?4:7},(_,i)=>{const length=width<500?4:7,p=i/(length-1),tx=12+p*inner;return <g key={i}><line x1={tx} x2={tx} y1={34} y2={48} stroke="#3b6265"/><text x={tx} y={20} textAnchor={i===0?'start':i===length-1?'end':'middle'}>{formatAge(timeAt(p,props.scale,props.window))}</text></g>})}
      {bandRects.map((band,i)=><g key={band.id} className="time-band"><rect x={band.x} y={52} width={Math.max(0,band.w-1)} height={11} rx={2} fill={band.color??(i%2?'#ffffff1c':'#ffffff0d')} fillOpacity={band.color?0.18:1} stroke="#3b6265" strokeWidth={.5}><title>{band.title}</title></rect>{band.label&&<text x={band.x+band.w/2} y={61} textAnchor="middle" className="time-band-label">{band.label}</text>}</g>)}
      <line x1={x} x2={x} y1={28} y2={61} stroke="#6ddab1" strokeWidth={2}/><circle cx={x} cy={40} r={6} fill="#6ddab1" stroke="#d5f7e8" strokeWidth={1.5}/>
    </svg>
    <TimeRanges entities={props.entities} categories={props.categories} scale={props.scale} window={props.window} onSelect={props.onSelect} selected={props.selected}/>
    <div className="timeline-caption"><span>{focus?`当前筛选 · ${datedPlaces} 条带年代位置`:'拖动选择年代'}</span><span>区间表示已有材料的年代范围</span></div>
  </section>
}

// About 1,800 range buttons arrive with the catalogue. 60 are rendered at first and 120 more per frame (the selected one from the start), so
// their render, style and layout no longer block one frame; they are appended in order, so the final buttons and their
// nth-child rows are the same as rendering all at once.
const RANGES_FIRST=60,RANGES_PER_FRAME=120
const TimeRanges=memo(function TimeRanges(props:Pick<Props,'entities'|'categories'|'scale'|'window'|'onSelect'|'selected'>){const selectedIndex=props.selected?props.entities.findIndex(entity=>entity.id===props.selected):-1,count=useProgressiveCount(props.entities.length,{initial:RANGES_FIRST,step:RANGES_PER_FRAME,include:selectedIndex});return (<div className="time-ranges">{props.entities.slice(0,count).map(entity=>{if(entity.older===null&&entity.younger===null)return null;const start=timePosition(entity.older??props.window.older,props.scale,props.window),end=timePosition(entity.younger??props.window.younger,props.scale,props.window);if(end<0||start>1)return null;const color=props.categories.find(c=>c.kinds.includes(entity.kind))?.color??'#6ddab1';const selected=entity.id===props.selected;return <button key={entity.id} className={selected?"time-range selected":"time-range"} aria-current={selected?"true":undefined} title={`${entity.name}：${formatAge(entity.older)}—${formatAge(entity.younger)}`} aria-label={`阅读${entity.name}年代范围`} style={{left:`${Math.max(0,start)*100}%`,width:`${Math.max(.4,(Math.min(1,end)-Math.max(0,start))*100)}%`,background:color}} onClick={()=>props.onSelect(entity)}><span>{entity.name}</span></button>})}</div>)})
