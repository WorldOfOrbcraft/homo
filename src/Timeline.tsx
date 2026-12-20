import {memo,useEffect,useLayoutEffect,useMemo,useRef,useState,useSyncExternalStore} from 'react'
import type {CSSProperties,KeyboardEvent as ReactKeyboardEvent,PointerEvent as ReactPointerEvent} from 'react'
import {ChevronDown,ChevronLeft,ChevronRight,ChevronUp,Pause,Play,Plus,Minus,RotateCcw} from 'lucide-react'
import type {Category,Entity} from '../shared/model'
import {CIVILIZATION_WINDOW,FULL_WINDOW,formatAge,MAX_AGE,MIN_AGE,panTimeWindow,timeAt,timePosition,zoomTimeWindow,type TimeScale,type TimeWindow} from '../shared/time'
import {bandNotes,type BandScale} from '../shared/chronology'
import {bandRects,densityPath,placeDensity} from '../shared/timelineView'
import './TimelineFocus.css'
import {frameCoalesce,frameLoop} from '@dajiaohuang/orbcraft/data/concurrency'
import {useProgressiveCount} from '@dajiaohuang/orbcraft/react/hooks'
const focusWindows = [
  {id:'erectus',label:'直立人聚焦',older:2_000_000,younger:100_000},
  {id:'sapiens',label:'智人聚焦',older:350_000,younger:-100},
  {id:'civilization',label:'文明史聚焦',...CIVILIZATION_WINDOW},
] as const
interface Props {age:number;scale:TimeScale;window:TimeWindow;entities:Entity[];categories:Category[];onAgeChange:(age:number)=>void;onWindowChange:(window:TimeWindow)=>void;onSelect:(entity:Entity)=>void;selected?:string|null;collapsed?:boolean;onCollapsedChange?:(collapsed:boolean)=>void}
// The axis has 12 px of margin on each side. On a phone, or below 500 px, it is the compact strip (one band row, as tall as
// the phone's CSS gave it before); wider, a second band row shows the coarser rank (epochs above their stages) and the strip
// is 12 px taller, which TimelineFocus.css adds to the timeline's height.
const MARGIN=12
const layout=(compact:boolean)=>compact?{text:17,axis:33,band:43,rows:1,height:58,density:10}:{text:20,axis:40,band:52,rows:2,height:78,density:14}
// The phone layout of App.css and TimelineFocus.css (the timeline's height there is set for the compact strip).
const PHONE='(max-width: 700px)'
const subscribePhone=(change:()=>void)=>{const query=matchMedia(PHONE);query.addEventListener('change',change);return()=>query.removeEventListener('change',change)}
const isPhone=()=>matchMedia(PHONE).matches
// One notch of a mouse wheel (deltaY 100) scales the window by e^0.15, about 16 %.
const WHEEL_ZOOM=.0015
export function Timeline(props:Props){
  const [playing,setPlaying]=useState(false),[speed,setSpeed]=useState(10000),[width,setWidth]=useState(1000)
  const [bands,setBands]=useState<BandScale|'off'>(()=>{const value=new URLSearchParams(location.search).get('bands');return value==='mis'||value==='off'?value:'ics'})
  const svg=useRef<SVGSVGElement>(null),latest=useRef(props)
  // Dragged ages and gesture windows are applied once per frame with the latest pointer positions.
  const [pickAge]=useState(()=>frameCoalesce((age:number)=>latest.current.onAgeChange(age)))
  const [pickWindow]=useState(()=>frameCoalesce((window:TimeWindow)=>latest.current.onWindowChange(window)))
  useLayoutEffect(()=>{latest.current=props},[props])
  useEffect(()=>{const observer=new ResizeObserver(([entry])=>setWidth(entry.contentRect.width));observer.observe(svg.current!);return()=>{observer.disconnect();pickAge.cancel();pickWindow.cancel()}},[pickAge,pickWindow])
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
  const phone=useSyncExternalStore(subscribePhone,isPhone,()=>false)
  const compact=phone||width<500,geometry=layout(compact),inner=Math.max(1,width-2*MARGIN)
  const unitAt=(clientX:number)=>{const rect=svg.current!.getBoundingClientRect();return (clientX-rect.left-MARGIN)/Math.max(1,rect.width-2*MARGIN)}
  const pick=(clientX:number)=>pickAge(timeAt(unitAt(clientX),props.scale,props.window))
  // Zooming about the pointer or panning can leave the age outside the window: the cursor then waits at the nearer edge, faint and dashed.
  const exact=timePosition(props.age,props.scale,props.window),outside=exact<0||exact>1
  const position=Math.max(0,Math.min(1,exact)),x=MARGIN+position*inner
  const stepAge=(direction:1|-1)=>{setPlaying(false);pickAge.cancel();props.onAgeChange(timeAt(position+direction*.01,props.scale,props.window))}
  const zoomAbout=(age:number,factor:number)=>props.onWindowChange(zoomTimeWindow(props.window,props.scale,age,factor))

  // Wheel and trackpad: a vertical turn scales the window about the age under the pointer, a horizontal one (or Shift with
  // the wheel) moves it. React's wheel listeners are passive, so this one goes on the element to keep the page from scrolling.
  const onWheel=(event:WheelEvent)=>{
    const {window,scale}=latest.current
    const sideways=event.shiftKey?event.deltaY||event.deltaX:Math.abs(event.deltaX)>Math.abs(event.deltaY)?event.deltaX:0
    const unit=event.deltaMode===1?16:event.deltaMode===2?inner:1
    let next:TimeWindow
    if(sideways)next=panTimeWindow(window,scale,sideways*unit/inner)
    else if(event.deltaY)next=zoomTimeWindow(window,scale,timeAt(unitAt(event.clientX),scale,window),Math.exp(event.deltaY*unit*WHEEL_ZOOM))
    else return
    event.preventDefault()
    if(next.older!==window.older||next.younger!==window.younger)pickWindow(next)
  }
  const wheel=useRef(onWheel);wheel.current=onWheel
  useEffect(()=>{const element=svg.current!,listener=(event:WheelEvent)=>wheel.current(event);element.addEventListener('wheel',listener,{passive:false});return()=>element.removeEventListener('wheel',listener)},[])

  // Pointers on the axis: one drags the cursor through time; a second finger turns the gesture into a pinch that scales
  // the window about the age between the fingers and moves it with them. Each frame is computed from the window and
  // positions at the start of the pinch, so the age under the fingers stays under them.
  // A finger only moves the cursor once it moves (or lifts), so the first finger of a pinch leaves the age alone; should the
  // age have moved already, the pinch puts back the age the gesture started from.
  const pointers=useRef(new Map<number,number>()),pinch=useRef<{window:TimeWindow;mid:number;spread:number;age:number}|null>(null),gestureAge=useRef<number|null>(null),pinched=useRef(false)
  const startPinch=()=>{
    const [a,b]=[...pointers.current.values()],mid=(unitAt(a)+unitAt(b))/2
    pickAge.cancel()
    if(gestureAge.current!==null&&gestureAge.current!==latest.current.age)latest.current.onAgeChange(gestureAge.current)
    pinched.current=true
    pinch.current={window:latest.current.window,mid,spread:Math.max(8,Math.abs(a-b)),age:timeAt(mid,latest.current.scale,latest.current.window)}
  }
  const movePinch=()=>{
    const state=pinch.current
    if(!state||pointers.current.size<2)return
    const [a,b]=[...pointers.current.values()],{scale}=latest.current
    const zoomed=zoomTimeWindow(state.window,scale,state.age,state.spread/Math.max(8,Math.abs(a-b)))
    pickWindow(panTimeWindow(zoomed,scale,state.mid-(unitAt(a)+unitAt(b))/2))
  }
  const onPointerDown=(event:ReactPointerEvent<SVGSVGElement>)=>{
    if(event.button!==0)return
    event.preventDefault();setPlaying(false)
    const element=event.currentTarget
    element.focus({preventScroll:true});element.setPointerCapture(event.pointerId)
    pointers.current.set(event.pointerId,event.clientX)
    if(pointers.current.size===2){startPinch();element.dataset.dragging='pinch';return}
    if(pointers.current.size>2)return
    gestureAge.current=latest.current.age
    element.dataset.dragging='true'
    if(event.pointerType!=='touch')pick(event.clientX)
  }
  const onPointerMove=(event:ReactPointerEvent<SVGSVGElement>)=>{
    if(!pointers.current.has(event.pointerId))return
    pointers.current.set(event.pointerId,event.clientX)
    if(pinch.current)movePinch();else if(!pinched.current)pick(event.clientX)
  }
  const endPointer=(event:ReactPointerEvent<SVGSVGElement>,cancelled:boolean)=>{
    if(!pointers.current.has(event.pointerId))return
    const element=event.currentTarget
    if(element.hasPointerCapture(event.pointerId))element.releasePointerCapture(event.pointerId)
    pointers.current.delete(event.pointerId)
    if(pinched.current){
      // The pinch ends with the first finger lifted; until the last one lifts, the others do not drag the cursor.
      if(pinch.current&&pointers.current.size<2){pickWindow.flush();pinch.current=null}
      if(pointers.current.size===0){element.dataset.dragging='false';gestureAge.current=null;pinched.current=false}
      return
    }
    if(cancelled)pickAge.cancel();else{pick(event.clientX);pickAge.flush()}
    if(pointers.current.size===0){element.dataset.dragging='false';gestureAge.current=null}
  }
  const onKeyDown=(event:ReactKeyboardEvent<SVGSVGElement>)=>{
    let value=position
    if(event.shiftKey&&(event.key==='ArrowLeft'||event.key==='ArrowRight')){event.preventDefault();props.onWindowChange(panTimeWindow(props.window,props.scale,event.key==='ArrowLeft'?-.1:.1));return}
    if(event.key==='+'||event.key==='='){event.preventDefault();zoomAbout(props.age,.5);return}
    if(event.key==='-'||event.key==='_'){event.preventDefault();zoomAbout(props.age,2);return}
    if(event.key==='ArrowRight')value+=.01;else if(event.key==='ArrowLeft')value-=.01
    else if(event.key==='PageDown')value+=.1;else if(event.key==='PageUp')value-=.1
    else if(event.key==='Home')value=0;else if(event.key==='End')value=1;else return
    event.preventDefault();setPlaying(false);props.onAgeChange(timeAt(value,props.scale,props.window))
  }

  // Band rows of the chosen scale (Orbcraft's visibleChronoBands through shared/timelineView.ts): the finest legible rank,
  // and on a wide strip the rank above it.
  const bandRows=useMemo(()=>bands==='off'?{ranks:[],rects:[]}:bandRects(bands,props.scale,props.window,inner,{rows:geometry.rows}),[bands,props.scale,props.window,inner,geometry.rows])
  // The catalogue's dated places over the window, in 4 px slices, as a faint area above the axis line.
  const density=useMemo(()=>densityPath(placeDensity(props.entities,props.scale,props.window,Math.max(1,Math.floor(inner/4))),MARGIN,inner,geometry.axis,geometry.density),[props.entities,props.scale,props.window,inner,geometry.axis,geometry.density])
  const bandTop=geometry.band+(geometry.rows-Math.max(1,bandRows.ranks.length))*12
  const focus = focusWindows.find(({older,younger})=>older===props.window.older&&younger===props.window.younger)
  const fullWindow = props.window.older===MAX_AGE&&props.window.younger===MIN_AGE
  const datedPlaces = useMemo(()=>focus
    ? props.entities.reduce((count,entity)=>count+(entity.places??[]).filter(place=>
        place.dated&&(place.older??Infinity)>=focus.younger&&(place.younger??-Infinity)<=focus.older).length,0)
    : 0,[focus,props.entities])
  const selectFocus = (id:string) => {
    const {older,younger} = focusWindows.find(window=>window.id===id) ?? FULL_WINDOW
    setPlaying(false)
    pickAge.cancel()
    props.onAgeChange(Math.max(younger,Math.min(older,props.age)))
    props.onWindowChange({older,younger})
  }
  // On a phone a vertical swipe on the toolbar folds the timeline to its one-row form (down) or opens it again (up).
  const swipe=useRef<{id:number;y:number}|null>(null)
  // The toolbar keeps the finger (pointer capture) so that the lift is seen below it; TimelineFocus.css leaves only
  // horizontal panning to the browser there, so a vertical swipe is not taken over as a scroll.
  const onToolbarPointerDown=(event:ReactPointerEvent<HTMLDivElement>)=>{if(event.pointerType==='touch'&&props.onCollapsedChange&&!(event.target as Element).closest('button,select,input,label')){event.currentTarget.setPointerCapture(event.pointerId);swipe.current={id:event.pointerId,y:event.clientY}}}
  const onToolbarPointerUp=(event:ReactPointerEvent<HTMLDivElement>)=>{
    const state=swipe.current;swipe.current=null
    if(!state||state.id!==event.pointerId)return
    const dy=event.clientY-state.y
    if(dy>36&&!props.collapsed)props.onCollapsedChange!(true)
    else if(dy< -36&&props.collapsed)props.onCollapsedChange!(false)
  }
  // Tick labels, the two ends always and a middle one only where it clears its neighbours by 8 px (monospace at 0.6 em:
  // 5.4 px a character on the phone's 9 px text, 6 px on the 10 px one), so the end label of a window that reaches past
  // 1950 (−10000 BP · 11950 CE) no longer runs into the one before it.
  const tickCount=compact?4:7
  const ticks=useMemo(()=>{
    const charWidth=compact?5.4:6,labels=Array.from({length:tickCount},(_,i)=>{const p=i/(tickCount-1),at=MARGIN+p*inner,text=formatAge(timeAt(p,props.scale,props.window)),w=text.length*charWidth
      return {at,text,show:true,left:i===0?at:i===tickCount-1?at-w:at-w/2,right:i===0?at+w:i===tickCount-1?at:at+w/2}})
    let previous=labels[0]
    const last=labels[labels.length-1]
    for(const label of labels.slice(1,-1)){label.show=label.left>=previous.right+8&&label.right+8<=last.left;if(label.show)previous=label}
    return labels
  },[compact,tickCount,inner,props.scale,props.window])
  return <section className="timeline" aria-label="时间控制" data-collapsed={props.collapsed||undefined} data-bands={bandRows.ranks.length||undefined}>
    <div className="timeline-toolbar" onPointerDown={onToolbarPointerDown} onPointerUp={onToolbarPointerUp} onPointerCancel={()=>{swipe.current=null}}><div className="time-heading"><span>时间</span><output aria-live={playing?'off':'polite'}>{formatAge(props.age)}</output></div>
      <div className="playback"><button className="step-button" aria-label="向更古老一步" onClick={()=>stepAge(-1)}><ChevronLeft size={15}/></button><button aria-label={playing?'暂停时间':'播放时间'} aria-pressed={playing} onClick={()=>{if(props.age<=props.window.younger)props.onAgeChange(props.window.older);setPlaying(v=>!v)}}>{playing?<Pause size={15}/>:<Play size={15}/>}</button><button className="step-button" aria-label="向更近一步" onClick={()=>stepAge(1)}><ChevronRight size={15}/></button><select aria-label="播放速度" value={speed} onChange={e=>setSpeed(Number(e.target.value))}>{[100,1000,10000,100000].map(value=><option key={value} value={value}>{formatAge(value)}/秒</option>)}</select></div>
      <div className="timeline-zoom"><button aria-label="缩小时间范围" onClick={()=>zoomAbout(props.age,.5)}><Plus size={14}/></button><button aria-label="扩大时间范围" onClick={()=>zoomAbout(props.age,2)}><Minus size={14}/></button><button aria-label="显示全部时间" onClick={()=>props.onWindowChange(FULL_WINDOW)}><RotateCcw size={14}/></button></div>
      <select className="timeline-focus" aria-label="时间轴聚焦" value={focus?.id??(fullWindow?'all':'custom')} onChange={e=>selectFocus(e.target.value)}>
        {!focus&&!fullWindow&&<option value="custom" disabled>自定义范围 · {formatAge(props.window.older)}—{formatAge(props.window.younger)}</option>}
        <option value="all">全部年代</option>
        {focusWindows.map(({id,label})=><option key={id} value={id}>{label}</option>)}
      </select>
      <select className="timeline-focus timeline-bands" aria-label="时间轴背景分期" title={bands==='off'?'不显示分期':bandNotes[bands]} value={bands} onChange={e=>setBands(e.target.value as BandScale|'off')}><option value="ics">国际地层表</option><option value="mis">海洋同位素阶段</option><option value="off">不显示分期</option></select>
      <label className="exact-age">BP<input aria-label="输入年代 BP" type="number" min={MIN_AGE} max={MAX_AGE} value={Math.round(props.age)} onChange={e=>{setPlaying(false);const value=Number(e.target.value);if(Number.isFinite(value)){const age=Math.max(MIN_AGE,Math.min(MAX_AGE,value));if(age<props.window.younger||age>props.window.older)props.onWindowChange(FULL_WINDOW);props.onAgeChange(age)}}}/></label>
      {props.collapsed&&<input className="timeline-mini" type="range" min={0} max={1000} step={1} aria-label="浏览年代" aria-valuetext={formatAge(props.age)} value={Math.round(position*1000)} onChange={e=>{setPlaying(false);pickAge(timeAt(Number(e.target.value)/1000,props.scale,props.window))}}/>}
      {props.onCollapsedChange&&<button className="timeline-collapse" aria-label={props.collapsed?'展开时间轴':'收起时间轴'} aria-expanded={!props.collapsed} onClick={()=>props.onCollapsedChange!(!props.collapsed)}>{props.collapsed?<ChevronUp size={16}/>:<ChevronDown size={16}/>}</button>}
    </div>
    <svg ref={svg} className="time-axis" style={{height:geometry.height}} viewBox={`0 0 ${width} ${geometry.height}`} role="slider" tabIndex={0} aria-label="浏览年代" aria-description="拖动选择年代；滚轮或双指捏合缩放时间范围，Shift 加滚轮或 Shift 加方向键平移，加号和减号缩放" aria-valuemin={Math.round(props.window.younger)} aria-valuemax={Math.round(props.window.older)} aria-valuenow={Math.round(props.age)} aria-valuetext={formatAge(props.age)}
      onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={event=>endPointer(event,false)} onPointerCancel={event=>endPointer(event,true)} onLostPointerCapture={event=>{if(pointers.current.has(event.pointerId))endPointer(event,true)}} onKeyDown={onKeyDown}>
      <rect width={width} height={geometry.height} fill="transparent"/>
      {density&&<path className="time-density" d={density}><title>目录中带年代位置的年代覆盖（按记录计，不代表人口或遗址数量）</title></path>}
      <line x1={MARGIN} x2={width-MARGIN} y1={geometry.axis} y2={geometry.axis} stroke="#2a4248"/>
      {ticks.map((tick,i)=><g key={i} className="time-tick"><line x1={tick.at} x2={tick.at} y1={geometry.axis-6} y2={geometry.axis+8} stroke="#3b6265"/>{tick.show&&<text x={tick.at} y={geometry.text} textAnchor={i===0?'start':i===tickCount-1?'end':'middle'}>{tick.text}</text>}</g>)}
      {bandRows.rects.map((band,i)=><g key={band.id} className="time-band" data-rank={bandRows.ranks[band.row]}><rect x={MARGIN+band.x} y={bandTop+band.row*12} width={Math.max(0,band.w-1)} height={11} rx={2} fill={band.color??(i%2?'#ffffff1c':'#ffffff0d')} fillOpacity={band.color?0.18:1} stroke="#3b6265" strokeWidth={.5}><title>{band.title}</title></rect>{band.label&&<text x={MARGIN+band.x+band.w/2} y={bandTop+band.row*12+9} textAnchor="middle" className="time-band-label">{band.label}</text>}</g>)}
      <g className="time-cursor" data-outside={outside||undefined} opacity={outside?.5:undefined}><line x1={x} x2={x} y1={geometry.axis-12} y2={geometry.height-3} stroke="#6ddab1" strokeWidth={2} strokeDasharray={outside?'3 3':undefined}/><circle cx={x} cy={geometry.axis} r={6} fill="#6ddab1" stroke="#d5f7e8" strokeWidth={1.5}/></g>
    </svg>
    <TimeRanges entities={props.entities} categories={props.categories} scale={props.scale} window={props.window} onSelect={props.onSelect} selected={props.selected}/>
    <div className="timeline-caption"><span>{focus?`当前筛选 · ${datedPlaces} 条带年代位置`:compact?'拖动选年代 · 双指缩放':'拖动选择年代 · 滚轮缩放 · Shift 加滚轮平移'}</span><span>区间为已有材料的年代范围 · 阴影为带年代位置的记录覆盖</span></div>
  </section>
}

// About 1,800 range buttons arrive with the catalogue. 60 are rendered at first and 120 more per frame (the selected one from the start), so
// their render, style and layout no longer block one frame; they are appended in order, so the final buttons and their
// nth-child rows are the same as rendering all at once.
const RANGES_FIRST=60,RANGES_PER_FRAME=120
const TimeRanges=memo(function TimeRanges(props:Pick<Props,'entities'|'categories'|'scale'|'window'|'onSelect'|'selected'>){const selectedIndex=props.selected?props.entities.findIndex(entity=>entity.id===props.selected):-1,count=useProgressiveCount(props.entities.length,{initial:RANGES_FIRST,step:RANGES_PER_FRAME,include:selectedIndex});return (<div className="time-ranges">{props.entities.slice(0,count).map(entity=>{if(entity.older===null&&entity.younger===null)return null;const start=timePosition(entity.older??props.window.older,props.scale,props.window),end=timePosition(entity.younger??props.window.younger,props.scale,props.window);if(end<0||start>1)return null;const color=props.categories.find(c=>c.kinds.includes(entity.kind))?.color??'#6ddab1';const selected=entity.id===props.selected;return <button key={entity.id} className={selected?"time-range selected":"time-range"} aria-current={selected?"true":undefined} title={`${entity.name}：${formatAge(entity.older)}—${formatAge(entity.younger)}`} aria-label={`阅读${entity.name}年代范围`} style={{left:`${Math.max(0,start)*100}%`,'--w':Math.max(.4,(Math.min(1,end)-Math.max(0,start))*100),'--bar':color} as CSSProperties} onClick={()=>props.onSelect(entity)}><span>{entity.name}</span></button>})}</div>)})
