import type React from'react'
import{memo,useCallback,useEffect,useLayoutEffect,useMemo,useRef,useState,type RefObject}from'react'
import{ArrowUpRight,Search,X}from'lucide-react'
import type{Category,Entity}from'../shared/model'
import{formatAge}from'../shared/time'
import{lowerBound}from'@dajiaohuang/orbcraft/data/shards'
import{frameCoalesce}from'@dajiaohuang/orbcraft/data/concurrency'
import{StateMessage}from'@dajiaohuang/orbcraft/react/ui'
interface Props{open:boolean;entities:Entity[];groups:Category[];selected:string|null;focus:boolean;query:string;error:string;loading:boolean;searchRef:RefObject<HTMLInputElement|null>;onQuery:(value:string)=>void;onFocus:(value:boolean)=>void;onSelect:(entity:Entity)=>void;onClose:()=>void;onRetry:()=>void}
const Card=memo(function Card({entity,category,selected,onSelect,measure}:{entity:Entity;category?:Category;selected:boolean;onSelect:Props['onSelect'];measure:(id:string,node:HTMLDivElement)=>()=>void}){
 const ref=useRef<HTMLDivElement>(null)
 useLayoutEffect(()=>measure(entity.id,ref.current!),[entity.id,measure])
 return <div ref={ref} className="virtual-card"><button className={`entity-card ${selected?'selected':''}`} onClick={()=>onSelect(entity)}><div className="card-type"><i style={{background:category?.color??'#6ddab1'}}/>{category?.label}<ArrowUpRight size={14}/></div><h2>{entity.name}</h2>{entity.scientificName&&<span className="latin">{entity.scientificName}</span>}<p>{entity.summary}</p><span className="card-age">{formatAge(entity.older)} — {formatAge(entity.younger)}</span></button></div>
})
export const CataloguePanel=memo(function CataloguePanel(p:Props){
 const container=useRef<HTMLDivElement>(null),pendingHeights=useRef(new Map<string,number>()),[heights,setHeights]=useState(new Map<string,number>())
 // Card heights measured during a frame are applied together on the next one.
 const[publishHeights]=useState(()=>frameCoalesce(()=>setHeights(new Map(pendingHeights.current)))),[viewport,setViewport]=useState({top:0,height:600})
 const categories=useMemo(()=>new Map(p.groups.flatMap(g=>g.kinds.map(kind=>[kind,g] as const))),[p.groups])
 const offsets=useMemo(()=>{const values=[0];for(const e of p.entities)values.push(values.at(-1)!+(heights.get(e.id)??210));return values},[p.entities,heights])
 const measure=useCallback((id:string,node:HTMLDivElement)=>{const observer=new ResizeObserver(([entry])=>{const height=entry.borderBoxSize?.[0]?.blockSize??entry.target.getBoundingClientRect().height;if(height>0&&Math.abs((pendingHeights.current.get(id)??0)-height)>.5){pendingHeights.current.set(id,height);publishHeights()}});observer.observe(node);return()=>observer.disconnect()},[publishHeights])
 useEffect(()=>{const node=container.current!;const update=()=>{setViewport(previous=>{const next={top:node.scrollTop,height:node.clientHeight};return previous.top===next.top&&previous.height===next.height?previous:next})};const scroll=frameCoalesce(update);const observer=new ResizeObserver(scroll);observer.observe(node);node.addEventListener('scroll',scroll,{passive:true});update();return()=>{observer.disconnect();node.removeEventListener('scroll',scroll);scroll.cancel();publishHeights.cancel()}},[publishHeights])
 useLayoutEffect(()=>{if(container.current){container.current.scrollTop=0;setViewport(v=>({...v,top:0}))}},[p.query,p.focus])
 // offsets are ascending card tops (plus the total height): render from the first card reaching the viewport top through the last starting above its bottom, with five cards of overscan.
 const first=Math.min(p.entities.length,lowerBound(offsets,viewport.top)),last=Math.min(p.entities.length,lowerBound(offsets,viewport.top+viewport.height))
 const start=Math.max(0,first-5),end=Math.min(p.entities.length,last+5)
 // Up and down arrows move between result cards; up from the first returns to the search box.
 const moveFocus=(e:React.KeyboardEvent<HTMLDivElement>)=>{
  if(e.key!=='ArrowDown'&&e.key!=='ArrowUp')return
  const cards=[...container.current?.querySelectorAll<HTMLButtonElement>('.entity-card')??[]],index=cards.indexOf(document.activeElement as HTMLButtonElement)
  if(index<0)return
  e.preventDefault()
  const next=cards[index+(e.key==='ArrowDown'?1:-1)]
  if(next){next.focus();next.scrollIntoView({block:'nearest'})}else if(e.key==='ArrowUp')p.searchRef.current?.focus()
 }
 return <aside className="catalogue floating-panel" hidden={!p.open} aria-label="资料目录"><header className="panel-header"><div><span className="eyebrow">EXPLORE THE ATLAS</span><h1>从一份材料开始</h1></div><button aria-label="关闭资料目录" onClick={p.onClose}><X size={17}/></button></header><label className="search"><Search size={16}/><input ref={p.searchRef} aria-label="搜索名称或地区" value={p.query} placeholder="物种、地区、材料…" onChange={e=>p.onQuery(e.target.value)} onKeyDown={e=>{if(e.key==='ArrowDown'){const card=container.current?.querySelector<HTMLButtonElement>('.entity-card');if(card){e.preventDefault();card.focus()}}}}/><kbd>/</kbd></label><div className="catalogue-filters"><label><input type="checkbox" checked={p.focus} onChange={e=>p.onFocus(e.target.checked)}/>仅看当前年代</label><span role="status" aria-live="polite">{p.query.trim()?`搜索到 ${p.entities.length} 条资料`:`${p.entities.length} 条资料`}</span></div><div ref={container} className="catalogue-scroll" onKeyDown={moveFocus}>{p.error?<StateMessage kind="error" action={<button onClick={p.onRetry}>重新加载</button>}>{p.error}</StateMessage>:p.loading?<StateMessage kind="loading">正在读取资料…</StateMessage>:!p.entities.length?<StateMessage kind="empty">此筛选暂无资料。可调整年代、关键词或图层。</StateMessage>:<div className="virtual-catalogue" style={{height:offsets.at(-1)}}>{p.entities.slice(start,end).map((e,i)=><div key={e.id} className="virtual-position" style={{transform:`translateY(${offsets[start+i]}px)`}}><Card entity={e} category={categories.get(e.kind)} selected={p.selected===e.id} onSelect={p.onSelect} measure={measure}/></div>)}</div>}</div><footer>材料与解释均可回到来源</footer></aside>
})
