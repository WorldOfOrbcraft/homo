import{memo,useMemo,useState}from'react'
import{X,ArrowUpRight}from'lucide-react'
import type{Catalogue,Entity}from'../shared/model'
import type{GeographySource}from'../shared/geography'
import{coastEpoch}from'../shared/coastEpoch'
import type{RedCase}from'../shared/redSeaMask'
import{prepareSeries}from'../shared/series'
import{seaLevelSample}from'../shared/seaLevel'
import{formatAge}from'../shared/time'
import{useArticle}from'./useCatalogue'
import './SeaLevelPanel.css'
export const SeaLevelPanel=memo(function SeaLevelPanel({data,age,onAgeChange,onRead,onClose,coastEnabled,onCoastChange,coastStatus,coastAvailable,coastSource,coastSources,onCoastSourceChange,onCoastLocate,red,redCase,onRedCase,compare26,onCompare26,redSelection}:{data:Catalogue|null;age:number;onAgeChange:(age:number)=>void;onRead:(entity:Entity)=>void;onClose:()=>void;coastEnabled:boolean;onCoastChange:(enabled:boolean)=>void;coastStatus:string;coastAvailable:boolean;coastSource?:GeographySource;coastSources:GeographySource[];onCoastSourceChange:(id:string)=>void;onCoastLocate:()=>void;red:boolean;redCase:RedCase;onRedCase:(value:RedCase)=>void;compare26:boolean;onCompare26:(value:boolean)=>void;redSelection?:{global:boolean;scenario:RedCase}}){
 const options=data?.entities.filter(e=>e.kind==='environmental-series'&&e.name.includes('海平面'))??[]
 const[id,setId]=useState('spratt-lisiecki-sea-level-2016'),[range,setRange]=useState(age<=26000?'26000':age<=150000?'150000':'all')
 const entity=options.find(e=>e.id===id)??options[0]??null
 const{article,loading,error}=useArticle(entity,true)
 const series=article?.entity.id===entity?.id?article?.entity.series?.[0]:undefined
 const prepared=useMemo(()=>prepareSeries((series?.points??[]).filter(p=>range==='all'||p[0]<=Number(range)),false),[series,range])
 const sample=seaLevelSample(prepared.points,age),{oldest,younger,min,max,span,path}=prepared
 const x=(bp:number)=>42+(oldest-bp)/(oldest-younger||1)*492,y=(m:number)=>18+(max-m)/span*160
 const selectAge=(clientX:number,bounds:DOMRect)=>{const fraction=Math.max(0,Math.min(1,(560*(clientX-bounds.left)/bounds.width-42)/492));const point=seaLevelSample(prepared.points,oldest-fraction*(oldest-younger));if(point)onAgeChange(point[0])}
 const bounds=sample?series?.uncertainty?.find(p=>p[0]===sample[0]):undefined
 const methodArticle=data?.entities.find(e=>e.id===coastSource?.data.method_entity_id)
 const baseline=coastSource?.data.model_status==='baseline-scenario',epoch=coastEpoch(coastSource,age)
 const levels=Array.isArray(coastSource?.data.water_levels)?coastSource.data.water_levels.find((v:{bp?:number})=>v?.bp===epoch) as {mean_m:number;lower_m:number;upper_m:number}|undefined:undefined
 return <section className="sea-panel floating-panel" aria-label="海平面与海岸线"><header><h2>海平面与海岸线</h2><button aria-label="关闭海平面" onClick={onClose}><X size={17}/></button></header>
 <label>全球海平面序列<select aria-label="海平面序列" value={entity?.id??''} onChange={e=>setId(e.target.value)}>{options.map(e=><option key={e.id} value={e.id}>{e.name}</option>)}</select></label>
 <label>阅读范围<select aria-label="海平面图范围" value={range} onChange={e=>setRange(e.target.value)}><option value="26000">最近 2.6 万年</option><option value="150000">最近 15 万年</option><option value="all">完整序列</option></select></label>
 {loading&&<p role="status">正在读取海平面原始序列…</p>}{error&&<p role="alert">{error}</p>}
 {series&&prepared.points.length>1&&<><output aria-live="off" aria-label="当前海平面">{sample?`${sample[1].toFixed(2)} m`:'当前年代超出所选曲线范围'}</output>
 {sample&&<p>最近原始采样：{formatAge(sample[0])}{bounds&&` · 95% 区间 ${bounds[1].toFixed(2)} 至 ${bounds[2].toFixed(2)} m`}</p>}
 <svg viewBox="0 0 560 218" role="slider" tabIndex={0} aria-label="海平面曲线年代" aria-valuemin={younger} aria-valuemax={oldest} aria-valuenow={sample?.[0]??younger} aria-valuetext={sample?`${formatAge(sample[0])}，${sample[1]} 米`:'当前年代超出曲线范围'} onPointerDown={e=>{e.currentTarget.setPointerCapture(e.pointerId);selectAge(e.clientX,e.currentTarget.getBoundingClientRect())}} onPointerMove={e=>{if(e.buttons===1)selectAge(e.clientX,e.currentTarget.getBoundingClientRect())}} onKeyDown={e=>{if(e.key!=='ArrowLeft'&&e.key!=='ArrowRight')return;e.preventDefault();const i=sample?prepared.points.indexOf(sample):0;onAgeChange(prepared.points[Math.max(0,Math.min(prepared.points.length-1,i+(e.key==='ArrowRight'?1:-1)))][0])}}>
 {[0,.5,1].map(t=><g key={t}><line x1="42" x2="534" y1={18+t*160} y2={18+t*160}/><text x="36" y={22+t*160} textAnchor="end">{(max-t*span).toFixed(0)}</text></g>)}
 {min<0&&max>0&&<line x1="42" x2="534" y1={y(0)} y2={y(0)} strokeDasharray="4 4"/>}<path d={path} fill="none" stroke="#6ddab1" strokeWidth="1.7"/>
 {sample&&<g><line x1={x(sample[0])} x2={x(sample[0])} y1="18" y2="178" stroke="#dfbd88"/><circle cx={x(sample[0])} cy={y(sample[1])} r="3" fill="#dfbd88"/></g>}
 <text x="42" y="202">{formatAge(oldest)}</text><text x="534" y="202" textAnchor="end">{formatAge(younger)}</text><text x="42" y="12">m</text></svg>
 <p>点击或拖动曲线同步主时间轴；方向键逐采样点浏览。范围外不外推，原始零点不强制归零。</p><p>{series.reference_level}。{series.method}</p></>}
 <div className="coast-state"><strong>海岸线</strong><label>岸线数据来源<select aria-label="岸线数据来源" value={coastSource?.id??''} onChange={e=>onCoastSourceChange(e.target.value)}>{coastSources.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</select></label><label><input type="checkbox" aria-label="古海岸图层" checked={coastEnabled} disabled={!coastAvailable} onChange={e=>onCoastChange(e.target.checked)}/> 显示海岸线与估算（金色）</label><p role="status">{coastStatus}</p>
 {red&&<div aria-label="红海拓扑情景"><p>红海分类是计算情景，不是实际海陆、湖泊、干涸或通行证据。</p>{epoch===26000&&<label>26 ka 模型<select aria-label="26 ka 模型" value={compare26?'global':'spatial'} onChange={e=>onCompare26(e.target.value==='global')}><option value="spatial">空间 RSL 中心情景</option><option value="global">全球先验对照</option></select></label>}{redSelection?.global&&<label>拓扑水位情景<select aria-label="拓扑水位情景" value={redCase} onChange={e=>onRedCase(e.target.value as RedCase)}><option value="central">中心</option><option value="low">较低</option><option value="high">较高</option></select></label>}<p>金线为所选模型的中心海岸线，即使分类显示较低或较高水位。橙色：全球水位敏感性；紫色：仅八邻接连通；蓝色：两种规则均不连通；粉色：紫色与橙色重叠；绿色：蓝色与橙色重叠。透明处不表示确定陆地或海洋。</p><p>分类2/3均在水位阈值以下；不连通不证明干地、湖泊或海峡通行。邻接规则、外部种子、地形和基准不确定，水位上下界不是当地 95% 岸线置信带。</p></div>}
 {(coastSource?.data.epoch_scheme==='sunda-expanded-v1'||coastSource?.data.epoch_scheme==='regional-coast-v1')?<><p className="estimate-warning">探索性模型估算 · 未经独立地质观测验证</p><p>{coastSource?.summary}</p><p>0–26 ka 使用空间相对海平面模型，每 500 年一个时片；27–{Number(coastSource.data.older_bp)/1000} ka 使用全球水位先验基准情景，每 1000 年一个时片。26 ka 模型切换处不插值；两者在该年结果不同。</p><p>{epoch!==null&&epoch<=26000&&!redSelection?.global?'该空间模型未提供可用的空间敏感性范围。':'橙色范围仅表示全球先验上下水位导致的差异，不是当地岸线 95% 置信带；范围按地理格网随视角连续重投影，地形仍为现代参照。'}</p><p>现代 ETOPO 地形按 60 角秒采样，EGM2008 基准是近似，未包含完整的地壳运动、沉积侵蚀和古地形变化。外部边界连通和狭窄海峡仍有不确定性；灰线与底图均为现代，不代表古岸线精度。</p><button className="reader-action" onClick={onCoastLocate}>定位所选估算区域</button>{methodArticle&&<button className="reader-action" onClick={()=>onRead(methodArticle)}>岸线估算方法与引用</button>}<p><a href="https://doi.org/10.25921/fd45-gt74">ETOPO 2022</a> · <a href="https://doi.org/10.21942/uva.20029991.v1">De Groeve 空间 RSL · CC BY 4.0</a> · <a href="https://doi.org/10.5194/cp-12-1079-2016">Spratt &amp; Lisiecki 2016</a></p></>:baseline?<><p className="estimate-warning">探索性基准估算 · 尚未进行局地校准</p><p>{coastSource?.summary}</p>{levels&&<p aria-label="估算水位情景">本时片固定水位：{levels.mean_m} m；较低／较高情景 {levels.lower_m} 至 {levels.upper_m} m。</p>}<p>橙色半透明范围是全球曲线上下水位情景引起的海域差异，尚未包含局地 GIA、地面升降、沉积侵蚀及垂向基准误差；不是当地岸线的 95% 置信带。海洋需与指定外海种子连通，区域裁切仍会影响结果。</p><p>预计算估算固定采用 Spratt 2016 原始均值与上下界；上方曲线选择不改变这组情景。灰线和地形仍为现代。</p><button className="reader-action" onClick={onCoastLocate}>定位所选估算区域</button>{methodArticle&&<button className="reader-action" onClick={()=>onRead(methodArticle)}>岸线估算方法与引用</button>}<a href="https://doi.org/10.25921/fd45-gt74" target="_blank" rel="noreferrer">ETOPO 数值地形与引用</a></>:<><p>灰线为 GSHHG 现代海岸，金线为 De Groeve 等的模型海陆边界。模型覆盖 26,000–0 BP，按最近 500 年时片显示；120 角秒栅格，赤道约 3.7 km。不是遗址级精确岸线，地形底图仍为现代。</p><p>全球曲线与局地相对海平面不同。模型岸线使用 SELEN4／ICE-5G 区域水位重建，不由上方所选全球曲线控制。</p><a href="https://doi.org/10.21942/uva.20029220.v1" target="_blank" rel="noreferrer">De Groeve 等 · 数据与 CC BY 4.0 许可</a></>}
 </div>
 {entity&&<button className="reader-action" onClick={()=>onRead(entity)}>阅读方法与引用 <ArrowUpRight size={14}/></button>}
 </section>
})
