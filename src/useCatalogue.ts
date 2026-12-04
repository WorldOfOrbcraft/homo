import{useEffect,useRef,useState}from'react'
import type{Article,Catalogue,Entity}from'../shared/model'
export function useCatalogue(retry:number){
 const[data,setData]=useState<Catalogue|null>(null),[error,setError]=useState(''),tag=useRef('')
 useEffect(()=>{const controller=new AbortController();let loading=false
  async function load(){if(loading)return;loading=true;try{const response=await fetch('/api/catalogue?view=index',{signal:controller.signal,cache:'no-store',headers:tag.current?{'If-None-Match':tag.current}:{}});if(response.status===304){setError('');return}if(!response.ok)throw new Error('数据库暂不可用，请重试。');const result=await response.json() as Catalogue;if(result.version!==1||!Array.isArray(result.entities)||!Array.isArray(result.categories))throw new Error('资料格式不匹配');tag.current=response.headers.get('etag')??'';setData(previous=>previous?.revision===result.revision?previous:result);setError('')}catch(e){if(!controller.signal.aborted)setError(e instanceof Error?e.message:'读取失败')}finally{loading=false}}
  void load();const refresh=()=>{if(document.visibilityState==='visible')void load()},interval=setInterval(refresh,15000);window.addEventListener('focus',refresh)
  return()=>{controller.abort();clearInterval(interval);window.removeEventListener('focus',refresh)}
 },[retry])
 return{data,error}
}
const articles=new Map<string,{article:Article;bytes:number}>();let cacheBytes=0
function remember(key:string,article:Article){const bytes=JSON.stringify(article).length*2;const old=articles.get(key);if(old)cacheBytes-=old.bytes;articles.delete(key);articles.set(key,{article,bytes});cacheBytes+=bytes;while(cacheBytes>8_000_000&&articles.size>1){const first=articles.keys().next().value!;cacheBytes-=articles.get(first)!.bytes;articles.delete(first)}}
export function useArticle(entity:Entity|null,enabled:boolean){
 const id=entity?.id,key=entity?entity.id+':'+entity.updatedAt:'',cached=articles.get(key)?.article
 const[state,setState]=useState<{key:string;article?:Article;error?:string}>({key:''})
 useEffect(()=>{if(!id||!enabled||articles.has(key))return;const controller=new AbortController();void fetch('/api/entity?id='+encodeURIComponent(id),{signal:controller.signal,cache:'no-store'}).then(async response=>{if(!response.ok)throw new Error('正文暂不可用，请重新打开重试。');return await response.json() as Article}).then(article=>{if(controller.signal.aborted)return;remember(key,article);setState({key,article})}).catch(e=>{if(!controller.signal.aborted)setState(previous=>({key,error:e.message,article:previous.article?.entity.id===id?previous.article:undefined}))});return()=>controller.abort()},[key,enabled,id])
 const fresh=cached??(state.key===key&&!state.error?state.article:undefined)
 const article=fresh??(state.article?.entity.id===id?state.article:undefined)
 return{article,loading:enabled&&!!entity&&!fresh&&!(state.key===key&&state.error),error:state.key===key?state.error:undefined}
}

