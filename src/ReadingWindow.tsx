import {lazy,memo,Suspense,useLayoutEffect,useRef,useState} from 'react'
import {ArrowLeft,ArrowUpRight,Maximize2,Minimize2,Minus,X} from 'lucide-react'
import {claimFromSources,indexClaims,makeRef,type ContentEvent} from '@dajiaohuang/orbcraft/content'
import {EventLedger,EvidenceList} from '@dajiaohuang/orbcraft/react/content'
import type {Catalogue,Entity,Source} from '../shared/model'
const SeriesChart=lazy(()=>import('./SeriesChart').then(module=>({default:module.SeriesChart})))
import {formatAge} from '../shared/time'
interface Props {entity:Entity|null;data:Catalogue|null;onClose:()=>void;onSelect:(entity:Entity)=>void;onLocate:()=>void;loading?:boolean;error?:string}
export const ReadingWindow=memo(function ReadingWindow({entity,data,onClose,onSelect,onLocate,loading,error}:Props){
  const [tabs,setTabs]=useState<Record<string,'reading'|'sources'>>({}),[expanded,setExpanded]=useState(false),[collapsedKey,setCollapsedKey]=useState<string|null>(null)
  const entityKey=entity?.id??'about',tab=tabs[entityKey]??'reading',collapsed=collapsedKey===entityKey
  const setTab=(next:'reading'|'sources')=>setTabs(previous=>({...previous,[entityKey]:next}))
  const setCollapsed=(value:boolean)=>setCollapsedKey(value?entityKey:null)
  const scroll=useRef<HTMLDivElement>(null),positions=useRef<Record<string,number>>({}),last=useRef('')
  const key=`${entity?.id??'about'}:${tab}`
  // Writing scrollTop forces a layout of the page. A newly mounted window is already at the top, so its first key is not
  // written: when it mounts with the catalogue, that layout was most of a long task on a slow phone.
  useLayoutEffect(()=>{if(scroll.current&&last.current)scroll.current.scrollTop=positions.current[key]??0;last.current=key},[key])
  const sources=data?.sources.filter(s=>entity?.sourceIds.includes(s.id))??[]
  const relations=data?.relations.filter(r=>r.from===entity?.id||r.to===entity?.id)??[]
  return <aside className={`reader ${expanded?'is-expanded':''} ${collapsed?'is-collapsed':''}`} aria-label={entity?.name??'关于 homo'}>
    <header className="reader-toolbar"><strong>{entity?.name??'关于 homo'}</strong><div>{collapsed?<button aria-label="恢复阅读窗" onClick={()=>setCollapsed(false)}>继续阅读</button>:<><button aria-label="收起阅读窗" onClick={()=>setCollapsed(true)}><Minus size={16}/></button><button aria-label={expanded?'缩小阅读窗':'展开阅读窗'} onClick={()=>setExpanded(v=>!v)}>{expanded?<Minimize2 size={16}/>:<Maximize2 size={16}/>}</button></>}<button aria-label="关闭阅读窗" onClick={onClose}><X size={17}/></button></div></header>
    <div className="reader-body" hidden={collapsed}>
      {entity&&<nav className="reader-tabs" aria-label="阅读内容"><button aria-pressed={tab==='reading'} onClick={()=>setTab('reading')}>正文</button><button aria-pressed={tab==='sources'} onClick={()=>setTab('sources')}>来源与材料 <span>{sources.length}</span></button></nav>}
      <div className="reader-scroll" ref={scroll} onScroll={e=>{positions.current[last.current]=e.currentTarget.scrollTop}}>
        {entity?<><article hidden={tab!=='reading'}><div className="eyebrow">{data?.categories.find(c=>c.kinds.includes(entity.kind))?.label}</div><h1>{entity.name}</h1>{entity.scientificName&&<p className="reader-latin">{entity.scientificName}</p>}<p className="reader-lead">{entity.summary}</p><div className="date-box"><strong>{entity.haplogroupSurvey?'现代调查':formatAge(entity.older)+' — '+formatAge(entity.younger)}</strong><p>{entity.dateNote}</p></div>{loading&&<p role="status">正在读取正文…</p>}{error&&<p role="alert">{error}</p>}<h2>材料记录了什么</h2>{entity.body.split(/\n\n+/).filter(Boolean).map((text,index)=><p key={index}>{text}</p>)}<AncientSampleDetails entity={entity}/><HaplogroupSurveyDetails entity={entity}/>{entity.event&&<EventDetails entity={entity} sources={sources}/>}<Suspense fallback={<p role="status">正在加载曲线…</p>}>{entity.series?.map(series=><SeriesChart key={entity.id+series.name} series={series}/>)}</Suspense><h2>地点与年代</h2><p>{entity.regions.join(' · ')}</p>{entity.places.map(place=><p key={place.label}><strong>{place.label}</strong> · {place.dated?`${formatAge(place.older)} — ${formatAge(place.younger)}，材料年代窗口`:entity.haplogroupSurvey?'现代地区示意点':'仅定位，年代未定'}{place.dateNote&&`。${place.dateNote}`}</p>)}{entity.places.length?<button className="reader-action" onClick={onLocate}>定位有来源的记录 <ArrowUpRight size={15}/></button>:<p className="muted">现有材料提供地区概述，尚无可定位记录。地图保留当前视角。</p>}{relations.length>0&&<><h2>相关内容</h2>{relations.map(r=>{const target=data?.entities.find(e=>e.id===(r.from===entity.id?r.to:r.from));return target?<button className="related" key={r.id} onClick={()=>onSelect(target)}>{target.name}<small>{r.explanation}</small></button>:null})}</>}</article><section hidden={tab!=='sources'}><button className="back-reading" onClick={()=>setTab('reading')}><ArrowLeft size={14}/> 返回正文</button><div className="eyebrow">{entity.name} / 来源</div><h1>来源与材料</h1>{sources.map(s=><a className="source" key={s.id} href={s.url||undefined} target="_blank" rel="noreferrer"><strong>{s.citation??s.title}{s.url&&<ArrowUpRight size={15}/>}</strong>{!s.citation&&<span>{s.publisher}</span>}</a>)}<p className="muted">以上为本条目的引用书目。</p></section></>:<article><div className="eyebrow">HOMO ATLAS</div><h1>人类与变化的世界</h1><p className="reader-lead">从人类材料到环境变化，在地图与时间之间阅读我们的历史。</p><h2>地图怎样阅读</h2><p>拖动改变视中心，双指、触摸板或滚轮缩放。默认采用 Equal Earth 等积投影；切换投影仍保留相同年代与选择。</p><p>现代地理底图使用 GEBCO 全球陆海地形与 GSHHG 独立海岸线，放大后按需读取 Copernicus 陆地 DSM；它们不随年代变化冒充古地理。有位置的材料才显示地图点。</p><h2>时间与范围</h2><p>Ma 为百万年，ka 为千年；BP 以 1950 年为参考。对数刻度展开近代，局部放大用于看更短时段。播放速度以每秒跨越的年数标明。</p><p>来源概览、化石材料和地点活动的范围不能互相替代。现存物种显示到 0 BP 是绘图截断，不是灭绝日期。</p><h2>同一地图，连续阅读</h2><p>目录、搜索、来源与阅读窗都浮在地图上。收起阅读窗会保留文章位置，关闭后可继续探索；数据与分类来自当前发布的静态资料。</p></article>}
      </div>
    </div>
  </aside>
})

// The first layout of the reader meets about six faces and sizes the page has not used yet (Georgia italic, monospace,
// 27/16/15/13 px); on a slowed phone each costs 9–38 ms of font lookup and shaping, together a long task when an entry opens.
// While the page is idle after first paint, a hidden copy of the reader's markup lays them out one part per idle callback
// (visibility: hidden and absolutely placed, so nothing is painted or moved), then goes away.
const WARM_TEXT='人类图谱 Homo sapiens 700 万年前 — 0.1 ka BP 来源与材料'
export function warmReaderText():()=>void{
  const aside=document.createElement('aside')
  aside.className='reader';aside.setAttribute('aria-hidden','true');aside.style.cssText='visibility:hidden;pointer-events:none;contain:strict'
  aside.innerHTML='<header class="reader-toolbar"><strong></strong></header><div class="reader-body"><nav class="reader-tabs"><button tabindex="-1"></button></nav><div class="reader-scroll"><article><div class="eyebrow"></div><h1></h1><p class="reader-latin"></p><p class="reader-lead"></p><div class="date-box"><strong></strong><p></p></div><h2></h2><p></p></article></div></div>'
  const parts=[...aside.querySelectorAll<HTMLElement>('strong,button,.eyebrow,h1,p,h2')]
  for(const part of parts)part.style.display='none'
  const idle=(next:()=>void)=>typeof requestIdleCallback==='function'?requestIdleCallback(next,{timeout:4000}):setTimeout(next,50)
  const cancelIdle=(id:number)=>typeof cancelIdleCallback==='function'?cancelIdleCallback(id):clearTimeout(id)
  let handle=0,index=0,done=false
  const step=()=>{
    if(index===0)document.body.append(aside)
    if(index<parts.length){const part=parts[index++];part.textContent=WARM_TEXT;part.style.display='';void aside.offsetHeight;handle=idle(step) as number}
    else{aside.remove();done=true}
  }
  handle=idle(step) as number
  return()=>{if(!done){cancelIdle(handle);aside.remove()}}
}

function AncientSampleDetails({entity}: {entity:Entity}) {
  const sample=entity.ancientSample
  if(!sample || (!sample.yDNA && !sample.mtDNA))return null
  return <section aria-label="单倍群">
    <h2>原研究的单倍群标注</h2>
    {sample.yDNA&&<p><strong>Y-DNA</strong> {sample.yDNA}</p>}
    {sample.mtDNA&&<p><strong>mtDNA</strong> {sample.mtDNA}</p>}
  </section>
}

function HaplogroupSurveyDetails({entity}: {entity:Entity}) {
  const survey=entity.haplogroupSurvey
  if(!survey)return null
  return <section aria-label="现代单倍群频率">
    <h2>现代样本频率</h2>
    <p>{survey.coverage} · {survey.marker==='Y'?'Y-DNA':'mtDNA'} · {survey.sampleSize.toLocaleString('zh-CN')} 份有效样本</p>
    <p>{survey.method}</p>
    <table className="survey-frequencies">
      <caption>本条目收录的单倍群频率</caption>
      <thead><tr><th scope="col">单倍群</th><th scope="col">样本占比</th></tr></thead>
      <tbody>{survey.frequencies.map(row=><tr key={row.haplogroup}><th scope="row">{row.haplogroup}</th><td>{row.percent.toFixed(1)}%</td></tr>)}</tbody>
    </table>
  </section>
}

function EventDetails({entity,sources}: {entity:Entity;sources:Source[]}) {
  const record=entity.event
  if(!record||entity.older===null||entity.younger===null)return null
  const ref=makeRef('homo','event',entity.id)
  const located=record.measures.flatMap(({sourceId,locator,scope,...measure},i)=>{
    if(!sources.some(s=>s.id===sourceId))return []
    const statement=scope+' · '+locator
    const claim=claimFromSources(ref,{en:statement,zh:statement},[sourceId],{id:ref+'-measure-'+i})
    return [{claim,measure:{...measure,scope:{en:scope,zh:scope},claimId:claim.id}}]
  })
  const claims=located.map(item=>item.claim)
  const event:ContentEvent={
    id:entity.id,ref,kind:record.kind,title:{en:entity.name,zh:entity.name},
    summary:{en:entity.dateNote,zh:entity.dateNote},
    time:{older:entity.older,younger:entity.younger,basis:record.basis},
    measures:located.map(item=>item.measure),claims:claims.map(claim=>claim.id),
  }
  return <section className="reader-events" aria-label="事件量度">
    <h2>事件量度</h2>
    <EventLedger events={[event]} language="zh" labels={{sortDuration:'年代窗口宽度'}}
      renderClaim={id=>{
        const item=claims.find(claim=>claim.id===id)
        const source=sources.find(s=>s.id===item?.links[0]?.sourceId)
        return source?.url&&<a href={source.url} target="_blank" rel="noreferrer">来源</a>
      }}/>
    {claims.length>0&&<details><summary>量度来源与定位</summary>
      <EvidenceList claimIds={event.claims} index={indexClaims(claims,sources)} language="zh"/>
    </details>}
  </section>
}
