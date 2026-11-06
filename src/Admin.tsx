import { useEffect, useState } from 'react'
import type { Catalogue, Category } from '../shared/model'
import './Admin.css'
const kindLabels={taxon:'物种与类群',environment:'环境',migration:'迁徙',population:'人群',culture:'考古文化',site:'遗址与材料',language:'语言',ethnicity:'历史族群'}
export default function Admin(){
  const [document,setDocument]=useState<Catalogue|null>(null)
  const [categories,setCategories]=useState<Category[]>([])
  const [content,setContent]=useState('')
  const [token,setToken]=useState('')
  const [message,setMessage]=useState('正在读取数据库…')
  const [busy,setBusy]=useState(false)
  async function load(){
    try{
      const response=await fetch('/api/catalogue',{cache:'no-store'})
      if(!response.ok)throw new Error('读取失败，请稍后重试')
      const data=await response.json() as Catalogue
      setDocument(data);setCategories(data.categories)
      setContent(JSON.stringify({version:data.version,timeBasis:data.timeBasis,sources:data.sources,entities:data.entities,relations:data.relations},null,2))
      setMessage('已载入。保存后直接更新数据库，前台会自动读取。')
    }catch(e){setMessage(e instanceof Error?e.message:'读取失败')}finally{setBusy(false)}
  }
  useEffect(()=>{const timer=window.setTimeout(()=>void load(),0);return()=>clearTimeout(timer)},[])
  function categoryChange(id:string,patch:Partial<Category>){setCategories(items=>items.map(c=>c.id===id?{...c,...patch}:c))}
  async function save(){
    if(!document||busy)return
    setBusy(true)
    try{
      const parsed=JSON.parse(content)
      const response=await fetch('/api/catalogue',{method:'PUT',headers:{'Content-Type':'application/json','Authorization':`Bearer ${token}`,'If-Match':String(document.revision)},body:JSON.stringify({...parsed,categories})})
      const result=await response.json()
      if(!response.ok)throw new Error(result.error??'保存失败')
      setDocument({...document,revision:result.revision,updatedAt:result.updatedAt})
      setMessage('保存成功。无需重新部署；前台最多 15 秒后更新，也可以立即刷新。')
    }catch(e){setMessage(e instanceof Error?e.message:'保存失败')}finally{setBusy(false)}
  }
  return <main className="admin"><header><a href="/">homo ↗ 返回图谱</a><span>分类与内容管理</span></header><h1>直接更新资料库</h1><p>分类名称、颜色、顺序、类型归属和科学内容都保存在数据库中。管理密钥仅在本页内存使用，不写入网址或浏览器存储。</p>
    <label className="token-label">管理密钥<input type="password" autoComplete="off" aria-label="管理密钥" value={token} onChange={e=>setToken(e.target.value)} placeholder="输入服务端 ADMIN_TOKEN"/></label>
    <div className="admin-status" role="status">{message}</div>
    {document&&<><section><h2>分类</h2><p>对象类型需要完整且唯一地分配到分类；修改归属不会把物种变成人群或文化。</p>
      {categories.map((c,index)=><div className="category-editor" key={c.id}><label>名称<input aria-label={`分类名称 ${c.id}`} value={c.label} onChange={e=>categoryChange(c.id,{label:e.target.value})}/></label><label>颜色<input aria-label={`分类颜色 ${c.id}`} type="color" value={c.color} onChange={e=>categoryChange(c.id,{color:e.target.value})}/></label><button disabled={index===0} onClick={()=>setCategories(items=>{const copy=[...items];[copy[index-1],copy[index]]=[copy[index],copy[index-1]];return copy})}>上移</button><button disabled={categories.some(other=>other.id===c.id&&other.kinds.length>0)} onClick={()=>setCategories(items=>items.filter(item=>item.id!==c.id))}>删除空分类</button></div>)}
      <button onClick={()=>setCategories(items=>[...items,{id:`category-${Date.now()}`,label:'新分类',color:'#b4cb9b',kinds:[]}])}>添加分类</button>
      <div className="kind-assignments">{Object.entries(kindLabels).map(([kind,label])=><label key={kind}>{label}<select aria-label={`${label}归属`} value={categories.find(c=>c.kinds.includes(kind as never))?.id??''} onChange={e=>setCategories(items=>items.map(c=>({...c,kinds:c.id===e.target.value?[...c.kinds.filter(k=>k!==kind),kind as Category['kinds'][number]]:c.kinds.filter(k=>k!==kind)})))}>{categories.map(c=><option key={c.id} value={c.id}>{c.label}</option>)}</select></label>)}</div></section>
      <section><h2>科学内容与来源</h2><p>编辑完整 JSON，可新增、修改或删除条目及来源。每个断言与地点须保留有效来源；错误年代、重复身份或悬空引用会拒绝保存。保存前先保留自己的编辑副本。</p><textarea aria-label="科学内容 JSON" spellCheck={false} value={content} onChange={e=>setContent(e.target.value)}/></section>
      <div className="admin-actions"><button className="save" disabled={busy||!token} onClick={()=>void save()}>{busy?'处理中…':'保存到数据库'}</button><button disabled={busy} onClick={()=>{if(window.confirm('重新载入会放弃当前未保存的编辑，继续？')){setBusy(true);void load()}}}>重新载入</button><small>最后更新：{new Date(document.updatedAt).toLocaleString('zh-CN')}</small></div>
    </>}
  </main>
}
