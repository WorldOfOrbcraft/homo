import{useEffect,useState}from'react'
import type{Article,Catalogue,Entity}from'../shared/model'
import{ByteCache}from'@dajiaohuang/orbcraft/data/cache'
import{LatestRequest}from'@dajiaohuang/orbcraft'
import{loadIndex,readArticle,edition}from'./reading'
export function useCatalogue(retry:number){
 const[data,setData]=useState<Catalogue|null>(null),[error,setError]=useState('')
 useEffect(()=>{
  const controller=new AbortController()
  void loadIndex(controller.signal).then(value=>{
   if(!controller.signal.aborted){setData(value);setError('')}
  }).catch(()=>{if(!controller.signal.aborted)setError('静态目录暂不可用，请重试。')})
  return()=>controller.abort()
 },[retry])
 // The first rendered catalogue is marked for scripts/perf/measure.mjs (the time the map and list can use it).
 useEffect(()=>{if(data&&!performance.getEntriesByName('homo:catalogue').length)performance.mark('homo:catalogue')},[data])
 return{data,error,source:edition}
}
// Article bodies keyed by entity id and update time, within about 8 MB of UTF-16 text; a request for an article already loading joins it.
const articles=new ByteCache<Article>(8_000_000,article=>JSON.stringify(article).length*2),articleKey=(id:string,updatedAt?:string)=>({resource:id,version:updatedAt??'',part:''})
export function useArticle(entity:Entity|null,enabled:boolean){
 const id=entity?.id,updatedAt=entity?.updatedAt,key=entity?entity.id+':'+entity.updatedAt:'',cached=id?articles.peek(articleKey(id,updatedAt)):undefined
 const[state,setState]=useState<{key:string;article?:Article;error?:string}>({key:''}),[request]=useState(()=>new LatestRequest<Article>())
 useEffect(()=>{if(!id||!enabled)return;const cacheKey=articleKey(id,updatedAt);if(articles.has(cacheKey))return;void request.run(signal=>articles.get(cacheKey,signal=>readArticle(id,signal),{signal}),article=>setState({key,article})).catch(e=>setState(previous=>({key,error:e.message,article:previous.article?.entity.id===id?previous.article:undefined})));return()=>request.cancel()},[request,key,enabled,id,updatedAt])
 const fresh=cached??(state.key===key&&!state.error?state.article:undefined)
 const article=fresh??(state.article?.entity.id===id?state.article:undefined)
 return{article,loading:enabled&&!!entity&&!fresh&&!(state.key===key&&state.error),error:state.key===key?state.error:undefined}
}
