// Local stand-in for production used by the performance scripts: serves dist/ (brotli or gzip, like the Vercel CDN)
// and the read API from fixed JSON files through the real server/handler.mjs. It never opens the database.
//   node scripts/perf/fixture-server.mjs --catalogue <catalogue.json> --layers <layers.json> [--port 4319] [--offline]
// The catalogue file is a full /api/catalogue answer (for example a local copy of an earlier read). /geography/*
// is proxied to the public atlas data host, as vercel.json rewrites it, unless --offline.
import{createServer}from'node:http'
import{readFileSync,existsSync,statSync}from'node:fs'
import{extname,join,normalize}from'node:path'
import{fileURLToPath}from'node:url'
import{brotliCompressSync,gzipSync,constants}from'node:zlib'
import{createHandler}from'../../server/handler.mjs'
const root=fileURLToPath(new URL('../../',import.meta.url)),dist=join(root,'dist')
const argument=(name,fallback)=>{const i=process.argv.indexOf('--'+name);return i>0?process.argv[i+1]:fallback}
const catalogue=JSON.parse(readFileSync(argument('catalogue'),'utf8')),layers=JSON.parse(readFileSync(argument('layers'),'utf8'))
const port=Number(argument('port',4319)),offline=process.argv.includes('--offline')
const hosted=JSON.parse(readFileSync(join(root,'hosted-data.json'),'utf8')).origin
export function fixtureStore(catalogue,layers){
 // The index leaves out article bodies and curves, as the production index projection does.
 const index={...catalogue,entities:catalogue.entities.map(({body,series,...entity})=>entity)}
 const sources=new Map((catalogue.sources??[]).map(source=>[source.id,source]))
 return{
  async index(){return index},async read(){return catalogue},async layers(){return layers},
  async entity(id){const entity=catalogue.entities.find(e=>e.id===id);return entity?{entity,sources:entity.sourceIds.map(s=>sources.get(s)).filter(Boolean),revision:entity.updatedAt}:null},
  async health(){return true},async politicalGeometry(){return[]},async spatialGeometry(){return[]},
 }
}
const api=createHandler({store:fixtureStore(catalogue,layers),snapshot:()=>null})
const types={'.html':'text/html; charset=utf-8','.js':'text/javascript','.css':'text/css','.svg':'image/svg+xml','.png':'image/png','.json':'application/json','.wasm':'application/wasm'}
const compressed=new Map()
function serveStatic(req,res,path){
 let file=normalize(join(dist,decodeURIComponent(path)))
 if(!file.startsWith(dist)||!existsSync(file)||statSync(file).isDirectory())file=join(dist,'index.html')
 const type=types[extname(file)]??'application/octet-stream',body=readFileSync(file),accept=String(req.headers['accept-encoding']??'')
 const encoding=/\bbr\b/.test(accept)&&/text|javascript|svg|json/.test(type)?'br':/\bgzip\b/.test(accept)&&/text|javascript|svg|json/.test(type)?'gzip':null
 res.setHeader('Content-Type',type)
 res.setHeader('Cache-Control',file.includes(join('dist','assets'))?'public, max-age=31536000, immutable':'public, max-age=0, must-revalidate')
 if(!encoding){res.end(body);return}
 const key=file+':'+encoding
 if(!compressed.has(key))compressed.set(key,encoding==='br'?brotliCompressSync(body,{params:{[constants.BROTLI_PARAM_QUALITY]:11}}):gzipSync(body,{level:9}))
 res.setHeader('Content-Encoding',encoding);res.setHeader('Vary','Accept-Encoding');res.end(compressed.get(key))
}
async function proxy(req,res,path){
 if(offline){res.statusCode=404;res.end();return}
 try{
  const upstream=await fetch(hosted+path,{headers:req.headers.range?{range:req.headers.range}:{}})
  res.statusCode=upstream.status
  for(const name of ['content-type','content-range','accept-ranges','cache-control','etag'])if(upstream.headers.get(name))res.setHeader(name,upstream.headers.get(name))
  res.end(Buffer.from(await upstream.arrayBuffer()))
 }catch{res.statusCode=502;res.end()}
}
// API answers are compressed like Vercel compresses function responses (brotli when accepted, else gzip).
function compressApi(req,res){
 const accept=String(req.headers['accept-encoding']??''),end=res.end.bind(res)
 res.end=body=>{
  if(body===undefined||res.statusCode!==200||!String(res.getHeader('Content-Type')??'').includes('json')||!/(br|gzip)/.test(accept))return end(body)
  const bytes=Buffer.from(body),br=/br/.test(accept)
  res.setHeader('Content-Encoding',br?'br':'gzip');res.setHeader('Vary','Accept-Encoding')
  return end(br?brotliCompressSync(bytes,{params:{[constants.BROTLI_PARAM_QUALITY]:5}}):gzipSync(bytes))
 }
 return api(req,res)
}
const server=createServer((req,res)=>{
 const url=new URL(req.url,'http://localhost')
 if(url.pathname.startsWith('/api/')||url.pathname.startsWith('/packs/'))return compressApi(req,res)
 if(url.pathname.startsWith('/geography/'))return proxy(req,res,url.pathname+url.search)
 return serveStatic(req,res,url.pathname)
})
server.listen(port,'127.0.0.1',()=>console.log(`fixture: http://127.0.0.1:${port} (${catalogue.entities.length} entities${offline?', offline':''})`))
