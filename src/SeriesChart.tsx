import{useMemo,useState}from'react'
import type{EnvironmentalSeries}from'../shared/model'
import{formatAge}from'../shared/time'
export function SeriesChart({series}:{series:EnvironmentalSeries}){
 const[recent,setRecent]=useState(false),[selected,setSelected]=useState<number|null>(null)
 const points=useMemo(()=>series.points.filter(p=>p.every(Number.isFinite)&&(!recent||p[0]<=150000)).sort((a,b)=>b[0]-a[0]),[series,recent])
 if(points.length<2)return null
 const oldest=points[0][0],youngest=points.at(-1)![0],min=Math.min(...points.map(p=>p[1])),max=Math.max(...points.map(p=>p[1])),span=max-min||1
 const x=(age:number)=>42+(oldest-age)/(oldest-youngest||1)*492,y=(value:number)=>18+(max-value)/span*160
 // Retain each bucket's extrema so display reduction preserves short peaks.
 const visible:[number,number][]=[]
 for(let i=0;i<points.length;i+=Math.max(1,Math.ceil(points.length/500))){const bucket=points.slice(i,i+Math.max(1,Math.ceil(points.length/500)));const lo=bucket.reduce((a,b)=>a[1]<b[1]?a:b),hi=bucket.reduce((a,b)=>a[1]>b[1]?a:b);visible.push(...[lo,hi].sort((a,b)=>b[0]-a[0]))}
 const active=points[Math.min(points.length-1,Math.max(0,selected??0))]
 return <figure className="series-chart"><figcaption><strong>{series.name}</strong><label>范围 <select value={recent?'recent':'all'} onChange={e=>{setRecent(e.target.value==='recent');setSelected(null)}}><option value="all">完整序列</option><option value="recent">最近 15 万年</option></select></label></figcaption>
 <svg viewBox="0 0 560 218" role="slider" tabIndex={0} aria-label={`${series.name}，浏览数据点`} aria-valuemin={youngest} aria-valuemax={oldest} aria-valuenow={active[0]} aria-valuetext={`${formatAge(active[0])}：${active[1]} ${series.unit}`}
 onKeyDown={e=>{if(e.key==='ArrowRight'||e.key==='ArrowLeft'){e.preventDefault();setSelected(Math.max(0,Math.min(points.length-1,(selected??0)+(e.key==='ArrowRight'?1:-1))))}}}
 onPointerMove={e=>{const bounds=e.currentTarget.getBoundingClientRect(),age=oldest-Math.max(0,Math.min(1,(560*(e.clientX-bounds.left)/bounds.width-42)/492))*(oldest-youngest);let lo=0,hi=points.length-1;while(lo<hi){const mid=Math.floor((lo+hi)/2);if(points[mid][0]>age)lo=mid+1;else hi=mid}setSelected(lo)}}>
 {[0,.5,1].map(t=><g key={t}><line x1="42" x2="534" y1={18+t*160} y2={18+t*160} stroke="#2a4248"/><text x="38" y={22+t*160} textAnchor="end">{(max-t*span).toFixed(0)}</text></g>)}
 {min<0&&max>0&&<line x1="42" x2="534" y1={y(0)} y2={y(0)} stroke="#718f95" strokeDasharray="4 4"/>}
 <path d={visible.map((p,i)=>`${i?'L':'M'}${x(p[0]).toFixed(2)},${y(p[1]).toFixed(2)}`).join(' ')} fill="none" stroke="#6ddab1" strokeWidth="1.4"/>
 <line x1={x(active[0])} x2={x(active[0])} y1="18" y2="178" stroke="#dfbd88"/><circle cx={x(active[0])} cy={y(active[1])} r="3" fill="#dfbd88"/>
 <text x="42" y="202">{formatAge(oldest)}</text><text x="534" y="202" textAnchor="end">{formatAge(youngest)}</text><text x="42" y="12">{series.unit}</text></svg>
 <output>{formatAge(active[0])} · {active[1]} {series.unit}</output><p className="muted">{series.points.length.toLocaleString()} 个原始采样点；图形保留分组极值，读数使用原始点。{series.reference_level}。{series.method}</p></figure>
}
