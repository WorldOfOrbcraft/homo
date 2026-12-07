import{useEffect,useState}from'react'
import type{Article,Catalogue,Entity}from'../shared/model'
import{ByteCache,ConditionalResource}from'@dajiaohuang/orbcraft/data/cache'
import{singleFlight}from'@dajiaohuang/orbcraft/data/concurrency'
import{LatestRequest}from'@dajiaohuang/orbcraft'
import{fetchJson}from'@dajiaohuang/orbcraft/data/verified'
export function useCatalogue(retry:number){
 const[data,setData]=useState<Catalogue|null>(null),[error,setError]=useState('')
 // Revalidated with the last accepted ETag; a 304 or a body of the same revision keeps the catalogue object, so consumers compare by identity.
 const[catalogue]=useState(()=>new ConditionalResource<Catalogue>('/api/catalogue?view=index',{init:{cache:'no-store'},equals:(previous,next)=>previous.revision===next.revision,createError:()=>new Error('数据库暂不可用，请重试。'),
  parse:async response=>{const result=await response.json() as Catalogue;if(result.version!==1||!Array.isArray(result.entities)||!Array.isArray(result.categories))throw new Error('资料格式不匹配');return result}}))
 useEffect(()=>{const controller=new AbortController()
  const load=singleFlight(async()=>{try{const{value}=await catalogue.refresh(controller.signal);setData(value);setError('')}catch(e){if(!controller.signal.aborted)setError(e instanceof Error?e.message:'读取失败')}})
  void load();const refresh=()=>{if(document.visibilityState==='visible')void load()},interval=setInterval(refresh,15000);window.addEventListener('focus',refresh)
  return()=>{controller.abort();clearInterval(interval);window.removeEventListener('focus',refresh)}
 },[retry,catalogue])
 return{data,error}
}
// Article bodies keyed by entity id and update time, within about 8 MB of UTF-16 text; a request for an article already loading joins it.
const articles=new ByteCache<Article>(8_000_000,article=>JSON.stringify(article).length*2),articleKey=(id:string,updatedAt?:string)=>({resource:id,version:updatedAt??'',part:''})
export function useArticle(entity:Entity|null,enabled:boolean){
 const id=entity?.id,updatedAt=entity?.updatedAt,key=entity?entity.id+':'+entity.updatedAt:'',cached=id?articles.peek(articleKey(id,updatedAt)):undefined
 const[state,setState]=useState<{key:string;article?:Article;error?:string}>({key:''}),[request]=useState(()=>new LatestRequest<Article>())
 useEffect(()=>{if(!id||!enabled)return;const cacheKey=articleKey(id,updatedAt);if(articles.has(cacheKey))return;void request.run(signal=>articles.get(cacheKey,signal=>fetchJson<Article>('/api/entity?id='+encodeURIComponent(id),{signal,init:{cache:'no-store'},maximumBytes:8_000_000,createError:()=>new Error('正文暂不可用，请重新打开重试。')}),{signal}),article=>setState({key,article})).catch(e=>setState(previous=>({key,error:e.message,article:previous.article?.entity.id===id?previous.article:undefined})));return()=>request.cancel()},[request,key,enabled,id,updatedAt])
 const fresh=cached??(state.key===key&&!state.error?state.article:undefined)
 const article=fresh??(state.article?.entity.id===id?state.article:undefined)
 return{article,loading:enabled&&!!entity&&!fresh&&!(state.key===key&&state.error),error:state.key===key?state.error:undefined}
}

