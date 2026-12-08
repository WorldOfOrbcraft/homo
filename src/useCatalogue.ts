import{useEffect,useState}from'react'
import type{Article,Catalogue,Entity}from'../shared/model'
import{ByteCache,ConditionalResource}from'@dajiaohuang/orbcraft/data/cache'
import{poll}from'@dajiaohuang/orbcraft/data/concurrency'
import{LatestRequest}from'@dajiaohuang/orbcraft'
import{fetchJson}from'@dajiaohuang/orbcraft/data/verified'
// Where the last catalogue answer came from: the live database (through the CDN), or a labelled stand-in while it is unavailable.
export type DataSource={kind:'live'}|{kind:'last-good'|'snapshot';generated?:string}
const sourceOf=(response:Response):DataSource=>{const kind=response.headers.get('X-Homo-Data-Source');return kind==='snapshot'||kind==='last-good'?{kind,generated:response.headers.get('X-Homo-Snapshot-Generated')??undefined}:{kind:'live'}}
// Revalidation interval. Reads are answered by the CDN (fresh for 6 hours), so a shorter poll only adds requests.
const CATALOGUE_POLL_MS=600_000
const INDEX_URL='/api/catalogue?view=index'
// The index is requested when the application code is evaluated, before React renders, rather than from the effect after the
// first render: the first-screen files have all arrived by then, so the request takes no bandwidth from them. The first
// refresh uses this response; later ones (and a conditional one) fetch as usual.
let early:Promise<Response>|null=typeof fetch==='function'?fetch(INDEX_URL):null
early?.catch(()=>{})
const fetchIndex:typeof fetch=(input,init)=>{const response=early;early=null;return response&&!new Headers(init?.headers).has('If-None-Match')?response:fetch(input,init)}
export function useCatalogue(retry:number){
 const[data,setData]=useState<Catalogue|null>(null),[error,setError]=useState(''),[source,setSource]=useState<DataSource>({kind:'live'})
 // Revalidated with the last accepted ETag; a 304 or a body of the same revision keeps the catalogue object, so consumers compare by identity.
 const[catalogue]=useState(()=>new ConditionalResource<Catalogue>(INDEX_URL,{fetch:fetchIndex,equals:(previous,next)=>previous.revision===next.revision,createError:()=>new Error('数据库暂不可用，请重试。'),
  parse:async response=>{setSource(sourceOf(response));const result=await response.json() as Catalogue;if(result.version!==1||!Array.isArray(result.entities)||!Array.isArray(result.categories))throw new Error('资料格式不匹配');return result}}))
 // Polled every 10 minutes while the page is visible, and at once on window focus or when the page becomes visible again; overlapping runs join.
 useEffect(()=>{
  const poller=poll(async signal=>{const{value}=await catalogue.refresh(signal);setData(value);setError('')},CATALOGUE_POLL_MS,{whenVisible:true,refreshOn:[[window,'focus']],onError:e=>setError(e instanceof Error?e.message:'读取失败')})
  return()=>poller.stop()
 },[retry,catalogue])
 // The first rendered catalogue is marked for scripts/perf/measure.mjs (the time the map and list can use it).
 useEffect(()=>{if(data&&!performance.getEntriesByName('homo:catalogue').length)performance.mark('homo:catalogue')},[data])
 return{data,error,source}
}
// Article bodies keyed by entity id and update time, within about 8 MB of UTF-16 text; a request for an article already loading joins it.
const articles=new ByteCache<Article>(8_000_000,article=>JSON.stringify(article).length*2),articleKey=(id:string,updatedAt?:string)=>({resource:id,version:updatedAt??'',part:''})
export function useArticle(entity:Entity|null,enabled:boolean){
 const id=entity?.id,updatedAt=entity?.updatedAt,key=entity?entity.id+':'+entity.updatedAt:'',cached=id?articles.peek(articleKey(id,updatedAt)):undefined
 const[state,setState]=useState<{key:string;article?:Article;error?:string}>({key:''}),[request]=useState(()=>new LatestRequest<Article>())
 useEffect(()=>{if(!id||!enabled)return;const cacheKey=articleKey(id,updatedAt);if(articles.has(cacheKey))return;void request.run(signal=>articles.get(cacheKey,signal=>fetchJson<Article>('/api/entity?id='+encodeURIComponent(id)+(updatedAt?'&v='+encodeURIComponent(updatedAt):''),{signal,maximumBytes:8_000_000,createError:()=>new Error('正文暂不可用，请重新打开重试。')}),{signal}),article=>setState({key,article})).catch(e=>setState(previous=>({key,error:e.message,article:previous.article?.entity.id===id?previous.article:undefined})));return()=>request.cancel()},[request,key,enabled,id,updatedAt])
 const fresh=cached??(state.key===key&&!state.error?state.article:undefined)
 const article=fresh??(state.article?.entity.id===id?state.article:undefined)
 return{article,loading:enabled&&!!entity&&!fresh&&!(state.key===key&&state.error),error:state.key===key?state.error:undefined}
}

