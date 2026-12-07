import{useMemo,useState}from'react'
import type{EnvironmentalSeries}from'../shared/model'
import{prepareSeries}from'../shared/series'
import{formatAge}from'../shared/time'
import{lowerBound}from'@dajiaohuang/orbcraft/data/shards'
export function SeriesChart({series}:{series:EnvironmentalSeries}){
 const[recent,setRecent]=useState(false),[selected,setSelected]=useState<number|null>(null)
 const layout=useMemo(()=>prepareSeries(series.points,recent),[series,recent])
 const{points,min,max,span,oldest,younger:youngest,path}=layout
 if(points.length<2)return null
 const x=(age:number)=>42+(oldest-age)/(oldest-youngest||1)*492,y=(value:number)=>18+(max-value)/span*160
 const active=points[Math.min(points.length-1,Math.max(0,selected??0))]
 return <figure className="series-chart"><figcaption><strong>{series.name}</strong><label>范围 <select value={recent?'recent':'all'} onChange={e=>{setRecent(e.target.value==='recent');setSelected(null)}}><option value="all">完整序列</option><option value="recent">最近 15 万年</option></select></label></figcaption>
 <svg viewBox="0 0 560 218" role="slider" tabIndex={0} aria-label={`${series.name}，浏览数据点`} aria-valuemin={youngest} aria-valuemax={oldest} aria-valuenow={active[0]} aria-valuetext={`${formatAge(active[0])}：${active[1]} ${series.unit}`}
 onKeyDown={e=>{if(e.key==='ArrowRight'||e.key==='ArrowLeft'){e.preventDefault();setSelected(Math.max(0,Math.min(points.length-1,(selected??0)+(e.key==='ArrowRight'?1:-1))))}}}
 onPointerMove={e=>{const bounds=e.currentTarget.getBoundingClientRect(),age=oldest-Math.max(0,Math.min(1,(560*(e.clientX-bounds.left)/bounds.width-42)/492))*(oldest-youngest);setSelected(Math.min(points.length-1,lowerBound(points,-age,point=>-point[0])))}}>
 {[0,.5,1].map(t=><g key={t}><line x1="42" x2="534" y1={18+t*160} y2={18+t*160} stroke="#2a4248"/><text x="38" y={22+t*160} textAnchor="end">{(max-t*span).toFixed(0)}</text></g>)}
 {min<0&&max>0&&<line x1="42" x2="534" y1={y(0)} y2={y(0)} stroke="#718f95" strokeDasharray="4 4"/>}
 <path d={path} fill="none" stroke="#6ddab1" strokeWidth="1.4"/>
 <line x1={x(active[0])} x2={x(active[0])} y1="18" y2="178" stroke="#dfbd88"/><circle cx={x(active[0])} cy={y(active[1])} r="3" fill="#dfbd88"/>
 <text x="42" y="202">{formatAge(oldest)}</text><text x="534" y="202" textAnchor="end">{formatAge(youngest)}</text><text x="42" y="12">{series.unit}</text></svg>
 <output>{formatAge(active[0])} · {active[1]} {series.unit}</output><p className="muted">{series.points.length.toLocaleString()} 个原始采样点；图形保留分组极值，读数使用原始点。{series.reference_level}。{series.method}</p></figure>
}
