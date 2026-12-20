import{iceStyles,useSpatialScene}from'./useSpatialScene'
import{isIceScenario,type IceScenario}from'../shared/spatialGeometry.mjs'
import{sceneCoverage}from'../shared/sceneCoverage'
import{coastView}from'../shared/coastView'
import {lazy,Suspense,useCallback,useDeferredValue,useEffect,useMemo,useRef,useState} from 'react'
import {LatestRequest,resolveQuality,type LonLat,type QualityPreset} from '@dajiaohuang/orbcraft'
import {ByteCache} from '@dajiaohuang/orbcraft/data/cache'
import {frameCoalesce} from '@dajiaohuang/orbcraft/data/concurrency'
import {useDebouncedCallback} from '@dajiaohuang/orbcraft/react/hooks'
import {loadLayers,geometryAt} from './reading'
import {BookOpen,Compass,Dna,Globe2,Layers3,List,Map as MapIcon,Route as RouteIcon,RotateCcw,Ruler,Search,SlidersHorizontal,X} from 'lucide-react'
import type {Entity} from '../shared/model'
import {formatAge,containsAge,MAX_AGE,MIN_AGE,type TimeScale,type TimeWindow} from '../shared/time'
import {calendarToBP} from '../shared/calendar'
import {isProjectionId,normalizeCamera,projectionReady,projectionShortName,switchCamera,zoomLimits,type Camera,type ProjectionId} from '../shared/map'
import {Legend,MapButton,ProjectionSelect,ZoomControls,type LegendItem} from '@dajiaohuang/orbcraft/react/map-ui'
import {StateMessage} from '@dajiaohuang/orbcraft/react/ui'
import {projectionGroupNames,projectionOptions} from './projectionLoader'
import type {GeographySource} from '../shared/geography'
import {AtlasMap,surveyColor,type PoliticalFeature} from './AtlasMap'
import {DispersalLegend} from '@dajiaohuang/orbcraft/react/content'
import {createTimeIndex} from '@dajiaohuang/orbcraft/content'
import {dispersalColor,dispersalsForMap,mapLocations,withMigrationSites,type MapLocation} from '../shared/dispersals'
import {migrationRows,type MigrationRow} from '../shared/migrations'
import {atlasLineages,sampleLineageRelations} from '../shared/lineages'
import {PoliticalControls} from './PoliticalControls'
import {forD3} from '../shared/politicalGeometry'
import {Timeline} from './Timeline'
import {ReadingWindow,warmReaderText} from './ReadingWindow'
import{CataloguePanel}from'./CataloguePanel'
import{useCatalogue,useArticle}from'./useCatalogue'
import{useEvent}from'./useEvent'
import './App.css'
import{usePaleoCoast}from'./usePaleoCoast'
import{search}from'../shared/search'
const MigrationPanel=lazy(()=>import('./MigrationPanel').then(module=>({default:module.MigrationPanel})))
const LineagePanel=lazy(()=>import('./LineagePanel').then(module=>({default:module.LineagePanel})))
type Tools=typeof import('./MapTools')
const SeaLevelPanel=lazy(()=>import('./SeaLevelPanel').then(module=>({default:module.SeaLevelPanel})))
// Icon elements are created once: the page re-renders on every timeline step, and reused elements skip rendering their SVG again.
// The paleo-coast legend (Orbcraft's Legend): the colours are those AtlasMap.tsx and the terrain shader's sensitivity
// mask (src/geography/TerrainRenderer.ts) draw with.
const paleoLegend:LegendItem[]=[{kind:'line',color:'#ffb454',width:1.5,label:'模型海陆边界'}]
const paleoSensitivityLegend:LegendItem[]=[
  {kind:'fill',color:'#b359e6',label:'连通规则敏感（紫）'},{kind:'fill',color:'#eb5c8c',label:'连通规则敏感（粉）'},
  {kind:'fill',color:'#3399ff',label:'未连通湿阈值（蓝）'},{kind:'fill',color:'#7aad73',label:'未连通湿阈值（绿）'},
]
const icon={List18:<List size={18}/>,Map17:<MapIcon size={17}/>,Search17:<Search size={17}/>,Layers317:<Layers3 size={17}/>,Globe217:<Globe2 size={17}/>,Dna17:<Dna size={17}/>,BookOpen17:<BookOpen size={17}/>,Globe213:<Globe2 size={13}/>,SlidersHorizontal17:<SlidersHorizontal size={17}/>,RotateCcw14:<RotateCcw size={14}/>,X16:<X size={16}/>,X17:<X size={17}/>,Compass14:<Compass size={14}/>,Ruler17:<Ruler size={17}/>,Route17:<RouteIcon size={17}/>}
const params=new URLSearchParams(location.search)
const surveyNotice='现今分布，不代表迁徙路线或时间'
// Measured points in the URL: lon,lat pairs joined by ';'.
const initialMeasure=():LonLat[]=>(params.get('measure')??'').split(';').map(pair=>pair.split(',').map(Number)).filter(pair=>pair.length===2&&Math.abs(pair[0])<=180&&Math.abs(pair[1])<=90).map(([lon,lat])=>[lon,lat])
const initialGuides=params.get('guides')?.split(',')??[]
// The map's turn in the URL only while it is turned (degrees, one decimal); a north-up view has no bearing parameter.
const setBearing=(url:URL,view:Camera)=>{if(view.bearing)url.searchParams.set('bearing',view.bearing.toFixed(1));else url.searchParams.delete('bearing')}
const initialNumber=(key:string,fallback:number)=>{const value=Number(params.get(key)??fallback);return Number.isFinite(value)?value:fallback}
export default function App(){
  const [showModernSurveys,setShowModernSurveys]=useState(()=>params.get('surveys')==='1')
  const [iceScenario,setIceScenario]=useState<IceScenario>(()=>{const value=params.get('iceScenario');return isIceScenario(value)?value:'optimal'})
  const [lineageOpen,setLineageOpen]=useState(()=>params.get('panel')==='lineage')
  // The migration panel (src/MigrationPanel.tsx), the one migration the map shows alone, and the timeline folded to one row.
  const [migrationOpen,setMigrationOpen]=useState(()=>params.get('panel')==='migration'),[solo,setSolo]=useState<string|null>(()=>params.get('route')),[timelineCollapsed,setTimelineCollapsed]=useState(()=>params.get('timeline')==='min')
  const [seaOpen,setSeaOpen]=useState(()=>params.get('panel')==='sea'),[paleoEnabled,setPaleoEnabled]=useState(params.get('coasts')!=='0'),[coastSourceId,setCoastSourceId]=useState(params.get('coastSource')??'')
  const [mapSize,setMapSize]=useState(()=>({width:window.innerWidth,height:window.innerHeight}))
  const [retry,setRetry]=useState(0),{data,error,source:dataSource}=useCatalogue(retry)
  const [geographySources,setGeographySources]=useState<GeographySource[]>([]),[terrainEnabled,setTerrainEnabled]=useState(true),[coastEnabled,setCoastEnabled]=useState(true),[detailEnabled,setDetailEnabled]=useState(true),[geographyStatus,setGeographyStatus]=useState('正在加载全球地理数据…')
  const [age,setAge]=useState(()=>Math.max(MIN_AGE,Math.min(MAX_AGE,initialNumber('age',70000))))
  const [politicalOverride,setPoliticalOverride]=useState<boolean|null>(()=>params.get('political')==='0'?false:params.get('political')==='1'?true:null)
  const [political,setPolitical]=useState<PoliticalFeature[]>([]),[politicalStatus,setPoliticalStatus]=useState('政权疆界覆盖尚不可用')
  // The four most recently used years, each fresh for 60 s; requests for a year already loading join that load, which is aborted once every request left.
  const [politicalCache]=useState(()=>ByteCache.count<{features:PoliticalFeature[];status:string},number>(4,{maxAgeMs:60_000}))
  // Only the newest year's load is shown; a superseded one is aborted.
  const [politicalRequest]=useState(()=>new LatestRequest<{features:PoliticalFeature[];status:string}>())
  // An empty first reply also keeps the initial empty array.
  // src/main.tsx registers an extended projection named in the URL before the first render; one that failed to load falls back.
  const [projection,setProjection]=useState<ProjectionId>(()=>{const requested=params.get('projection');return isProjectionId(requested)&&projectionReady(requested)?requested:'equal-earth'})
  const chooseProjection=useEvent((id:string)=>{
    // ProjectionSelect has loaded the chosen map's module (its load) and announced it. The region at the view's centre
    // keeps its size on the new map (a zoom number means another scale on each); the map shown meanwhile is the one switched from.
    if(!isProjectionId(id)||!projectionReady(id))return
    const from=shownProjection.current;setProjection(id);setView(v=>switchCamera(from,id,v))
  })
  // The zoom buttons (Orbcraft's ZoomControls) move the site's view, which the map follows.
  const zoomTarget=useMemo(()=>({zoomBy:(delta:number)=>setView(v=>normalizeCamera({...v,zoom:v.zoom+delta},projection))}),[projection])
  const shownProjection=useRef(projection);shownProjection.current=projection
  // Map tools (src/MapTools.tsx), loaded the first time one is wanted; until then nothing of them runs or draws.
  const [toolsOpen,setToolsOpen]=useState(()=>params.get('panel')==='tools'),[measuring,setMeasuring]=useState(false)
  const [measurePoints,setMeasurePoints]=useState<LonLat[]>(initialMeasure)
  const [guides,setGuides]=useState(()=>({scale:initialGuides.includes('scale'),labels:initialGuides.includes('labels')}))
  const [imported,setImported]=useState<{name:string;position:LonLat}[]>([])
  const [tools,setTools]=useState<Tools|null>(null)
  const toolsWanted=toolsOpen||measurePoints.length>0||guides.scale||guides.labels
  useEffect(()=>{if(toolsWanted&&!tools)void import('./MapTools').then(module=>setTools(()=>module))},[toolsWanted,tools])
  const [qualityPreset,setQualityPreset]=useState<QualityPreset>('balanced')
  const quality=useMemo(()=>resolveQuality({preset:qualityPreset}),[qualityPreset])
  const [view,setView]=useState<Camera>(()=>normalizeCamera({center:[initialNumber('lat',0),initialNumber('lon',20)],zoom:initialNumber('zoom',window.innerWidth<700?1.2:2.1),...(initialNumber('bearing',0)?{bearing:initialNumber('bearing',0)}:{})},projection))
  const [query,setQuery]=useState(()=>params.get('q')??'')
  const [hidden,setHidden]=useState<string[]>(()=>params.get('hidden')?.split(',').filter(Boolean)??[])
  const [selected,setSelected]=useState<string|null>(()=>params.get('entity'))
  const [readerOpen,setReaderOpen]=useState(()=>!!params.get('entity')&&params.get('reading')!=='0')
  const [catalogueOpen,setCatalogueOpen]=useState(()=>window.innerWidth>1000),[layersOpen,setLayersOpen]=useState(()=>params.get('panel')==='layers'),[controlsOpen,setControlsOpen]=useState(false)
  const [scale,setScale]=useState<TimeScale>(()=>params.get('scale')==='log'?'log':'linear')
  const [timeWindow,setTimeWindow]=useState<TimeWindow>(()=>{const older=initialNumber('older',MAX_AGE),younger=initialNumber('younger',MIN_AGE);return older>younger&&older<=MAX_AGE&&younger>=MIN_AGE?{older,younger}:{older:MAX_AGE,younger:MIN_AGE}})
  const politicalAge=Math.round(age)
  const politicalAvailable=politicalAge<=calendarToBP(3400,'BCE')&&politicalAge>=calendarToBP(2024,'CE')
  const politicalEnabled=politicalAvailable&&(politicalOverride??true)
  const setPoliticalEnabled=setPoliticalOverride
  const [focus,setFocus]=useState(false)
  // The search box is focused on the next frame, once the opened catalogue has rendered.
  const [focusSearch]=useState(()=>frameCoalesce(()=>searchInput.current?.focus()))
  const searchInput=useRef<HTMLInputElement>(null),readerTrigger=useRef<HTMLElement|null>(null)
  // A year is requested 200 ms after the last change; only the newest year's load is shown.
  const loadPolitical=useDebouncedCallback((politicalAge:number)=>{politicalRequest.run(signal=>politicalCache.get(politicalAge,async signal=>{
        const features:PoliticalFeature[]=[];let skipped=0
        const seen=new Set<PoliticalFeature['id']>()
        function add(feature:PoliticalFeature){
          if(seen.has(feature.id))return
          try{features.push({...feature,geometry:forD3(feature.geometry)});seen.add(feature.id)}catch{skipped++}
        }
        const {boundariesAt}=await import('./boundaries')
        const [base,extra]=await Promise.all([boundariesAt(politicalAge,signal),geometryAt<PoliticalFeature>('political',politicalAge,politicalAge,signal)])
        for(const feature of base)add(feature)
        for(const row of extra)add(row.feature)
        const order=new Intl.Collator('en',{numeric:true})
        features.sort((a,b)=>order.compare(String(a.id),String(b.id)))
        return {features,status:skipped?`政权疆界覆盖不完整；${skipped} 条几何无法安全显示`:features.length?'政权疆界：覆盖不完整 · Cliopatria v0.2.1 · CC BY 4.0':'该年的政权疆界尚不可用'}
      },{signal}),({features,status})=>{setPolitical(features);setPoliticalStatus(status)})
      .catch(()=>setPoliticalStatus('政权疆界暂不可用'))},200)
  useEffect(()=>{if(!politicalEnabled){loadPolitical.cancel();setPolitical([]);return}
    const cached=politicalCache.peek(politicalAge,{touch:true})
    if(cached){
      loadPolitical.cancel();setPolitical(cached.features);setPoliticalStatus(cached.status);return
    }
    setPolitical([]);setPoliticalStatus('正在读取政权疆界…')
    loadPolitical(politicalAge)
    return()=>{loadPolitical.cancel();politicalRequest.cancel()}
  },[politicalEnabled,politicalAge,politicalCache,politicalRequest,loadPolitical])
  useEffect(()=>{
    const controller=new AbortController()
    void loadLayers(controller.signal).then(setGeographySources).catch(()=>{
      if(!controller.signal.aborted)setGeographyStatus('地理数据目录暂不可用')
    })
    return()=>controller.abort()
  },[])
  useEffect(()=>{
    const url=new URL(location.href);url.searchParams.set('lat',view.center[0].toFixed(4));url.searchParams.set('lon',view.center[1].toFixed(4));url.searchParams.set('zoom',view.zoom.toFixed(3));setBearing(url,view);url.searchParams.set('projection',projection);history.replaceState(null,'',url)
  },[view,projection])
  // The full URL state is written 120 ms after the last change.
  const syncUrl=useDebouncedCallback(()=>{const url=new URL(location.href);url.searchParams.set('age',String(Math.round(age)));url.searchParams.set('lat',view.center[0].toFixed(4));url.searchParams.set('lon',view.center[1].toFixed(4));url.searchParams.set('zoom',view.zoom.toFixed(3));setBearing(url,view);url.searchParams.set('projection',projection);url.searchParams.set('scale',scale);for(const[key,value]of [['entity',selected??''],['q',query],['hidden',hidden.join(',')]]){if(value)url.searchParams.set(key,value);else url.searchParams.delete(key)}if(selected&&!readerOpen)url.searchParams.set('reading','0');else url.searchParams.delete('reading');history.replaceState(null,'',url)},120)
  useEffect(()=>syncUrl(),[syncUrl,age,view,projection,selected,readerOpen,query,hidden,scale])
  useEffect(()=>{const url=new URL(location.href);url.searchParams.set('older',String(timeWindow.older));url.searchParams.set('younger',String(timeWindow.younger));history.replaceState(null,'',url)},[timeWindow])
  useEffect(()=>warmReaderText(),[])
  const closeReader=useCallback(()=>{setReaderOpen(false);readerTrigger.current?.focus({preventScroll:true})},[])
  useEffect(()=>{
    const key=(e:KeyboardEvent)=>{if(e.key==='Escape'){setToolsOpen(false);setMeasuring(false);setLineageOpen(false);setMigrationOpen(false);setSeaOpen(false);setReaderOpen(false);setLayersOpen(false);setControlsOpen(false);if(window.innerWidth<700)setCatalogueOpen(false);readerTrigger.current?.focus({preventScroll:true})}if(e.key==='/'&&!(e.target instanceof HTMLInputElement)&&!(e.target instanceof HTMLTextAreaElement)){e.preventDefault();setCatalogueOpen(true);focusSearch()}}
    window.addEventListener('keydown',key);return()=>window.removeEventListener('keydown',key)
  },[])
  const groups=data?.categories??[]
  const deferredQuery=useDeferredValue(query)
  // The filtered list keeps its identity while only the query changes, so search folds its text once per filter.
  const enabledEntities=useMemo(()=>{const enabled=(data?.categories??[]).filter(c=>!hidden.includes(c.id)).flatMap(c=>c.kinds);return data?.entities.filter(e=>enabled.includes(e.kind))??[]},[data,hidden])
  const visible=useMemo(()=>search(enabledEntities,deferredQuery),[enabledEntities,deferredQuery])
  // Entities by time, rebuilt when the filtered list changes; each timeline step then asks the index instead of scanning. Open ends
  // are infinite, so an entity is listed exactly when containsAge holds, in catalogue order.
  const timed=useMemo(()=>createTimeIndex(visible.filter(e=>e.kind!=='haplogroup-survey'),e=>({older:e.older??Infinity,younger:e.younger??-Infinity})),[visible])
  const current=useMemo(()=>timed.at(age),[timed,age])
  const surveys=useMemo(()=>data?.entities.filter(entity=>entity.haplogroupSurvey&&entity.places.length>0)??[],[data])
  const modernSurveyLocations=useMemo<MapLocation[]>(()=>showModernSurveys?surveys.flatMap(entity=>entity.places.map(place=>({
    id:entity.id,position:[place.lon,place.lat],label:`${entity.name} · ${surveyNotice}`,
  }))):[],[showModernSurveys,surveys])
  const mapEntities=useMemo(()=>data?withMigrationSites(current,data.entities,data.relations):current,[current,data])
  const locations=useMemo(()=>mapLocations(mapEntities,age,selected),[mapEntities,age,selected])
  const dispersals=useMemo(()=>dispersalsForMap(visible),[visible])
  const migrations=useMemo<MigrationRow[]>(()=>migrationRows(dispersals,visible.filter(entity=>entity.kind==='migration')),[dispersals,visible])
  // With one migration chosen the map draws only its routes; if it left the filtered list the choice is dropped.
  const soloId=solo&&migrations.some(row=>row.id===solo)?solo:null
  const shownDispersals=useMemo(()=>soloId?dispersals.filter(dispersal=>dispersal.id===soloId):dispersals,[dispersals,soloId])
  const indexedEntity=data?.entities.find(e=>e.id===selected)??null,listed=focus?current:visible
  const {article,loading:articleLoading,error:articleError}=useArticle(indexedEntity,readerOpen)
  const entity=article?.entity??indexedEntity
  const readerData=useMemo(()=>data?{...data,sources:article?.sources??[]}:null,[data,article])
  const choose=useEvent((e:Entity)=>{readerTrigger.current=document.activeElement as HTMLElement;setSelected(e.id);setReaderOpen(true);if(window.innerWidth<700){setCatalogueOpen(false);setLayersOpen(false)}if(!containsAge(e,age)){const next=e.older!==null&&e.younger!==null?(e.older+e.younger)/2:e.older??e.younger??age;setAge(next);if(next<timeWindow.younger||next>timeWindow.older)setTimeWindow({older:MAX_AGE,younger:MIN_AGE})}})
  const mapSelect=useCallback((id:string)=>{readerTrigger.current=document.activeElement as HTMLElement;setSelected(id);setReaderOpen(true)},[])
  const changeAge=useCallback((next:number)=>{const bounded=Math.max(MIN_AGE,Math.min(MAX_AGE,next));setAge(bounded);setTimeWindow(current=>bounded<current.younger||bounded>current.older?{older:MAX_AGE,younger:MIN_AGE}:current)},[])
  const closeCatalogue=useCallback(()=>setCatalogueOpen(false),[]),retryCatalogue=useCallback(()=>setRetry(v=>v+1),[])
  const locate=useEvent(()=>{
    if(!entity?.places.length)return
    const place=entity.places[0]
    setView(v=>({...v,center:[place.lat,place.lon],zoom:Math.max(v.zoom,3)}))
    if(entity.haplogroupSurvey){setShowModernSurveys(true);return}
    setAge(place.older!==null&&place.younger!==null?(place.older+place.younger)/2:place.older??place.younger??age)
  })
  const paleo=usePaleoCoast(geographySources,paleoEnabled,age,view,projection,coastSourceId,mapSize)
  const onMapSize=useCallback((width:number,height:number)=>setMapSize(previous=>previous.width===width&&previous.height===height?previous:{width,height}),[])
  const locateCoast=useEvent(()=>{const fitted=coastView(paleo.source?.data.bbox,mapSize,projection);if(fitted)setView(fitted)})
  useEffect(()=>{const url=new URL(location.href);url.searchParams.set('coasts',paleoEnabled?'1':'0');if(coastSourceId)url.searchParams.set('coastSource',coastSourceId);else url.searchParams.delete('coastSource');history.replaceState(null,'',url)},[paleoEnabled,coastSourceId])
  // Exploration state that a shared link restores: ice scenario, open side panel, political layer and modern surveys. Defaults stay out of the URL.
  useEffect(()=>{const url=new URL(location.href),set=(key:string,value:string|null)=>{if(value)url.searchParams.set(key,value);else url.searchParams.delete(key)}
    set('iceScenario',iceScenario==='optimal'?null:iceScenario);set('panel',layersOpen?'layers':seaOpen?'sea':lineageOpen?'lineage':migrationOpen?'migration':toolsOpen?'tools':null);set('route',migrationOpen||soloId?soloId:null);set('timeline',timelineCollapsed?'min':null);set('measure',measurePoints.map(([lon,lat])=>lon.toFixed(5)+','+lat.toFixed(5)).join(';')||null);set('guides',[guides.scale&&'scale',guides.labels&&'labels'].filter(Boolean).join(',')||null);set('political',politicalOverride===null?null:politicalOverride?'1':'0');set('surveys',showModernSurveys?'1':null)
    history.replaceState(null,'',url)},[iceScenario,layersOpen,seaOpen,lineageOpen,migrationOpen,soloId,timelineCollapsed,toolsOpen,measurePoints,guides,politicalOverride,showModernSurveys])
  // A panel opened from another place closes the migration panel; the migration button closes the others itself.
  useEffect(()=>{if(layersOpen||seaOpen||lineageOpen||toolsOpen||readerOpen||controlsOpen)setMigrationOpen(false)},[layersOpen,seaOpen,lineageOpen,toolsOpen,readerOpen,controlsOpen])
  const fitMigration=useEvent((row:MigrationRow)=>{
    const box=row.bbox,fitted=box&&coastView(box,mapSize,projection)
    if(fitted)setView(fitted);else if(box)setView(v=>({...v,center:[(box[1]+box[3])/2,(box[0]+box[2])/2],zoom:Math.max(v.zoom,3)}))
    if(window.innerWidth<700)setMigrationOpen(false)
  })
  const readMigration=useEvent((id:string)=>{const found=data?.entities.find(item=>item.id===id);if(found)choose(found)})
  const trees=useMemo(()=>atlasLineages(data?.entities??[]),[data])
  const lineageRelations=useMemo(()=>sampleLineageRelations(data?.relations??[],data?.entities??[]),[data])
  const locateLineageSample=useEvent((sample:Entity)=>{
    const place=sample.places[0]
    if(!place)return
    setQuery('')
    const category=groups.find(group=>group.kinds.includes(sample.kind))
    if(category)setHidden(previous=>previous.filter(id=>id!==category.id))
    setSelected(sample.id)
    setReaderOpen(false)
    if(window.innerWidth<700)setLineageOpen(false)
    setView(current=>({...current,center:[place.lat,place.lon],zoom:Math.max(current.zoom,3)}))
    changeAge(place.older!==null&&place.younger!==null?(place.older+place.younger)/2:place.older??place.younger??age)
  })
  const spatialIds=useMemo(()=>current.map(e=>e.id),[current])
  const spatial=useSpatialScene(age,view,projection,mapSize,data?.revision,spatialIds,iceScenario)
  const count=locations.length
  const overlay=useMemo(()=>tools?.guideOverlay({measure:measurePoints,imported,...guides}),[tools,measurePoints,imported,guides])
  const addMeasurePoint=useCallback((point:LonLat)=>setMeasurePoints(points=>[...points,point]),[])
  return <main className="atlas-app" aria-label="homo 人类图谱" data-timeline={timelineCollapsed?'collapsed':undefined} data-catalogue={catalogueOpen?'open':undefined}>
    <AtlasMap quality={quality} paleoTerrainEnabled={paleoEnabled} spatial={spatial.features} paleoRaster={paleo.bandRaster} paleoBand={paleo.band} paleoBandFrame={paleo.bandFrame} paleoCoast={paleo.shape} locations={locations} modernSurveyLocations={modernSurveyLocations} dispersals={shownDispersals} political={political} age={age} selected={selected} view={view} projectionId={projection} onViewChange={setView} onMapSize={onMapSize} onSelect={mapSelect} sources={geographySources} terrainEnabled={terrainEnabled} coastEnabled={coastEnabled} detailEnabled={detailEnabled} onGeographyStatus={setGeographyStatus} overlay={overlay} onMapPoint={measuring?addMeasurePoint:undefined}/>
    <header className="atlas-header"><div className="brand-panel"><button className="menu-button" aria-label="打开资料目录" aria-expanded={catalogueOpen} onClick={()=>{setCatalogueOpen(v=>!v);if(window.innerWidth<700)setReaderOpen(false)}}>{icon.List18}</button><a href="/" className="brand">homo <span>人类图谱</span></a></div><nav className="atlas-nav" aria-label="图谱导航"><button title="地图" aria-label="回到地图" onClick={()=>{setCatalogueOpen(false);setReaderOpen(false);setLayersOpen(false);setControlsOpen(false);setSeaOpen(false);setLineageOpen(false)}}>{icon.Map17}<span>地图</span></button><button aria-label="搜索资料" onClick={()=>{setCatalogueOpen(true);focusSearch()}}>{icon.Search17}<span>搜索</span></button><button aria-label="图层" aria-expanded={layersOpen} onClick={()=>{setLayersOpen(v=>!v);setLineageOpen(false);setControlsOpen(false);setReaderOpen(false);if(window.innerWidth<700)setCatalogueOpen(false)}}>{icon.Layers317}<span>图层</span></button><button aria-label="海平面与海岸线" aria-expanded={seaOpen} onClick={()=>{setSeaOpen(v=>!v);setLineageOpen(false);setReaderOpen(false);setLayersOpen(false);setControlsOpen(false)}}>{icon.Globe217}<span>海平面</span></button>{trees.length>0&&<button aria-label="单倍群谱系" aria-expanded={lineageOpen} onClick={()=>{setLineageOpen(open=>!open);setSeaOpen(false);setReaderOpen(false);setLayersOpen(false);setControlsOpen(false);if(window.innerWidth<700)setCatalogueOpen(false)}}>{icon.Dna17}<span>谱系</span></button>}{migrations.length>0&&<button aria-label="迁徙路线" aria-expanded={migrationOpen} onClick={()=>{setMigrationOpen(v=>!v);setLineageOpen(false);setSeaOpen(false);setReaderOpen(false);setLayersOpen(false);setControlsOpen(false);setToolsOpen(false);setMeasuring(false);if(window.innerWidth<700)setCatalogueOpen(false)}}>{icon.Route17}<span>迁徙</span></button>}<button aria-label="地图工具：测量、比例尺、导出" aria-expanded={toolsOpen} onClick={()=>{setToolsOpen(v=>!v);setLayersOpen(false);setControlsOpen(false);setSeaOpen(false);setLineageOpen(false);setReaderOpen(false);if(window.innerWidth<700)setCatalogueOpen(false)}}>{icon.Ruler17}<span>工具</span></button><button aria-label="关于图谱" onClick={()=>{readerTrigger.current=document.activeElement as HTMLElement;setSelected(null);setLineageOpen(false);setReaderOpen(true);if(window.innerWidth<700)setCatalogueOpen(false)}}>{icon.BookOpen17}<span>关于</span></button></nav></header>
    <div className="map-label">{icon.Globe213}<span>WGS84 现代坐标 · {terrainEnabled?geographyStatus:'地形已隐藏'} · {coastEnabled?'GSHHG 海岸线':''}</span></div>
    {/* The map's bars: each placed on its own on a wide screen; on a phone (App.css) one column under the header, so they no longer overlap. */}
    <div className="map-bars">
      <section className="coast-map-bar" aria-label="主地图海岸控制"><label><input type="checkbox" checked={paleoEnabled} onChange={e=>setPaleoEnabled(e.target.checked)}/>古海岸</label><select aria-label="主地图岸线区域" value={coastSourceId} onChange={e=>{setCoastSourceId(e.target.value);setPaleoEnabled(true);const source=paleo.choices.find(s=>s.id===e.target.value),fitted=coastView(source?.data.bbox,mapSize,projection);if(fitted)setView(fitted)}}><option value="">随地图视野</option>{paleo.choices.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</select><button onClick={()=>{setSeaOpen(true);setLineageOpen(false);setReaderOpen(false);setCatalogueOpen(false)}}>水位与方法</button><small>{paleo.status}</small></section>
      <div className="political-panel"><label><input type="checkbox" checked={politicalEnabled} onChange={e=>setPoliticalEnabled(e.target.checked)}/>年度政权地图</label>{politicalEnabled&&<><PoliticalControls age={age} onAgeChange={changeAge}/><p role="status">{politicalStatus} · 实控（金） / 声索（红虚线） / 附属（紫点线） / 约略重建范围（青虚线）</p></>}</div>
      {dataSource.archive&&<p className="data-source-notice" role="status">部分存档 · 基础目录截至 {dataSource.asOf.slice(0,10)}，另收录 2026-12-17 补充的 24 处遗址及 Cliopatria v0.2.1 疆界。未覆盖全部正文、路线和分布。</p>}
    </div>
    <div className="map-controls"><ZoomControls controller={zoomTarget} step={.5} zoom={view.zoom} limits={zoomLimits} labels={{group:'缩放',in:'放大地图',out:'缩小地图'}}/><MapButton label="地图设置" expanded={controlsOpen} onClick={()=>{setControlsOpen(v=>!v);setLayersOpen(false);setLineageOpen(false)}}>{icon.SlidersHorizontal17}</MapButton></div>
    {controlsOpen&&<section className="settings-panel floating-panel" aria-label="地图设置"><h2>地图视角</h2><ProjectionSelect className="settings-projection" choices={projectionOptions} value={projection} language="zh" onChange={choice=>chooseProjection(choice.id)} labels={{projection:'地图投影',groups:projectionGroupNames,loading:'正在加载投影…',failed:'该投影暂时无法加载'}}/><label>绘制质量<select value={qualityPreset} onChange={e=>setQualityPreset(e.target.value as QualityPreset)}><option value="performance">性能优先</option><option value="balanced">平衡</option><option value="quality">画质优先</option></select></label><button onClick={()=>setView({center:[0,0],zoom:window.innerWidth<700?1.2:2.1})}>{icon.RotateCcw14}复位视角</button>{view.bearing?<button onClick={()=>setView(v=>({center:v.center,zoom:v.zoom}))}>正北朝上（现转 {Math.round(view.bearing)}°）</button>:null}<output>{view.center[0].toFixed(2)}°, {view.center[1].toFixed(2)}°</output><p>单指拖动 · 双指或触摸板捏合缩放 · 双指扭转或 Alt 加拖动旋转</p><details><summary>高级</summary><label><input type="checkbox" checked={scale==='log'} onChange={e=>setScale(e.target.checked?'log':'linear')}/>对数时间轴</label></details></section>}
    {layersOpen&&<section className="layers-panel floating-panel" aria-label="探索图层"><header><h2>探索图层</h2><button aria-label="关闭图层" onClick={()=>setLayersOpen(false)}>{icon.X16}</button></header><label className="layer">NADI-1 北美冰缘 <select aria-label="NADI-1 冰缘重建方案" value={iceScenario} onChange={e=>{const v=e.target.value;if(isIceScenario(v))setIceScenario(v)}}>{Object.entries(iceStyles).map(([key,style])=><option key={key} value={key}>{style.label}</option>)}</select></label><div className="geography-settings"><label className="layer"><input type="checkbox" checked={terrainEnabled} onChange={e=>setTerrainEnabled(e.target.checked)}/><span>全球陆海地形 · 随年代更新</span></label><label className="layer"><input type="checkbox" checked={coastEnabled} onChange={e=>setCoastEnabled(e.target.checked)}/><span>GSHHG 独立海岸线</span></label><label className="layer"><input type="checkbox" checked={detailEnabled} onChange={e=>setDetailEnabled(e.target.checked)}/><span>按需加载局部细地形</span></label><p>古海岸开启时，0–80 ka 优先显示 PaleoMIST 地形与冰厚模型，同模型内线性插值；80–130 ka 保留 80 ka 模型地形与冰盖，并按全球水位差估算海陆，边界不跨模型插值。1° 概览，放大后 0.25°；局部将 ETOPO 60 / 15 角秒现代基底与模型变化量融合，重新计算海陆和坡度。现代地形的细度不等于古地形重建精度。关闭古海岸后显示现代 GEBCO / GLO-30 / GLO-90。</p><details><summary>地理数据引用</summary>{geographySources.map(source=><div key={source.id}><strong>{source.name}</strong><p>{source.summary}</p></div>)}</details></div>{dispersals.length>0&&<DispersalLegend language="zh" color={dispersalColor}/>}{surveys.length>0&&<div className="modern-survey-control">
      <label className="layer"><input type="checkbox" checked={showModernSurveys} onChange={e=>setShowModernSurveys(e.target.checked)}/><i style={{background:surveyColor}}/><span>现代单倍群频率</span></label>
      {showModernSurveys&&<><p>{surveyNotice}</p><ul>{surveys.map(survey=><li key={survey.id}><button type="button" onClick={()=>{setLayersOpen(false);choose(survey)}}>{survey.name}</button></li>)}</ul></>}
    </div>}{groups.map(g=><label className="layer" key={g.id}><input type="checkbox" checked={!hidden.includes(g.id)} onChange={()=>setHidden(a=>a.includes(g.id)?a.filter(v=>v!==g.id):[...a,g.id])}/><i style={{background:g.color}}/><span>{g.label}</span><small>{(()=>{const coverage=sceneCoverage(data?.entities??[],g.kinds,age);return `${coverage.records} 条 · ${coverage.datedPlaces} 处年代位置 · ${coverage.undatedPlaces} 处仅定位`})()}</small></label>)}<p>古地形和古岸线随主时间轴更新，分别显示来源。金色岸线来自独立 RSL 模型，可能与 PaleoMIST 地形边界不同；灰线始终为现代参照。</p></section>}
    <CataloguePanel open={catalogueOpen} entities={listed} groups={groups} selected={selected} focus={focus} query={query} error={error} loading={!data} searchRef={searchInput} onQuery={setQuery} onFocus={setFocus} onSelect={choose} onClose={closeCatalogue} onRetry={retryCatalogue}/>
    <div hidden={!readerOpen}>{selected&&!entity?<aside className="reader" aria-label="资料加载"><header className="reader-toolbar"><strong>阅读资料</strong><button aria-label="关闭阅读窗" onClick={closeReader}>{icon.X17}</button></header><StateMessage kind={error?'error':!data?'loading':'empty'}>{error||(!data?'正在读取资料…':'未找到该资料。')}</StateMessage></aside>:<ReadingWindow entity={entity} data={readerData} loading={articleLoading} error={articleError} onClose={closeReader} onSelect={choose} onLocate={locate}/>}</div>
    <div className="scene-status">{icon.Compass14}<span>{formatAge(age)}</span><span>{count?`${count} 个可定位记录`:'尚无可定位记录'}</span><small>{spatial.status}</small><small>{projectionShortName(projection)}</small>{showModernSurveys&&surveys.length>0&&<small className="modern-survey-legend" style={{color:surveyColor}}>{surveyNotice}</small>}</div>
    {paleoEnabled&&<div className="paleo-legend floating-panel"><Legend label="古海岸图例" items={paleo.red?[...paleoLegend,...paleoSensitivityLegend]:paleoLegend}/><p>{paleo.status}{paleo.red&&<> · 均非确认海陆。</>}</p></div>}
    {migrationOpen&&<Suspense fallback={<p className="migration-panel floating-panel" role="status">正在加载迁徙路线…</p>}><MigrationPanel rows={migrations} age={age} solo={soloId} onSolo={setSolo} onAge={changeAge} onFit={fitMigration} onRead={readMigration} onClose={()=>setMigrationOpen(false)}/></Suspense>}
    {lineageOpen&&data&&<Suspense fallback={<p className="lineage-panel" role="status">正在加载谱系…</p>}><LineagePanel trees={trees} entities={data.entities} relations={lineageRelations} age={age} selected={selected} onSelect={entity=>{setLineageOpen(false);choose(entity)}} onLocate={locateLineageSample} onClose={()=>setLineageOpen(false)}/></Suspense>}
    {seaOpen&&<Suspense fallback={<p className="sea-panel" role="status">正在加载海平面…</p>}><SeaLevelPanel red={paleo.red} redCase={paleo.redCase} onRedCase={paleo.setRedCase} compare26={paleo.compare26} onCompare26={paleo.setCompare26} redSelection={paleo.selection} coastSource={paleo.source} coastSources={paleo.choices} onCoastSourceChange={setCoastSourceId} onCoastLocate={locateCoast} coastEnabled={paleoEnabled} onCoastChange={setPaleoEnabled} coastStatus={paleo.status} coastAvailable={paleo.available} data={data} age={age} onAgeChange={changeAge} onRead={e=>{setSeaOpen(false);choose(e)}} onClose={()=>setSeaOpen(false)}/></Suspense>}
    {toolsOpen&&(tools?<tools.MapTools measuring={measuring} onMeasuring={setMeasuring} points={measurePoints} onPoints={setMeasurePoints} center={[view.center[1],view.center[0]]} guides={guides} onGuides={setGuides} projection={projection} dispersals={dispersals} entities={mapEntities} sources={data?.sources} selected={selected} age={age} imported={imported} onImported={setImported} onLocate={point=>setView(v=>({...v,center:[point[1],point[0]],zoom:Math.max(v.zoom,3)}))} onClose={()=>{setToolsOpen(false);setMeasuring(false)}}/>:<p className="settings-panel floating-panel" role="status">正在加载地图工具…</p>)}
    <Timeline collapsed={timelineCollapsed} onCollapsedChange={setTimelineCollapsed} age={age} scale={scale} window={timeWindow} entities={visible} categories={groups} onAgeChange={changeAge} onWindowChange={setTimeWindow} onSelect={choose} selected={selected}/>
  </main>
}
