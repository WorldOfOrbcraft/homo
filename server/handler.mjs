import boundaries from '../shared/cliopatria.json' with {type:'json'}
import { createStore } from './store.mjs'
import {serveTerrain,serveDem}from'./geography.mjs'
import {politicalParameters} from './political.mjs'
import {worldPackResponse} from './world-pack.mjs'
import {isIceScenario,spatialWindow} from '../shared/spatialGeometry.mjs'
import {CACHE,NO_STORE,readPolicy} from './cache.mjs'
import {Breaker,LastGood,loadSnapshot,snapshotAnswer} from './fallback.mjs'
import {HttpError,readOnlyHandler,sendCached,sendJson,setHeaders} from '@dajiaohuang/orbcraft/server'
import {createHash} from 'node:crypto'
const UNAVAILABLE='数据库暂不可用，请稍后重试'
const ROUTES=['/api/health','/api/catalogue','/api/categories','/api/entities','/api/map-layers','/api/political-geometry','/api/spatial-geometry']
// Public error bodies stay {error:message}; only GET is accepted and a failed database read answers 503
// unless an earlier answer or a complete snapshot can stand in for it.
const errors={methods:['GET'],methodNotAllowedMessage:'Read-only API',internalErrorMessage:UNAVAILABLE,errorCacheControl:NO_STORE,errorBody:(status,message)=>({error:message})}
const etagOf=body=>createHash('sha256').update(body).digest('hex').slice(0,16)
export function createHandler({store,snapshot=loadSnapshot,lastGood=new LastGood(),breaker=new Breaker()}={}){
  const handle=readOnlyHandler(async({url,request:req,response:res})=>{
    const send=(code,body)=>sendJson(res,code,body,NO_STORE,CACHE.none)
    const path=url.pathname
    if(path==='/api/terrain')return serveTerrain(url,res)
    if(path==='/api/dem')return serveDem(url,req,res)
    const queryId=path==='/api/entity'?url.searchParams.get('id'):null
    const entityId=/^\/api\/entities\/([a-z0-9-]+)$/.exec(path)?.[1]??(queryId&&/^[a-z0-9-]+$/.test(queryId)?queryId:undefined)
    const catalogueView=path==='/api/catalogue'?url.searchParams.get('view'):null
    const dispersalsPack=path==='/packs/hominin-dispersals.json'||catalogueView==='hominin-dispersals'
    const worldPack=catalogueView==='world-pack'
    if(!entityId&&!dispersalsPack&&!ROUTES.includes(path))return send(404,{error:'Not found'})
    let political
    if(path==='/api/political-geometry'||path==='/api/spatial-geometry'){try{political=politicalParameters(url)}catch(error){return send(400,{error:error.message})}}
    if(path==='/api/political-geometry' && url.searchParams.get('withoutCliopatria')===boundaries.version){
      political={...political,excludedIds:boundaries.ids}
    }
    if(path==='/api/spatial-geometry'){
      const iceScenario=url.searchParams.get('iceScenario')??'optimal'
      if(!isIceScenario(iceScenario))return send(400,{error:'iceScenario must be optimal, min, or max'})
      political={...political,iceScenario}
      // An optional time bucket: bp is its younger edge and older its older edge, exactly as spatialWindow names them.
      const rawOlder=url.searchParams.get('older')
      if(rawOlder!==null){const window=spatialWindow(political.bp);if(Number(rawOlder)!==window.older||political.bp!==window.younger)return send(400,{error:'older must close the time bucket that bp opens'});political.older=window.older}
    }
    const policy=readPolicy(path,url),key=url.pathname+url.search
    // A successful read: remembered for outages, answered with an ETag (304 when unchanged) and the route's cache policy.
    const answer=(status,value,{etag,raw,headers={}}={})=>{
      const body=raw??Buffer.from(JSON.stringify(value))
      if(status===200)lastGood.remember(key,{body,etag:etag??etagOf(body),headers})
      for(const[name,header]of Object.entries(headers))res.setHeader(name,header)
      if(status!==200)return sendJson(res,status,value,NO_STORE,CACHE.none)
      setHeaders(res,policy)
      return sendCached(req,res,{etag:etag??etagOf(body),body,cacheControl:policy['Cache-Control']})
    }
    if(path==='/api/health'){
      if(breaker.open)throw new HttpError(503,UNAVAILABLE)
      try{await(store??createStore()).health();breaker.succeed();return send(200,{status:'ok',storage:'postgres'})}catch{breaker.fail();throw new HttpError(503,UNAVAILABLE)}
    }
    if(entityId && url.searchParams.has('v')){
      const saved=snapshot()?.entities.get(entityId)
      if(saved && saved.entity.id===entityId && saved.entity.updatedAt===url.searchParams.get('v')){
        return answer(200,saved,{etag:saved.revision,headers:{'X-Homo-Data-Source':'static-revision'}})
      }
    }
    try {
      if(breaker.open)throw new Error('database recently unavailable')
      const database=store??createStore()
      const result=await read(database)
      breaker.succeed()
      return result
    }catch{
      breaker.fail()
      return fallback()
    }
    async function read(database){
      if(worldPack||dispersalsPack){
        const {body,digest}=await worldPackResponse(await database.read({pack:true}),{dispersalsOnly:dispersalsPack})
        return answer(200,null,{raw:body,etag:digest,headers:{'X-Content-Pack-Digest':digest}})
      }
      if(political){const features=await (path==='/api/spatial-geometry'?database.spatialGeometry(political):database.politicalGeometry(political))
        if(path==='/api/political-geometry'){const page=features.filter(Boolean);return answer(200,{type:'FeatureCollection',features:page,nextOffset:political.page.nextOffset(features,page.length),coverage:'incomplete'})}
        if(features.length>100)return answer(413,{error:'Too many boundaries; narrow the viewport'})
        return answer(200,{type:'FeatureCollection',features,coverage:'incomplete'})}
      if(entityId){const detail=await database.entity(entityId);return detail?answer(200,detail,{etag:detail.revision}):answer(404,{error:'Not found'})}
      if(path==='/api/map-layers')return answer(200,await database.layers())
      const data=path==='/api/categories'||url.searchParams.get('view')==='index'?await database.index():await database.read()
      if(path==='/api/catalogue')return answer(200,data,{etag:data.revision})
      if(path==='/api/categories')return answer(200,data.categories)
      const raw=url.searchParams.get('age'),age=raw===null?null:Number(raw)
      if(age!==null&&(!raw.trim()||!Number.isFinite(age)))return send(400,{error:'age must be a BP number'})
      const category=url.searchParams.get('category'),kind=url.searchParams.get('kind'),q=(url.searchParams.get('q')??'').toLowerCase()
      const kinds=category?data.categories.find(c=>c.id===category)?.kinds:undefined
      return answer(200,data.entities.filter(e=>(!category||kinds?.includes(e.kind))&&(!kind||kind===e.kind)&&(age===null||(e.older===null||e.older>=age)&&(e.younger===null||e.younger<=age))&&`${e.name} ${e.scientificName??''} ${e.regions.join(' ')}`.toLowerCase().includes(q)))
    }
    // Stand-ins are never stored by the CDN, so its own stale copy (stale-if-error) and the next good read win.
    function fallback(){
      const remembered=lastGood.recall(key)
      if(remembered){
        for(const[name,header]of Object.entries(remembered.headers))res.setHeader(name,header)
        res.setHeader('X-Homo-Data-Source','last-good');res.setHeader('X-Homo-Data-Age',String(Math.round((Date.now()-remembered.at)/1000)))
        setHeaders(res,CACHE.none)
        return sendCached(req,res,{etag:remembered.etag,body:remembered.body,cacheControl:NO_STORE})
      }
      const loaded=snapshot(),value=snapshotAnswer(loaded,path,url)
      if(value){
        res.setHeader('X-Homo-Data-Source','snapshot');res.setHeader('X-Homo-Snapshot-Generated',loaded.manifest.generatedAt);res.setHeader('X-Homo-Snapshot-Revision',loaded.manifest.revision)
        const body=Buffer.from(JSON.stringify(value))
        setHeaders(res,CACHE.none)
        return sendCached(req,res,{etag:'snapshot-'+etagOf(body),body,cacheControl:NO_STORE})
      }
      if(entityId&&loaded)return send(404,{error:'Not found'})
      throw new HttpError(503,UNAVAILABLE)
    }
  },errors)
  // Proxied terrain and DEM replies, 304s and wrapper errors rely on these defaults, so they are set before every route.
  return(req,res)=>{
    res.setHeader('Content-Type','application/json; charset=utf-8')
    setHeaders(res,CACHE.none)
    res.setHeader('X-Content-Type-Options','nosniff')
    return handle(req,res)
  }
}
