import { useEffect, useState } from 'react'
import { ArrowDown, ArrowUpRight, BookOpen, ChevronRight, Compass, Globe2, Layers3, Search, X } from 'lucide-react'
import type { Catalogue, Entity, Kind } from '../shared/model'
import { ageToPosition, positionToAge, formatAge, MAX_AGE } from '../shared/time'
import { AtlasMap } from './AtlasMap'
import './App.css'

const groups: {label:string; kinds:Kind[]; color:string}[] = [
  {label:'人类演化',kinds:['taxon'],color:'#b4cb9b'},
  {label:'地球环境',kinds:['environment'],color:'#8bbdc9'},
  {label:'人群迁徙',kinds:['migration','population'],color:'#e1bb83'},
  {label:'文化与社会',kinds:['culture','language','ethnicity'],color:'#c5a5ce'},
  {label:'遗址与材料',kinds:['site'],color:'#e0987a'},
]
function colorOf(kind:Kind){return groups.find(g=>g.kinds.includes(kind))?.color ?? '#ddd'}
function initialAge(){const value=Number(new URLSearchParams(location.search).get('age') ?? 70000);return Number.isFinite(value)?Math.max(0,Math.min(MAX_AGE,value)):70000}
export default function App() {
  const [data,setData]=useState<Catalogue|null>(null)
  const [error,setError]=useState('')
  const [retry,setRetry]=useState(0)
  const [age,setAge]=useState(initialAge)
  const [query,setQuery]=useState('')
  const [active,setActive]=useState<string[]>(groups.map(g=>g.label))
  const [selected,setSelected]=useState<string|null>(()=>new URLSearchParams(location.search).get('entity'))
  const [scale,setScale]=useState<'log'|'linear'>('log')
  const [focus,setFocus]=useState(false)
  const [about,setAbout]=useState(false)
  useEffect(()=>{
    const controller=new AbortController()
    async function load(){
      try {
        let response=await fetch('/api/catalogue',{signal:controller.signal})
        if(!response.ok || !response.headers.get('content-type')?.includes('application/json')) response=await fetch('/catalogue.json',{signal:controller.signal})
        if(!response.ok)throw new Error('资料尚未加载，请启动本地 API 或生成数据快照。')
        const result=await response.json() as Catalogue
        if(result.version!==1 || !Array.isArray(result.entities) || !Array.isArray(result.sources))throw new Error('数据版本不匹配')
        setData(result)
      }catch(e){if(!controller.signal.aborted)setError(e instanceof Error?e.message:'加载失败')}
    }
    void load();return()=>controller.abort()
  },[retry])
  useEffect(()=>{
    const url=new URL(location.href);url.searchParams.set('age',String(Math.round(age)))
    if(selected)url.searchParams.set('entity',selected);else url.searchParams.delete('entity')
    history.replaceState(null,'',url)
  },[age,selected])
  useEffect(()=>{const close=(e:KeyboardEvent)=>{if(e.key==='Escape'){setSelected(null);setAbout(false)}};window.addEventListener('keydown',close);return()=>window.removeEventListener('keydown',close)},[])
  const enabledKinds=groups.filter(g=>active.includes(g.label)).flatMap(g=>g.kinds)
  const visible=data?.entities.filter(e=>enabledKinds.includes(e.kind)&&`${e.name} ${e.scientificName??''} ${e.regions.join(' ')}`.toLocaleLowerCase().includes(query.toLocaleLowerCase())) ?? []
  const current=visible.filter(e=>e.older>=age&&e.younger<=age)
  const listed=focus?current:visible
  const entity=data?.entities.find(e=>e.id===selected)
  const position=(value:number)=>scale==='log'?ageToPosition(value):1-value/MAX_AGE
  function choose(e:Entity){setSelected(e.id);setAbout(false);if(age>e.older||age<e.younger)setAge((e.older+e.younger)/2)}
  return <div className="app">
    <header className="topbar">
      <a className="brand" href="/" aria-label="homo 首页">homo<span>人类与变化的世界</span></a>
      <div className="top-note"><span className="live-dot"/> AN ATLAS OF OUR SHARED PAST</div>
      <button className="about-button" onClick={()=>{setAbout(!about);setSelected(null)}}><BookOpen size={15}/> 关于图谱</button>
    </header>
    <main className="workspace">
      <aside className="catalogue">
        <div className="section-kicker">THE HUMAN STORY / 01</div>
        <h1>我们从哪里来，<br/><em>又如何相遇。</em></h1>
        <p className="intro">沿着时间，阅读人类、环境与文化留下的材料。</p>
        <label className="search"><Search size={17}/><input aria-label="搜索名称或地区" placeholder="寻找物种、地区、材料…" value={query} onChange={e=>setQuery(e.target.value)}/></label>
        <div className="section-heading"><span>探索图层</span><Layers3 size={15}/></div>
        <div className="layers">{groups.map(g=><label className="layer" key={g.label}><input type="checkbox" checked={active.includes(g.label)} onChange={()=>setActive(a=>a.includes(g.label)?a.filter(v=>v!==g.label):[...a,g.label])}/><span className="swatch" style={{background:g.color}}/><span>{g.label}</span><small>{data?.entities.filter(e=>g.kinds.includes(e.kind)).length ?? '—'}</small></label>)}</div>
        <div className="section-heading"><span>{focus?'当前年代的条目':'资料目录'}</span><span>{listed.length.toString().padStart(2,'0')}</span></div>
        <label className="focus-toggle"><input type="checkbox" checked={focus} onChange={e=>setFocus(e.target.checked)}/>仅看年代区间覆盖当前时间的条目</label>
        <div className="entity-list" aria-live="polite">
          {error?<div role="alert" className="empty">{error}<button onClick={()=>{setError('');setRetry(v=>v+1)}}>重新加载</button></div>:!data?<p className="empty">正在读取资料…</p>:listed.length===0?<p className="empty">此筛选暂无资料。可调整年代、关键词或图层。</p>:listed.map(e=><button key={e.id} className={`entity-card ${selected===e.id?'selected':''}`} onClick={()=>choose(e)}><span className="card-line"><i style={{background:colorOf(e.kind)}}/>{e.name}<ArrowUpRight size={16}/></span>{e.scientificName&&<span className="latin">{e.scientificName}</span>}<span className="card-age">{formatAge(e.older)} — {formatAge(e.younger)}</span></button>)}
        </div>
        <footer className="sidebar-footer">起始资料集 · 持续扩展<br/>名称、年代与解释均保留来源</footer>
      </aside>
      <section className="atlas" aria-label="世界地图与时间轴">
        <div className="map-area"><AtlasMap entities={current} age={age} selected={selected} onSelect={setSelected}/>
          <div className="map-heading"><span className="section-kicker">A WORLD IN MOTION</span><h2>在同一片地球上</h2><p>相隔的年代，交织的历史。</p></div>
          <div className="map-reference"><Globe2 size={14}/> 现代海岸参考底图 <span>Natural Earth</span></div>
          <div className="scene-note"><Compass size={20}/><div><strong>{formatAge(age)} <span>当前浏览时间</span></strong><p>{current.length} 条年代范围相交的资料 · {current.reduce((n,e)=>n+e.places.filter(p=>p.older>=age&&p.younger<=age).length,0)} 个可定位记录</p><small>条目年代相交不代表此刻在每个地区均有发现。古海岸与迁徙图层尚无数据。</small></div></div>
          {(entity||about)&&<aside className="reader" aria-label={entity?.name ?? '关于 homo'}>
            <button className="close-reader" aria-label="关闭阅读窗" onClick={()=>{setSelected(null);setAbout(false)}}><X size={19}/></button>
            {entity?<><div className="section-kicker">{groups.find(g=>g.kinds.includes(entity.kind))?.label} / 阅读材料</div><h2>{entity.name}</h2>{entity.scientificName&&<p className="reader-latin">{entity.scientificName}</p>}<p className="reader-lead">{entity.summary}</p><div className="date-box"><span>{formatAge(entity.older)} — {formatAge(entity.younger)}</span><p>{entity.dateNote}</p></div><h3>材料告诉我们什么</h3>{entity.claims.map(c=><div key={c.id}><p>{c.text}</p><div className="claim-links">{c.sourceIds.map(id=><a key={id} href={data?.sources.find(s=>s.id===id)?.url} target="_blank" rel="noreferrer">来源 ↗</a>)}</div></div>)}<h3>地区与定位</h3><p>{entity.regions.join(' · ')}</p>{!entity.places.length&&<p className="muted">当前只有地区概述，尚未绑定带来源的坐标，不生成地图点。</p>}<h3>来源与范围</h3>{data?.sources.filter(s=>entity.sourceIds.includes(s.id)).map(s=><a className="source" key={s.id} href={s.url} target="_blank" rel="noreferrer"><strong>{s.title}<ArrowUpRight size={14}/></strong><span>{s.publisher}</span><small>{s.locator}</small><small>查阅：{s.accessed}</small></a>)}</>:<><div className="section-kicker">ABOUT THE ATLAS</div><h2>homo</h2><p className="reader-lead">在变化的地球上，理解人类的出现、分化、相遇与迁徙。</p><h3>阅读原则</h3><p>物种、遗传群体、考古学文化、语言与族群分别记录。关系、地点、年代和解释必须回到具体材料。</p><h3>时间如何表示</h3><p>Ma 为百万年，ka 为千年。BP 以 1950 年为基准；起始资料的年代为来源提供的约数。现存类群显示到 0 BP，不能理解为灭绝。</p><p>全局对数尺度在近代展开，线性模式提供等时距对照。切换尺度保留当前年代；它不会改变资料的原始年代。</p><h3>当前数据</h3><p>{data?.entities.length ?? 0} 个起始条目，尚非完整物种目录。底图为现代参考海岸；古海岸、冰盖、迁徙路线与文化范围需另行接入资料。</p></>}
          </aside>}
        </div>
        <section className="timeline" aria-label="时间控制">
          <div className="timeline-title"><div><span className="section-kicker">DEEP TIME, CLOSE UP</span><h2>{formatAge(age)}<ArrowDown size={17}/></h2></div><div className="scale-toggle" aria-label="时间尺度"><button aria-pressed={scale==='log'} className={scale==='log'?'active':''} onClick={()=>setScale('log')}>对数</button><button aria-pressed={scale==='linear'} className={scale==='linear'?'active':''} onClick={()=>setScale('linear')}>线性</button></div></div>
          <input className="time-slider" aria-label="浏览年代" type="range" min="0" max="10000" step="1" value={Math.round(position(age)*10000)} onChange={e=>setAge(scale==='log'?positionToAge(Number(e.target.value)/10000):MAX_AGE*(1-Number(e.target.value)/10000))}/>
          <div className="ticks">{(scale==='log'?[7000000,1000000,100000,10000,0]:[7000000,5000000,3000000,1000000,0]).map(t=><button key={t} style={{left:`${position(t)*100}%`}} onClick={()=>setAge(t)}>{formatAge(t)}</button>)}</div>
          <div className="tracks">{visible.map(e=><button key={e.id} className="track" onClick={()=>choose(e)} aria-label={`阅读${e.name}年代范围`}><span>{e.name}</span><div className="track-line"><i style={{left:`${position(e.older)*100}%`,width:`${Math.max(.35,(position(e.younger)-position(e.older))*100)}%`,background:colorOf(e.kind)}}/></div><ChevronRight size={13}/></button>)}</div>
          <div className="timeline-caption"><span>7 Ma → 0 BP · {scale==='log'?'非等距刻度，越近现代越展开':'等时距刻度'}</span><span>区间表示来源年代范围，不代表连续存在</span></div>
        </section>
      </section>
    </main>
  </div>
}
