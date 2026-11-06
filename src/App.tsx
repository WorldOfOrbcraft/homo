import {useCallback,useEffect,useMemo,useRef,useState} from 'react'
import {ArrowUpRight,BookOpen,Compass,Globe2,Layers3,List,Map as MapIcon,Minus,Plus,RotateCcw,Search,SlidersHorizontal,X} from 'lucide-react'
import type {Catalogue,Entity,Kind} from '../shared/model'
import {formatAge,containsAge,MAX_AGE,type TimeScale,type TimeWindow} from '../shared/time'
import {normalizeCamera,type Camera,type ProjectionId} from '../shared/map'
import type{GeographySource}from'../shared/geography'
import {AtlasMap} from './AtlasMap'
import {Timeline} from './Timeline'
import {ReadingWindow} from './ReadingWindow'
import './App.css'
const params=new URLSearchParams(location.search)
const initialNumber=(key:string,fallback:number)=>{const value=Number(params.get(key)??fallback);return Number.isFinite(value)?value:fallback}
export default function App(){
  const [data,setData]=useState<Catalogue|null>(null),[error,setError]=useState(''),[retry,setRetry]=useState(0)
  const [geographySources,setGeographySources]=useState<GeographySource[]>([]),[terrainEnabled,setTerrainEnabled]=useState(true),[coastEnabled,setCoastEnabled]=useState(true),[detailEnabled,setDetailEnabled]=useState(true),[geographyStatus,setGeographyStatus]=useState('正在加载全球地理数据…')
  const [age,setAge]=useState(()=>Math.max(0,Math.min(MAX_AGE,initialNumber('age',70000))))
  const [projection,setProjection]=useState<ProjectionId>(()=>params.get('projection')==='mercator'?'mercator':'equal-earth')
  const [view,setView]=useState<Camera>(()=>normalizeCamera({center:[initialNumber('lat',0),initialNumber('lon',20)],zoom:initialNumber('zoom',window.innerWidth<700?1.2:2.1)},projection))
  const [query,setQuery]=useState(()=>params.get('q')??'')
  const [hidden,setHidden]=useState<string[]>(()=>params.get('hidden')?.split(',').filter(Boolean)??[])
  const [selected,setSelected]=useState<string|null>(()=>params.get('entity'))
  const [readerOpen,setReaderOpen]=useState(()=>!!params.get('entity')&&params.get('reading')!=='0')
  const [catalogueOpen,setCatalogueOpen]=useState(()=>window.innerWidth>1000),[layersOpen,setLayersOpen]=useState(false),[controlsOpen,setControlsOpen]=useState(false)
  const [scale,setScale]=useState<TimeScale>(()=>params.get('scale')==='linear'?'linear':'log')
  const [timeWindow,setTimeWindow]=useState<TimeWindow>(()=>{const older=initialNumber('older',MAX_AGE),younger=initialNumber('younger',0);return older>younger&&older<=MAX_AGE&&younger>=0?{older,younger}:{older:MAX_AGE,younger:0}})
  const [focus,setFocus]=useState(false)
  const searchInput=useRef<HTMLInputElement>(null),readerTrigger=useRef<HTMLElement|null>(null)
  useEffect(()=>{const controller=new AbortController();let loading=false
    async function load(){if(loading)return;loading=true;try{const response=await fetch('/api/map-layers',{signal:controller.signal,cache:'no-store'});if(!response.ok)throw new Error('Map sources unavailable');const result=await response.json() as GeographySource[];setGeographySources(previous=>JSON.stringify(previous)===JSON.stringify(result)?previous:result)}catch{if(!controller.signal.aborted)setGeographyStatus('地理数据目录暂不可用')}finally{loading=false}}
    void load();const interval=setInterval(()=>{if(document.visibilityState==='visible')void load()},30000);return()=>{controller.abort();clearInterval(interval)}
  },[])
  useEffect(()=>{
    const url=new URL(location.href);url.searchParams.set('lat',view.center[0].toFixed(4));url.searchParams.set('lon',view.center[1].toFixed(4));url.searchParams.set('zoom',view.zoom.toFixed(3));url.searchParams.set('projection',projection);history.replaceState(null,'',url)
  },[view,projection])
  useEffect(()=>{
    const controller=new AbortController();let loading=false
    async function load(){
      if(loading)return;loading=true
      try{const response=await fetch('/api/catalogue',{signal:controller.signal,cache:'no-store'});if(!response.ok)throw new Error('数据库暂不可用，请重试。');const result=await response.json() as Catalogue;if(result.version!==1||!Array.isArray(result.entities)||!Array.isArray(result.categories))throw new Error('资料格式不匹配');setData(previous=>previous?.revision===result.revision?previous:result);setError('')}
      catch(e){if(!controller.signal.aborted)setError(e instanceof Error?e.message:'读取失败')}finally{loading=false}
    }
    void load();const refresh=()=>{if(document.visibilityState==='visible')void load()},interval=setInterval(refresh,15000)
    window.addEventListener('focus',refresh);return()=>{controller.abort();clearInterval(interval);window.removeEventListener('focus',refresh)}
  },[retry])
  useEffect(()=>{
    const timer=setTimeout(()=>{const url=new URL(location.href);url.searchParams.set('age',String(Math.round(age)));url.searchParams.set('lat',view.center[0].toFixed(4));url.searchParams.set('lon',view.center[1].toFixed(4));url.searchParams.set('zoom',view.zoom.toFixed(3));url.searchParams.set('projection',projection);url.searchParams.set('scale',scale);for(const[key,value]of [['entity',selected??''],['q',query],['hidden',hidden.join(',')]]){if(value)url.searchParams.set(key,value);else url.searchParams.delete(key)}if(selected&&!readerOpen)url.searchParams.set('reading','0');else url.searchParams.delete('reading');history.replaceState(null,'',url)},120)
    return()=>clearTimeout(timer)
  },[age,view,projection,selected,readerOpen,query,hidden,scale])
  useEffect(()=>{const url=new URL(location.href);url.searchParams.set('older',String(timeWindow.older));url.searchParams.set('younger',String(timeWindow.younger));history.replaceState(null,'',url)},[timeWindow])
  const closeReader=useCallback(()=>{setReaderOpen(false);readerTrigger.current?.focus({preventScroll:true})},[])
  useEffect(()=>{
    const key=(e:KeyboardEvent)=>{if(e.key==='Escape'){setReaderOpen(false);setLayersOpen(false);setControlsOpen(false);if(window.innerWidth<700)setCatalogueOpen(false);readerTrigger.current?.focus({preventScroll:true})}if(e.key==='/'&&!(e.target instanceof HTMLInputElement)&&!(e.target instanceof HTMLTextAreaElement)){e.preventDefault();setCatalogueOpen(true);requestAnimationFrame(()=>searchInput.current?.focus())}}
    window.addEventListener('keydown',key);return()=>window.removeEventListener('keydown',key)
  },[])
  const groups=data?.categories??[]
  const colorOf=(kind:Kind)=>groups.find(g=>g.kinds.includes(kind))?.color??'#6ddab1'
  const visible=useMemo(()=>{const enabled=(data?.categories??[]).filter(c=>!hidden.includes(c.id)).flatMap(c=>c.kinds);return data?.entities.filter(e=>enabled.includes(e.kind)&&`${e.name} ${e.scientificName??''} ${e.regions.join(' ')}`.toLocaleLowerCase().includes(query.toLocaleLowerCase()))??[]},[data,hidden,query])
  const current=useMemo(()=>visible.filter(e=>containsAge(e,age)),[visible,age])
  const entity=data?.entities.find(e=>e.id===selected)??null,listed=focus?current:visible
  function choose(e:Entity){readerTrigger.current=document.activeElement as HTMLElement;setSelected(e.id);setReaderOpen(true);if(window.innerWidth<700){setCatalogueOpen(false);setLayersOpen(false)}if(!containsAge(e,age)){const next=e.older!==null&&e.younger!==null?(e.older+e.younger)/2:e.older??e.younger??age;setAge(next);if(next<timeWindow.younger||next>timeWindow.older)setTimeWindow({older:MAX_AGE,younger:0})}}
  const mapSelect=useCallback((id:string)=>{readerTrigger.current=document.activeElement as HTMLElement;setSelected(id);setReaderOpen(true)},[])
  const changeAge=useCallback((next:number)=>setAge(next),[])
  const count=current.reduce((n,e)=>n+e.places.filter(p=>p.dated?containsAge(p,age):selected===e.id).length,0)
  return <main className="atlas-app" aria-label="homo 人类图谱">
    <AtlasMap entities={current} age={age} selected={selected} view={view} projectionId={projection} onViewChange={setView} onSelect={mapSelect} sources={geographySources} terrainEnabled={terrainEnabled} coastEnabled={coastEnabled} detailEnabled={detailEnabled} onGeographyStatus={setGeographyStatus}/>
    <header className="atlas-header"><div className="brand-panel"><button className="menu-button" aria-label="打开资料目录" aria-expanded={catalogueOpen} onClick={()=>{setCatalogueOpen(v=>!v);if(window.innerWidth<700)setReaderOpen(false)}}><List size={18}/></button><a href="/" className="brand">homo <span>人类图谱</span></a></div><nav className="atlas-nav" aria-label="图谱导航"><button title="地图" aria-label="回到地图" onClick={()=>{setCatalogueOpen(false);setReaderOpen(false);setLayersOpen(false);setControlsOpen(false)}}><MapIcon size={17}/><span>地图</span></button><button aria-label="搜索资料" onClick={()=>{setCatalogueOpen(true);requestAnimationFrame(()=>searchInput.current?.focus())}}><Search size={17}/><span>搜索</span></button><button aria-label="图层" aria-expanded={layersOpen} onClick={()=>{setLayersOpen(v=>!v);setControlsOpen(false);if(window.innerWidth<700){setReaderOpen(false);setCatalogueOpen(false)}}}><Layers3 size={17}/><span>图层</span></button><button aria-label="关于图谱" onClick={()=>{readerTrigger.current=document.activeElement as HTMLElement;setSelected(null);setReaderOpen(true);if(window.innerWidth<700)setCatalogueOpen(false)}}><BookOpen size={17}/><span>关于</span></button></nav></header>
    <div className="map-label"><Globe2 size={13}/><span>WGS84 现代坐标 · {terrainEnabled?geographyStatus:'地形已隐藏'} · {coastEnabled?'GSHHG 海岸线':''}</span></div>
    <div className="map-controls"><button aria-label="放大地图" onClick={()=>setView(v=>normalizeCamera({...v,zoom:v.zoom+.5},projection))}><Plus size={17}/></button><button aria-label="缩小地图" onClick={()=>setView(v=>normalizeCamera({...v,zoom:v.zoom-.5},projection))}><Minus size={17}/></button><button aria-label="地图设置" aria-expanded={controlsOpen} onClick={()=>{setControlsOpen(v=>!v);setLayersOpen(false)}}><SlidersHorizontal size={17}/></button></div>
    {controlsOpen&&<section className="settings-panel floating-panel" aria-label="地图设置"><h2>地图视角</h2><label>投影<select aria-label="地图投影" value={projection} onChange={e=>setProjection(e.target.value as ProjectionId)}><option value="equal-earth">Equal Earth · 等积</option><option value="mercator">Mercator · 墨卡托</option></select></label><button onClick={()=>setView({center:[0,0],zoom:window.innerWidth<700?1.2:2.1})}><RotateCcw size={14}/>复位视角</button><output>{view.center[0].toFixed(2)}°, {view.center[1].toFixed(2)}°</output><p>单指拖动 · 双指或触摸板捏合缩放</p></section>}
    {layersOpen&&<section className="layers-panel floating-panel" aria-label="探索图层"><header><h2>探索图层</h2><button aria-label="关闭图层" onClick={()=>setLayersOpen(false)}><X size={16}/></button></header><div className="geography-settings"><label className="layer"><input type="checkbox" checked={terrainEnabled} onChange={e=>setTerrainEnabled(e.target.checked)}/><span>GEBCO 全球陆海地形</span></label><label className="layer"><input type="checkbox" checked={coastEnabled} onChange={e=>setCoastEnabled(e.target.checked)}/><span>GSHHG 独立海岸线</span></label><label className="layer"><input type="checkbox" checked={detailEnabled} onChange={e=>setDetailEnabled(e.target.checked)}/><span>GLO-30 陆地细节</span></label><p>放大后按需读取 DSM；缺少公开 30 米瓦片时使用 GLO-90。均为现代地形，不随年代重建。</p><details><summary>地理数据引用</summary>{geographySources.map(source=><div key={source.id}><strong>{source.name}</strong><p>{source.summary}</p></div>)}</details></div>{groups.map(g=><label className="layer" key={g.id}><input type="checkbox" checked={!hidden.includes(g.id)} onChange={()=>setHidden(a=>a.includes(g.id)?a.filter(v=>v!==g.id):[...a,g.id])}/><i style={{background:g.color}}/><span>{g.label}</span><small>{data?.entities.filter(e=>g.kinds.includes(e.kind)).length??0}</small></label>)}<p>尚未接入古海岸与迁徙路线。</p></section>}
    <aside className="catalogue floating-panel" hidden={!catalogueOpen} aria-label="资料目录"><header className="panel-header"><div><span className="eyebrow">EXPLORE THE ATLAS</span><h1>从一份材料开始</h1></div><button aria-label="关闭资料目录" onClick={()=>setCatalogueOpen(false)}><X size={17}/></button></header><label className="search"><Search size={16}/><input ref={searchInput} aria-label="搜索名称或地区" value={query} placeholder="物种、地区、材料…" onChange={e=>setQuery(e.target.value)}/><kbd>/</kbd></label><div className="catalogue-filters"><label><input type="checkbox" checked={focus} onChange={e=>setFocus(e.target.checked)}/>仅看当前年代</label><span>{listed.length} 条资料</span></div><div className="catalogue-scroll" aria-live="polite">{error?<div className="empty" role="alert">{error}<button onClick={()=>setRetry(v=>v+1)}>重新加载</button></div>:!data?<p className="empty">正在读取资料…</p>:listed.length===0?<p className="empty">此筛选暂无资料。可调整年代、关键词或图层。</p>:listed.map(e=><button key={e.id} className={`entity-card ${selected===e.id?'selected':''}`} onClick={()=>choose(e)}><div className="card-type"><i style={{background:colorOf(e.kind)}}/>{groups.find(g=>g.kinds.includes(e.kind))?.label}<ArrowUpRight size={14}/></div><h2>{e.name}</h2>{e.scientificName&&<span className="latin">{e.scientificName}</span>}<p>{e.summary}</p><span className="card-age">{formatAge(e.older)} — {formatAge(e.younger)}</span></button>)}</div><footer>材料与解释均可回到来源</footer></aside>
    <div hidden={!readerOpen}>{selected&&!entity?<aside className="reader" aria-label="资料加载"><header className="reader-toolbar"><strong>阅读资料</strong><button aria-label="关闭阅读窗" onClick={closeReader}><X size={17}/></button></header><p className="empty" role="status">{error||(!data?'正在读取资料…':'未找到该资料。')}</p></aside>:<ReadingWindow entity={entity} data={data} onClose={closeReader} onSelect={choose} onLocate={()=>{if(!entity?.places.length)return;const place=entity.places[0];setView(v=>({...v,center:[place.lat,place.lon],zoom:Math.max(v.zoom,3)}));setAge(place.older!==null&&place.younger!==null?(place.older+place.younger)/2:place.older??place.younger??age)}}/>}</div>
    <div className="scene-status"><Compass size={14}/><span>{formatAge(age)}</span><span>{count?`${count} 个可定位记录`:'尚无可定位记录'}</span><small>{projection==='equal-earth'?'Equal Earth':'Mercator'}</small></div>
    <Timeline age={age} scale={scale} window={timeWindow} entities={visible} categories={groups} onAgeChange={changeAge} onScaleChange={setScale} onWindowChange={setTimeWindow} onSelect={choose}/>
  </main>
}
