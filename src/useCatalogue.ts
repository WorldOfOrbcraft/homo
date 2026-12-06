import{useEffect,useRef,useState}from'react'
import type{Article,Catalogue,Entity}from'../shared/model'
import{ByteCache}from'@dajiaohuang/orbcraft/data/cache'
import{singleFlight}from'@dajiaohuang/orbcraft/data/concurrency'
export function useCatalogue(retry:number){
 const[data,setData]=useState<Catalogue|null>(null),[error,setError]=useState(''),tag=useRef('')
 useEffect(()=>{const controller=new AbortController()
  const load=singleFlight(async()=>{try{const response=await fetch('/api/catalogue?view=index',{signal:controller.signal,cache:'no-store',headers:tag.current?{'If-None-Match':tag.current}:{}});if(response.status===304){setError('');return}if(!response.ok)throw new Error('数据库暂不可用，请重试。');const result=await response.json() as Catalogue;if(result.version!==1||!Array.isArray(result.entities)||!Array.isArray(result.categories))throw new Error('资料格式不匹配');tag.current=response.headers.get('etag')??'';setData(previous=>previous?.revision===result.revision?previous:result);setError('')}catch(e){if(!controller.signal.aborted)setError(e instanceof Error?e.message:'读取失败')}})
  void load();const refresh=()=>{if(document.visibilityState==='visible')void load()},interval=setInterval(refresh,15000);window.addEventListener('focus',refresh)
  return()=>{controller.abort();clearInterval(interval);window.removeEventListener('focus',refresh)}
 },[retry])
 return{data,error}
}
// Article bodies keyed by entity id and update time, within about 8 MB of UTF-16 text; a request for an article already loading joins it.
const articles=new ByteCache<Article>(8_000_000,article=>JSON.stringify(article).length*2),articleKey=(key:string)=>({resource:key,version:'',part:''})
export function useArticle(entity:Entity|null,enabled:boolean){
 const id=entity?.id,key=entity?entity.id+':'+entity.updatedAt:'',cached=key?articles.peek(articleKey(key)):undefined
 const[state,setState]=useState<{key:string;article?:Article;error?:string}>({key:''})
 useEffect(()=>{if(!id||!enabled||articles.has(articleKey(key)))return;const controller=new AbortController();void articles.get(articleKey(key),async signal=>{const response=await fetch('/api/entity?id='+encodeURIComponent(id),{signal,cache:'no-store'});if(!response.ok)throw new Error('正文暂不可用，请重新打开重试。');return await response.json() as Article},{signal:controller.signal}).then(article=>{if(controller.signal.aborted)return;setState({key,article})}).catch(e=>{if(!controller.signal.aborted)setState(previous=>({key,error:e.message,article:previous.article?.entity.id===id?previous.article:undefined}))});return()=>controller.abort()},[key,enabled,id])
 const fresh=cached??(state.key===key&&!state.error?state.article:undefined)
 const article=fresh??(state.article?.entity.id===id?state.article:undefined)
 return{article,loading:enabled&&!!entity&&!fresh&&!(state.key===key&&state.error),error:state.key===key?state.error:undefined}
}

