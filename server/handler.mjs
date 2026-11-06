import { timingSafeEqual } from 'node:crypto'
import { createStore } from './store.mjs'
function authorized(req,token){
  if(!token)return false
  const supplied=req.headers.authorization
  if(typeof supplied!=='string')return false
  const actual=Buffer.from(supplied),expected=Buffer.from(`Bearer ${token.trim()}`)
  return actual.length===expected.length&&timingSafeEqual(actual,expected)
}
async function readBody(req){
  if(req.body!==undefined){const raw=typeof req.body==='string'?req.body:JSON.stringify(req.body);if(Buffer.byteLength(raw)>2_000_000)throw new Error('请求超过 2 MB');return JSON.parse(raw)}
  const chunks=[];let size=0
  for await(const chunk of req){size+=chunk.length;if(size>2_000_000)throw new Error('请求超过 2 MB');chunks.push(chunk)}
  return JSON.parse(Buffer.concat(chunks).toString())
}
export function createHandler({store,adminToken=process.env.ADMIN_TOKEN}={}){
  return async(req,res)=>{
    res.setHeader('Content-Type','application/json; charset=utf-8')
    res.setHeader('Cache-Control','no-store, max-age=0')
    res.setHeader('Vercel-CDN-Cache-Control','no-store')
    res.setHeader('X-Content-Type-Options','nosniff')
    const send=(code,body)=>{res.statusCode=code;res.end(JSON.stringify(body))}
    const url=new URL(req.url,'http://localhost'),path=url.pathname
    try {
      if(!['/api/health','/api/catalogue','/api/categories','/api/entities'].includes(path))return send(404,{error:'Not found'})
      if(!['GET','PUT'].includes(req.method??''))return send(405,{error:'Method not allowed'})
      if(req.method==='PUT'){
        if(path!=='/api/catalogue')return send(405,{error:'Write through /api/catalogue'})
        if(!authorized(req,adminToken))return send(401,{error:'需要管理密钥'})
        if(!req.headers['content-type']?.startsWith('application/json'))return send(415,{error:'Expected application/json'})
        const expected=Number(req.headers['if-match'])
        if(!req.headers['if-match']||!Number.isSafeInteger(expected)||expected<1)return send(428,{error:'需要 If-Match 当前修订号'})
        let body;try{body=await readBody(req)}catch{return send(400,{error:'JSON 无效或请求超过 2 MB'})}
        const database=store??createStore()
        let result;try{result=await database.save(body,expected)}catch(error){if(error?.name==='NeonDbError')throw error;return send(400,{error:error.message})}
        return result?send(200,result):send(409,{error:'数据已被其他操作更新，请重新载入后合并'})
      }
      const database=store??createStore()
      if(path==='/api/health'){await database.health();return send(200,{status:'ok',storage:'postgres'})}
      const data=await database.read()
      if(path==='/api/catalogue')return send(200,data)
      if(path==='/api/categories')return send(200,data.categories)
      const raw=url.searchParams.get('age'),age=raw===null?null:Number(raw)
      if(age!==null&&(!raw.trim()||!Number.isFinite(age)||age<0))return send(400,{error:'age must be a non-negative BP number'})
      const category=url.searchParams.get('category'),kind=url.searchParams.get('kind'),q=(url.searchParams.get('q')??'').toLowerCase()
      const kinds=category?data.categories.find(c=>c.id===category)?.kinds:undefined
      return send(200,data.entities.filter(e=>(!category||kinds?.includes(e.kind))&&(!kind||kind===e.kind)&&(age===null||e.older>=age&&e.younger<=age)&&`${e.name} ${e.scientificName??''} ${e.regions.join(' ')}`.toLowerCase().includes(q)))
    }catch{return send(503,{error:'数据库暂不可用，请稍后重试'})}
  }
}
