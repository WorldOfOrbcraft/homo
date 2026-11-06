import { createStore } from './store.mjs'
import {serveTerrain,serveDem}from'./geography.mjs'
export function createHandler({store}={}){
  return async(req,res)=>{
    res.setHeader('Content-Type','application/json; charset=utf-8')
    res.setHeader('Cache-Control','no-store, max-age=0')
    res.setHeader('Vercel-CDN-Cache-Control','no-store')
    res.setHeader('X-Content-Type-Options','nosniff')
    const send=(code,body)=>{res.statusCode=code;res.end(JSON.stringify(body))}
    const url=new URL(req.url,'http://localhost'),path=url.pathname
    if(req.method!=='GET'){res.setHeader('Allow','GET');return send(405,{error:'Read-only API'})}
    if(path==='/api/terrain')return serveTerrain(url,res)
    if(path==='/api/dem')return serveDem(url,req,res)
    const queryId=path==='/api/entity'?url.searchParams.get('id'):null
    const entityId=/^\/api\/entities\/([a-z0-9-]+)$/.exec(path)?.[1]??(queryId&&/^[a-z0-9-]+$/.test(queryId)?queryId:undefined)
    if(!entityId&&!['/api/health','/api/catalogue','/api/categories','/api/entities','/api/map-layers'].includes(path))return send(404,{error:'Not found'})
    try {
      const database=store??createStore()
      const conditional=(body,revision)=>{const tag=`"${revision}"`;res.setHeader('ETag',tag);if(req.headers['if-none-match']?.split(',').some(value=>value.trim().replace(/^W\//,'')===tag)){res.statusCode=304;return res.end()}return send(200,body)}
      if(entityId){const detail=await database.entity(entityId);return detail?conditional(detail,detail.revision):send(404,{error:'Not found'})}
      if(path==='/api/map-layers')return send(200,await database.layers())
      if(path==='/api/health'){await database.health();return send(200,{status:'ok',storage:'postgres'})}
      const data=path==='/api/categories'||url.searchParams.get('view')==='index'?await database.index():await database.read()
      if(path==='/api/catalogue')return conditional(data,data.revision)
      if(path==='/api/categories')return send(200,data.categories)
      const raw=url.searchParams.get('age'),age=raw===null?null:Number(raw)
      if(age!==null&&(!raw.trim()||!Number.isFinite(age)||age<0))return send(400,{error:'age must be a non-negative BP number'})
      const category=url.searchParams.get('category'),kind=url.searchParams.get('kind'),q=(url.searchParams.get('q')??'').toLowerCase()
      const kinds=category?data.categories.find(c=>c.id===category)?.kinds:undefined
      return send(200,data.entities.filter(e=>(!category||kinds?.includes(e.kind))&&(!kind||kind===e.kind)&&(age===null||(e.older===null||e.older>=age)&&(e.younger===null||e.younger<=age))&&`${e.name} ${e.scientificName??''} ${e.regions.join(' ')}`.toLowerCase().includes(q)))
    }catch{return send(503,{error:'数据库暂不可用，请稍后重试'})}
  }
}
