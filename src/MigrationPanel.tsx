// The migration panel, loaded on first use: every migration that has drawn routes with its time span, the length and the
// evidence status of its routes, an overview of all the spans on one time axis (Orbcraft's TimeAxis, with the ICS and
// marine-isotope scales behind it), and a replay that walks the main clock through one migration's span.
import {useEffect,useMemo,useRef,useState} from 'react'
import {Crosshair,Eye,EyeOff,Pause,Play,X} from 'lucide-react'
import {TimeAxis,DispersalLegend,type TimeAxisMarker} from '@dajiaohuang/orbcraft/react/content'
import {frameLoop} from '@dajiaohuang/orbcraft/data/concurrency'
import {chronologyIndexes} from '../shared/chronology'
import {filterRows,kindCounts,migrationAt,replayPlan,replayStep,routeStatusLabels,subjectKindLabel,type MigrationRow} from '../shared/migrations'
import {formatDistance} from '../shared/measure'
import {formatAge} from '../shared/time'
import {dispersalColor} from '../shared/dispersals'
import {useEvent} from './useEvent'
import {SheetHandle} from './SheetHandle'
import './MigrationPanel.css'

interface Props {
  rows:MigrationRow[];age:number;solo:string|null;onSolo:(id:string|null)=>void
  onAge:(age:number)=>void;onFit:(row:MigrationRow)=>void;onRead:(id:string)=>void;onClose:()=>void
}
// One colour per kind of subject, so the lanes of the overview and the chips of the list agree.
const kindColors=['#f2cf83','#6ddab1','#8fb8ff','#e59ac0','#c3a6ff','#ffa07a','#9ad0c2']
const replaySeconds=[6,12,24] as const

export function MigrationPanel({rows,age,solo,onSolo,onAge,onFit,onRead,onClose}:Props){
  const [kinds,setKinds]=useState<ReadonlySet<string>>(()=>new Set()),[activeOnly,setActiveOnly]=useState(false)
  const [replaying,setReplaying]=useState<string|null>(null),[seconds,setSeconds]=useState<(typeof replaySeconds)[number]>(12)
  const counts=useMemo(()=>kindCounts(rows),[rows])
  const colorOf=useMemo(()=>{const map=new Map(counts.map(({kind},i)=>[kind,kindColors[i%kindColors.length]]));return (kind:string)=>map.get(kind)??dispersalColor},[counts])
  const shown=useMemo(()=>filterRows(rows,{kinds,activeAt:activeOnly?age:null}),[rows,kinds,activeOnly,age])
  const latest=useRef({age,rows});latest.current={age,rows}
  const setAge=useEvent(onAge)
  // The replay moves the main clock one frame at a time from the migration's start to its end; a second press, closing
  // the panel or choosing another migration stops it.
  useEffect(()=>{
    if(!replaying)return
    const row=latest.current.rows.find(item=>item.id===replaying)
    if(!row){setReplaying(null);return}
    const plan=replayPlan(row,seconds)
    let value=plan.from
    setAge(value)
    const loop=frameLoop(elapsed=>{
      const step=replayStep(value,elapsed,plan);value=step.age;setAge(value)
      if(step.done){setReplaying(null);return false}
      return true
    })
    return()=>loop.stop()
  },[replaying,seconds,setAge])
  const markers=useMemo<TimeAxisMarker[]>(()=>rows.map(row=>({id:row.id,older:row.older,younger:row.younger,label:`${row.name} · ${formatAge(row.older)} — ${formatAge(row.younger)}`,color:colorOf(row.subjectKind),lane:subjectKindLabel(row.subjectKind),muted:shown.length<rows.length&&!shown.includes(row)})),[rows,shown,colorOf])
  const axisWindow=useMemo(()=>{
    const older=Math.max(...rows.map(row=>row.older),1),younger=Math.min(...rows.map(row=>row.younger),older-1)
    return {older:older*1.04,younger:Math.max(younger,0)}
  },[rows])
  // Round ages for the axis' labels in place of evenly spaced ones, which would read 193.2366 ka on a logarithmic axis.
  const ticks=useMemo(()=>[2e6,1e6,5e5,2e5,1e5,5e4,2e4,1e4,5e3,2e3,1e3,0].filter(value=>value<=axisWindow.older&&value>=axisWindow.younger),[axisWindow])
  const indexes=useMemo(()=>{const {ics,mis}=chronologyIndexes();return [ics,mis]},[])
  const axisBox=useRef<HTMLDivElement>(null),[width,setWidth]=useState(320)
  useEffect(()=>{
    const element=axisBox.current
    if(!element)return
    const observer=new ResizeObserver(([entry])=>setWidth(Math.max(200,Math.floor(entry.contentRect.width))))
    observer.observe(element);return()=>observer.disconnect()
  },[])
  const toggleKind=(kind:string)=>setKinds(previous=>{const next=new Set(previous);if(next.has(kind))next.delete(kind);else next.add(kind);return next})
  const routedCount=rows.filter(row=>row.routed).length
  const activeNow=rows.filter(row=>migrationAt(row,age).state==='active').length
  return <aside className="migration-panel floating-panel" aria-label="迁徙路线">
    <SheetHandle onClose={onClose}/>
    <header><h2>迁徙路线 <small>{rows.length} 条</small></h2><button aria-label="关闭迁徙面板" onClick={onClose}><X size={16}/></button></header>
    {rows.length===0?<p role="status">当前筛选下没有带路线的迁徙记录。</p>:<>
      <p className="migration-lead">{formatAge(age)}：{activeNow?`${activeNow} 条迁徙正在进行`:'没有迁徙落在这一年代'}。{routedCount<rows.length?`其中 ${routedCount} 条有可画的路线，其余只有年代记录。`:'点时间轴上的区间或下方列表可查看。'}路线是文献给出的示意走向，线型表示证据状态。</p>
      <div className="migration-axis" ref={axisBox}>
        <TimeAxis window={axisWindow} width={width} mapping={{mode:'log',knee:2000,origin:axisWindow.younger}} scales={indexes} ticks={ticks} markers={markers} stackMarkers={3} laneHeight={13} bandHeight={14} cursor={age} onCursorChange={onAge} selectedMarker={solo}
          onMarkerSelect={id=>{const row=rows.find(item=>item.id===id);if(row)onAge(Math.max(row.younger,Math.min(row.older,(row.older+row.younger)/2)))}} language="zh" ariaLabel="迁徙时间总览"/>
      </div>
      <div className="migration-filters" role="group" aria-label="按对象类别筛选">
        {counts.map(({kind,count})=><button key={kind} type="button" aria-pressed={kinds.has(kind)} onClick={()=>toggleKind(kind)}><i style={{background:colorOf(kind)}}/>{subjectKindLabel(kind)} {count}</button>)}
        <label><input type="checkbox" checked={activeOnly} onChange={event=>setActiveOnly(event.target.checked)}/>只看此刻进行中</label>
      </div>
      {solo&&<p className="migration-solo" role="status">地图只显示一条迁徙。<button type="button" onClick={()=>onSolo(null)}>显示全部</button></p>}
      <ul className="migration-list">
        {shown.map(row=>{
          const {state,progress}=migrationAt(row,age),playing=replaying===row.id,only=solo===row.id
          return <li key={row.id} data-state={state} data-solo={only||undefined}>
            <div className="migration-name"><i style={{background:colorOf(row.subjectKind)}}/><button type="button" className="migration-read" onClick={()=>onRead(row.id)}>{row.name}</button><small>{subjectKindLabel(row.subjectKind)}</small></div>
            <div className="migration-span">{formatAge(row.older)} → {formatAge(row.younger)}</div>
            <progress max={1} value={progress} aria-label={`${row.name}在 ${formatAge(age)} 的进度`}/>
            <div className="migration-state">{state==='before'?'尚未开始':state==='after'?'已结束':`进行中 ${Math.round(progress*100)}%`}（线性时钟，非速度）</div>
            <div className="migration-facts">{row.routed?<>{row.legs} 段 · {row.lengthM>0?`路线 ${formatDistance(row.lengthM)}`:'无路线长度'} · {Object.entries(row.statuses).map(([status,n])=>`${routeStatusLabels[status as keyof typeof routeStatusLabels]}${n>1?` ${n}`:''}`).join('、')}</>:'这个版本只记录了年代范围，没有可画的路线，地图上不画它。'}</div>
            <div className="migration-actions">
              {row.routed?<>
                <button type="button" aria-pressed={playing} onClick={()=>{if(playing)setReplaying(null);else{onSolo(row.id);setReplaying(row.id)}}}>{playing?<Pause size={14}/>:<Play size={14}/>}{playing?'暂停':'回放'}</button>
                <button type="button" onClick={()=>onFit(row)}><Crosshair size={14}/>定位</button>
                <button type="button" aria-pressed={only} onClick={()=>onSolo(only?null:row.id)}>{only?<EyeOff size={14}/>:<Eye size={14}/>}{only?'显示全部':'单独显示'}</button>
              </>:<button type="button" onClick={()=>onAge((row.older+row.younger)/2)}><Crosshair size={14}/>跳到这一年代</button>}
            </div>
          </li>
        })}
      </ul>
      {shown.length===0&&<p role="status">没有符合条件的迁徙。</p>}
      <label className="migration-speed">回放时长<select value={seconds} onChange={event=>setSeconds(Number(event.target.value) as typeof seconds)}>{replaySeconds.map(value=><option key={value} value={value}>{value} 秒走完一条</option>)}</select></label>
      <DispersalLegend language="zh" color={dispersalColor}/>
      <p className="migration-note">长度是文献路线折线在 WGS84 椭球上的长度，不是实际行程；坐标均为现代地理。背景色带是 ICS 国际地层表与 LR04 海洋同位素阶段，两者各自独立。</p>
    </>}
  </aside>
}
