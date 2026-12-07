import {useEffect,useMemo,useRef,useState} from 'react'
import {X} from 'lucide-react'
import {indexLineage,lineageDescendants,lineageGraphScene,type LineageTree} from '@dajiaohuang/orbcraft/content'
import {graphViewport} from '@dajiaohuang/orbcraft/graph'
import {useEvent} from './useEvent'
import type {Entity,Relation} from '../shared/model'
import {containsAge,formatAge} from '../shared/time'
import './LineagePanel.css'

interface Props {
  trees: LineageTree[]; entities: Entity[]; relations: Relation[]; selected: string|null; age: number;
  onSelect: (entity:Entity)=>void; onLocate: (entity:Entity)=>void; onClose: ()=>void;
}

export function LineagePanel({trees,entities,relations,selected,age,onSelect,onLocate,onClose}:Props){
  const linked=relations.find(relation=>relation.from===selected)?.to??selected
  const linkedTree=trees.find(tree=>tree.nodes.some(node=>node.id===linked))
  const [treeId,setTreeId]=useState<string>()
  const tree=trees.find(item=>item.id===(treeId??linkedTree?.id))??trees[0]
  const byId=useMemo(()=>new Map(entities.map(entity=>[entity.id,entity])),[entities])

  return <aside className="lineage-panel floating-panel" aria-label="单倍群谱系">
    <header><h2>单倍群谱系</h2><button aria-label="关闭谱系" onClick={onClose}><X size={16}/></button></header>
    {trees.length>1&&<label>来源树 <select value={tree?.id} onChange={event=>setTreeId(event.target.value)}>
      {trees.map(item=><option key={item.id} value={item.id}>{item.title.zh} · {item.version}</option>)}
    </select></label>}
    {tree?<TreeBody key={tree.id} tree={tree} linked={linked??null} relations={relations} entities={byId} age={age} onSelect={onSelect} onLocate={onLocate}/>:
      <p role="status">当前没有可展示的谱系资料。</p>}
  </aside>
}

type TreeProps = Pick<Props,'relations'|'age'|'onSelect'|'onLocate'>&{tree:LineageTree;linked:string|null;entities:Map<string,Entity>}

function TreeBody({tree,linked,relations,entities,age,onSelect,onLocate}:TreeProps){
  const [picked,setPicked]=useState<{linked:string|null;id:string}>()
  const index=useMemo(()=>indexLineage(tree),[tree])
  const layout=useMemo(()=>lineageGraphScene(tree),[tree])
  const nodeId=(picked?.linked===linked?picked?.id:linked)??index.roots[0].id
  const node=index.byId.get(nodeId)??index.roots[0]
  const nodeEntity=entities.get(node.id)
  const canvas=useRef<HTMLCanvasElement>(null)
  const [viewport,setViewport]=useState<Awaited<ReturnType<typeof graphViewport>>>()
  const [failed,setFailed]=useState(false)
  const pick=useEvent((id:number)=>{if(layout.ids[id])setPicked({linked,id:layout.ids[id]})})
  const related=new Set([node.id,...lineageDescendants(index,node.id).map(item=>item.id)])
  const samples=relations.filter(relation=>related.has(relation.to))

  useEffect(()=>{
    if(!canvas.current)return
    let cancelled=false
    let initialized:Awaited<ReturnType<typeof graphViewport>>|undefined
    void graphViewport(canvas.current,pick,{nodeRadius:6}).then(view=>{
      if(cancelled){view.dispose();return}
      initialized=view
      view.setScene(layout.scene)
      view.fit()
      setViewport(view)
    }).catch(()=>{if(!cancelled)setFailed(true)})
    return()=>{cancelled=true;initialized?.dispose()}
  },[layout,pick])
  useEffect(()=>{
    const id=layout.ids.indexOf(node.id)
    if(id>=0)viewport?.focus(id)
  },[layout,node.id,viewport])

  return <>
    <p>{tree.version}。连线表示所列单倍群之间的亲缘关系；样本列表保留各自的文献归属。</p>
    <canvas hidden={failed} ref={canvas} aria-label="单倍群树，可用方向键平移，使用下方按钮选择节点"/>
    {failed&&<p role="status">谱系画布暂不可用，可以使用下方节点按钮。</p>}
    <div className="lineage-nodes" aria-label="选择单倍群">{tree.nodes.map(item=><button key={item.id} aria-pressed={item.id===node.id} onClick={()=>setPicked({linked,id:item.id})}>{item.label}</button>)}</div>
    {node.age&&<p>{node.ageKind==='tmrca'?'共同祖先估计':'形成时间估计'} · {formatAge(node.age.older)} 至 {formatAge(node.age.younger)} · 分子钟{containsAge(node.age,age)?' · 当前游标在该区间内':''}</p>}
    {nodeEntity&&<button onClick={()=>onSelect(nodeEntity)}>阅读所选节点</button>}
    <h3>关联古 DNA 样本</h3>
    {samples.length?<ul>{samples.map(relation=>{
      const sample=entities.get(relation.from)
      return sample&&<li key={relation.id}>
        <span>{sample.name} · {index.byId.get(relation.to)?.label}</span>
        <small>{relation.explanation}</small>
        {sample.places.length>0?<button onClick={()=>onLocate(sample)}>在地图查看</button>:<button onClick={()=>onSelect(sample)}>阅读样本</button>}
      </li>
    })}</ul>:<p>此分支暂无已关联的样本。</p>}
  </>
}
