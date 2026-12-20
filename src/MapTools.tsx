// The map tools panel, loaded on first use: measuring on the WGS84 ellipsoid, the lengths of the migration routes on
// the map, scale bar and graticule labels, export of the located records and import of the reader's own points.
import {useMemo,useRef,useState} from 'react'
import type {LonLat} from '@dajiaohuang/orbcraft'
import type {Dispersal} from '@dajiaohuang/orbcraft/content'
import {X} from 'lucide-react'
import {PaleoButton} from '@dajiaohuang/orbcraft/react/map-ui'
import {chooseEpoch} from '@dajiaohuang/orbcraft/paleo/navigation'
import {formatDistance,lineLength,measurePath,wgs84} from '../shared/measure'
import {importPoints,placesOnMap,placesToCsv,placesToGpx,placesToKml,type ImportedPoint} from '../shared/placeFiles'
import {projectionShortName,type ProjectionId} from '../shared/map'
import {formatAge} from '../shared/time'
import {drawGuides,type GuideState} from './tools/guides'
import type {Article,Entity,Source} from '../shared/model'
import {readArticle} from './reading'
import {AtlasContext} from './AtlasContext'
import './MapTools.css'

/** What the map draws over its points for the tools in use; undefined (nothing drawn) while none is. */
export function guideOverlay(state:GuideState){
  if(!state.measure.length&&!state.imported.length&&!state.scale&&!state.labels)return undefined
  return (ctx:CanvasRenderingContext2D,projection:Parameters<typeof drawGuides>[1],viewport:{width:number;height:number})=>drawGuides(ctx,projection,viewport,state)
}

export type {ImportedPoint}
export interface Guides {scale:boolean;labels:boolean}
interface Props {
  measuring:boolean;onMeasuring:(on:boolean)=>void;points:LonLat[];onPoints:(points:LonLat[])=>void;center:LonLat
  guides:Guides;onGuides:(guides:Guides)=>void;projection:ProjectionId
  dispersals:Dispersal[];entities:Entity[];sources:Source[]|undefined;selected:string|null;age:number
  imported:ImportedPoint[];onImported:(points:ImportedPoint[])=>void
  onLocate:(point:LonLat)=>void;onClose:()=>void
}
const coordinate=([lon,lat]:LonLat)=>`${Math.abs(lat).toFixed(3)}°${lat<0?'S':'N'} ${Math.abs(lon).toFixed(3)}°${lon<0?'W':'E'}`
const maxImported=5000,maxImportBytes=10_000_000,maxCited=150

/**
 * The records with their bibliography: the catalogue index carries no references, so each record's article is read
 * from the same static shards as the reading window. Over maxCited records
 * the export goes without citations rather than reading that many articles.
 */
async function withCitations(entities:Entity[],known:Source[]):Promise<{entities:Entity[];sources:Source[];cited:boolean}>{
  if(entities.length>maxCited)return {entities,sources:known,cited:false}
  // Four reads at a time (written out: Orbcraft's mapBounded would keep its code in the entry's shared module).
  const articles:(Article|null)[]=[];let next=0
  const read=async()=>{while(next<entities.length){const i=next++,entity=entities[i];articles[i]=await readArticle(entity.id).catch(()=>null)}}
  await Promise.all([read(),read(),read(),read()])
  const sources=new Map(known.map(source=>[source.id,source]))
  for(const article of articles)for(const source of article?.sources??[])sources.set(source.id,source)
  return {entities:entities.map((entity,i)=>articles[i]?.entity.id===entity.id?{...entity,places:articles[i]!.entity.places,sourceIds:articles[i]!.entity.sourceIds}:entity),sources:[...sources.values()],cited:articles.every(Boolean)}
}

function download(text:string,name:string,type:string){
  const url=URL.createObjectURL(new Blob([text],{type}))
  const link=document.createElement('a');link.href=url;link.download=name;document.body.append(link);link.click();link.remove()
  setTimeout(()=>URL.revokeObjectURL(url),1000)
}

export function MapTools(props:Props){
  // The ice-age atlas only models 0 to 80 ka. Older ages open the default 20 ka frame and say so; the map age is untouched.
  const atlas=chooseEpoch(props.age,{series:['paleomist'],outside:'fallback'})
  const atlasBase=import.meta.env.VITE_ORBCRAFT_PALEO_BASE || 'https://worldoforbcraft.github.io/packs/paleo/'
  const atlasWorker=()=>new Worker(new URL('./workers/earthAtlas.worker.ts',import.meta.url),{type:'module'})
  // The selected record's places that the map shows at this age (placesOnMap's rule), offered before the view centre.
  const selectedPlaces=useMemo(()=>props.entities.find(entity=>entity.id===props.selected)?.places
    .filter(place=>!place.dated||((place.older===null||props.age<=place.older)&&(place.younger===null||props.age>=place.younger)))
    .map(place=>({position:[place.lon,place.lat] as LonLat,name:place.label}))??[],[props.entities,props.selected,props.age])
  const {points,guides}=props
  const measured=useMemo(()=>measurePath(points),[points])
  // The legs with a route that the map draws at this age (as AtlasMap's dispersal layer selects them).
  const routes=useMemo(()=>props.dispersals.flatMap(dispersal=>dispersal.legs.filter(leg=>leg.route&&(leg.time.older===null||leg.time.older>=props.age)&&(leg.time.younger===null||leg.time.younger<=props.age))
    .map(leg=>({title:dispersal.title.zh??dispersal.title.en??dispersal.id,leg}))).map(({title,leg})=>{
    const from=leg.from.kind==='place'?leg.from.position:null,to=leg.to.kind==='place'?leg.to.position:null
    return {title,id:leg.id,from:leg.from.label?.zh??leg.from.label?.en??'起点',to:leg.to.label?.zh??leg.to.label?.en??'终点',
      along:leg.route?lineLength(leg.route):null,straight:from&&to?wgs84.inverse(from,to).distance:null}
  }),[props.dispersals,props.age])
  const [importStatus,setImportStatus]=useState(''),fileInput=useRef<HTMLInputElement>(null)
  const [exportStatus,setExportStatus]=useState('')
  // The synthetic climate experiment (src/orbClimateLab.js) is fetched only when its button is pressed. It is a
  // separate tool: it receives nothing from the map, the age axis or the catalogue.
  const [lab,setLab]=useState<'idle'|'loading'|'open'|'error'>('idle')
  const openLab=async()=>{
    setLab('loading')
    try{
      await import('./orbClimateLab.js')
      if(typeof window.openOrbClimateLab!=='function')throw new Error('openOrbClimateLab missing')
      await window.openOrbClimateLab({scenario:'earth',host:'Homo'})
      setLab('open')
    }catch{setLab('error')}
  }
  const save=async(kind:'csv'|'kml'|'gpx')=>{
    const shown=placesOnMap(props.entities,[],props.age,props.selected,location.origin),ids=new Set(shown.map(row=>row.id))
    if(!shown.length){setExportStatus('当前地图上没有可导出的地点。');return}
    setExportStatus('正在读取书目…')
    const cited=await withCitations(props.entities.filter(entity=>ids.has(entity.id)),props.sources??[])
    const rows=placesOnMap(cited.entities,cited.sources,props.age,props.selected,location.origin)
    const stamp=`homo-${Math.round(props.age)}bp`,title=`Homo 人类图谱 · ${formatAge(props.age)} 地图上的地点`
    if(kind==='csv')download(placesToCsv(rows,{bom:true}),stamp+'.csv','text/csv;charset=utf-8')
    else if(kind==='kml')download(placesToKml(rows,title),stamp+'.kml','application/vnd.google-earth.kml+xml')
    else download(placesToGpx(rows,title),stamp+'.gpx','application/gpx+xml')
    setExportStatus(`已导出 ${rows.length} 个地点（${kind.toUpperCase()}）${cited.cited?'':`；${ids.size>maxCited?`超过 ${maxCited} 条记录，`:'部分条目读取失败，'}书目不全，请以各条的页面链接为准`}。`)
  }
  const load=async(file:File|undefined)=>{
    if(!file)return
    if(file.size>maxImportBytes){setImportStatus('文件超过 10 MB，未读取。');return}
    try{
      const {points,skipped}=importPoints(await file.text(),file.name)
      const kept=points.slice(0,maxImported)
      props.onImported(kept)
      setImportStatus(`读入 ${kept.length} 个点${points.length>kept.length?`（只保留前 ${maxImported} 个）`:''}${skipped?`；跳过 ${skipped} 项（不是点或坐标无效）`:''}。`)
    }catch(error){setImportStatus('无法读取：'+(error instanceof Error?error.message:'格式不受支持'))}
    finally{if(fileInput.current)fileInput.current.value=''}
  }
  return <section className="tools-panel floating-panel" aria-label="地图工具">
    <header><h2>地图工具</h2><button aria-label="关闭地图工具" onClick={props.onClose}><X size={16}/></button></header>
    <section aria-labelledby="tools-atlas">
      <h3 id="tools-atlas">古地球对照</h3>
      <div className="tools-row">
        <PaleoButton lang="zh" series="paleomist" yearsBP={atlas.yearsBP} initialNotice={atlas.notice.zh} title={atlas.detail.zh} baseUrl={atlasBase} worker={atlasWorker}>
          古地球图集 · 冰期、古湖与陆桥
        </PaleoButton>
      </div>
      <p>{atlas.notice.zh||'打开对应年代的冰期模型。'}独立对照，不叠加遗址或迁徙路线。</p>
      <AtlasContext age={props.age} center={props.center} selected={selectedPlaces} baseUrl={atlasBase} worker={atlasWorker}/>
    </section>
    <section aria-labelledby="tools-measure">
      <h3 id="tools-measure">测量距离</h3>
      <div className="tools-row">
        <button aria-pressed={props.measuring} onClick={()=>props.onMeasuring(!props.measuring)}>{props.measuring?'结束点选':'在地图上点选'}</button>
        <button onClick={()=>props.onPoints([...points,props.center])}>加入视图中心</button>
        <button disabled={!points.length} onClick={()=>props.onPoints(points.slice(0,-1))}>撤销一点</button>
        <button disabled={!points.length} onClick={()=>props.onPoints([])}>清除</button>
      </div>
      {props.measuring&&<p role="status">点击地图加点；点到地点圆点时取该地点的坐标。</p>}
      {points.length>1?<><ol className="tools-legs">{measured.legs.map((leg,i)=><li key={i}>{formatDistance(leg.distance)} · 起始方位 {leg.initialBearing.toFixed(1)}°</li>)}</ol>
        <p className="tools-total" aria-live="polite">共 {formatDistance(measured.total)}（{points.length} 点）</p></>
        :<p>{points.length?'再加一点即可测量。':'尚未加点。'}</p>}
      <p className="tools-note">长度是 WGS84 椭球面上相邻两点间的大地线（Karney 算法）之和，地图上的线沿这些大地线画出。它是现代地表上的直线距离，不是古人实际走过的路程。</p>
    </section>
    <section aria-labelledby="tools-routes">
      <h3 id="tools-routes">迁徙路线长度</h3>
      {routes.length?<ul className="tools-routes">{routes.map(route=><li key={route.title+route.id}><strong>{route.title}</strong><span>{route.from} → {route.to}</span>
        <span>{route.along!==null&&<>沿路线 {formatDistance(route.along)}</>}{route.along!==null&&route.straight!==null&&' · '}{route.straight!==null&&<>两端直线 {formatDistance(route.straight)}</>}</span></li>)}</ul>
        :<p>{formatAge(props.age)} 的地图上没有带路线的迁徙段。</p>}
      <p className="tools-note">按文献给出的路线折线逐段计算 WGS84 大地线长度；路线是示意走向，长度只说明这条折线有多长。</p>
    </section>
    <section aria-labelledby="tools-guides">
      <h3 id="tools-guides">地图辅助</h3>
      <label className="layer"><input type="checkbox" checked={guides.scale} onChange={e=>props.onGuides({...guides,scale:e.target.checked})}/><span>比例尺</span></label>
      <label className="layer"><input type="checkbox" checked={guides.labels} onChange={e=>props.onGuides({...guides,labels:e.target.checked})}/><span>经纬度标注（10° 网格）</span></label>
      <p className="tools-note">比例尺只对视图中心成立，按 WGS84 平均半径 6,371.0088 km 的球面计算；{projectionShortName(props.projection)} 投影下离中心越远比例越不同。</p>
    </section>
    <section aria-labelledby="tools-export">
      <h3 id="tools-export">导出地图上的地点</h3>
      <div className="tools-row"><button onClick={()=>void save('csv')}>CSV</button><button onClick={()=>void save('kml')}>KML</button><button onClick={()=>void save('gpx')}>GPX</button></div>
      {exportStatus&&<p role="status">{exportStatus}</p>}
      <p className="tools-note">导出当前年代、当前筛选下地图上显示的地点：名称、类别、现代 WGS84 坐标、年代窗口和书目。正文、现代单倍群频率、政权疆界和各地图数据集不导出。</p>
    </section>
    <section aria-labelledby="tools-import">
      <h3 id="tools-import">显示你自己的点</h3>
      <label className="tools-file">选择 CSV、TSV、KML 或 GPX 文件<input ref={fileInput} type="file" accept=".csv,.tsv,.txt,.kml,.gpx" onChange={e=>void load(e.target.files?.[0])}/></label>
      {importStatus&&<p role="status">{importStatus}</p>}
      {props.imported.length>0&&<><ul className="tools-imported">{props.imported.slice(0,50).map((point,i)=><li key={i}><button onClick={()=>props.onLocate(point.position)}>{point.name}</button><small>{coordinate(point.position)}</small></li>)}</ul>
        {props.imported.length>50&&<p>另有 {props.imported.length-50} 个点只在地图上显示。</p>}
        <button className="tools-clear" onClick={()=>{props.onImported([]);setImportStatus('')}}>移除导入的点</button></>}
      <p className="tools-note">文件只在本机浏览器里读取和显示，不上传，刷新页面后清除。表格需要经度、纬度两列（longitude/lon/lng、latitude/lat）。</p>
    </section>
    <section className="tools-lab" aria-labelledby="tools-lab">
      <h3 id="tools-lab">气候实验 <span className="tools-badge">示意 · 合成</span></h3>
      <div className="tools-row">
        <button aria-describedby="tools-lab-note" aria-busy={lab==='loading'} disabled={lab==='loading'} onClick={()=>void openLab()}>{lab==='loading'?'正在加载…':'打开气候实验（示意）'}</button>
      </div>
      {lab==='loading'&&<p role="status">正在加载气候实验…</p>}
      {lab==='open'&&<p role="status">气候实验已打开；地图和资料保持不变。</p>}
      {lab==='error'&&<p role="alert">气候实验未能加载或打开，地图和资料不受影响。可以稍后重试。</p>}
      <p id="tools-lab-note" className="tools-note">这是示意性的合成气候实验：用理想化模型演算假想情景，不是观测，也不是重建或预测。它不读取也不改变地图、年代轴、地点、迁徙路线、海岸线估算和任何证据，与上方的古地球图集互相独立。</p>
    </section>
  </section>
}
