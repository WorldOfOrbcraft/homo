import { createStore } from './store.mjs'
import {serveTerrain,serveDem}from'./geography.mjs'
import {politicalParameters} from './political.mjs'
import {worldPackResponse} from './world-pack.mjs'
import {isIceScenario} from '../shared/spatialGeometry.mjs'
import {HttpError,cacheControl,cacheHeaders,readOnlyHandler,sendCached,sendJson,setHeaders} from '@dajiaohuang/orbcraft/server'
// API replies are never stored: Cache-Control 'no-store, max-age=0' and Vercel-CDN-Cache-Control 'no-store'.
const NO_STORE=cacheControl({noStore:true,maxAge:0}),API_CACHE=cacheHeaders({noStore:true,maxAge:0},{noStore:true}),UNAVAILABLE='数据库暂不可用，请稍后重试'
// Public error bodies stay {error:message}; only GET is accepted and a failed database read answers 503.
const errors={methods:['GET'],methodNotAllowedMessage:'Read-only API',internalErrorMessage:UNAVAILABLE,errorCacheControl:NO_STORE,errorBody:(status,message)=>({error:message})}
export function createHandler({store}={}){
  const handle=readOnlyHandler(async({url,request:req,response:res})=>{
    const send=(code,body)=>sendJson(res,code,body,NO_STORE,API_CACHE)
    const path=url.pathname
    if(path==='/api/terrain')return serveTerrain(url,res)
    if(path==='/api/dem')return serveDem(url,req,res)
    const queryId=path==='/api/entity'?url.searchParams.get('id'):null
    const entityId=/^\/api\/entities\/([a-z0-9-]+)$/.exec(path)?.[1]??(queryId&&/^[a-z0-9-]+$/.test(queryId)?queryId:undefined)
    const catalogueView=path==='/api/catalogue'?url.searchParams.get('view'):null
    const dispersalsPack=path==='/packs/hominin-dispersals.json'||catalogueView==='hominin-dispersals'
    const worldPack=catalogueView==='world-pack'
    if(!entityId&&!dispersalsPack&&!['/api/health','/api/catalogue','/api/categories','/api/entities','/api/map-layers','/api/political-geometry','/api/spatial-geometry'].includes(path))return send(404,{error:'Not found'})
    let political
    if(path==='/api/political-geometry'||path==='/api/spatial-geometry'){try{political=politicalParameters(url)}catch(error){return send(400,{error:error.message})}}
    if(path==='/api/spatial-geometry'){
      const iceScenario=url.searchParams.get('iceScenario')??'optimal'
      if(!isIceScenario(iceScenario))return send(400,{error:'iceScenario must be optimal, min, or max'})
      political={...political,iceScenario}
    }
    try {
      const database=store??createStore()
      if(worldPack||dispersalsPack){
        const {body,digest}=await worldPackResponse(await database.read({pack:true}),{dispersalsOnly:dispersalsPack})
        res.setHeader('X-Content-Pack-Digest',digest)
        return sendCached(req,res,{etag:digest,body,cacheControl:NO_STORE})
      }
      if(political){const features=await (path==='/api/spatial-geometry'?database.spatialGeometry(political):database.politicalGeometry(political))
        if(path==='/api/political-geometry'){const page=features.filter(Boolean);return send(200,{type:'FeatureCollection',features:page,nextOffset:political.page.nextOffset(features,page.length),coverage:'incomplete'})}
        if(features.length>100)return send(413,{error:'Too many boundaries; narrow the viewport'})
        return send(200,{type:'FeatureCollection',features,coverage:'incomplete'})}
      const conditional=(body,revision)=>sendCached(req,res,{etag:revision,body:Buffer.from(JSON.stringify(body)),cacheControl:NO_STORE})
      if(entityId){const detail=await database.entity(entityId);return detail?conditional(detail,detail.revision):send(404,{error:'Not found'})}
      if(path==='/api/map-layers')return send(200,await database.layers())
      if(path==='/api/health'){await database.health();return send(200,{status:'ok',storage:'postgres'})}
      const data=path==='/api/categories'||url.searchParams.get('view')==='index'?await database.index():await database.read()
      if(path==='/api/catalogue')return conditional(data,data.revision)
      if(path==='/api/categories')return send(200,data.categories)
      const raw=url.searchParams.get('age'),age=raw===null?null:Number(raw)
      if(age!==null&&(!raw.trim()||!Number.isFinite(age)))return send(400,{error:'age must be a BP number'})
      const category=url.searchParams.get('category'),kind=url.searchParams.get('kind'),q=(url.searchParams.get('q')??'').toLowerCase()
      const kinds=category?data.categories.find(c=>c.id===category)?.kinds:undefined
      return send(200,data.entities.filter(e=>(!category||kinds?.includes(e.kind))&&(!kind||kind===e.kind)&&(age===null||(e.older===null||e.older>=age)&&(e.younger===null||e.younger<=age))&&`${e.name} ${e.scientificName??''} ${e.regions.join(' ')}`.toLowerCase().includes(q)))
    }catch{throw new HttpError(503,UNAVAILABLE)}
  },errors)
  // Proxied terrain and DEM replies, 304s and wrapper errors rely on these defaults, so they are set before every route.
  return(req,res)=>{
    res.setHeader('Content-Type','application/json; charset=utf-8')
    setHeaders(res,API_CACHE)
    res.setHeader('X-Content-Type-Options','nosniff')
    return handle(req,res)
  }
}
