// Local stand-in for production used by the performance scripts: serves dist/ (brotli or gzip, like the Vercel CDN)
// and the read API from fixed JSON files through the real server/handler.mjs. It never opens the database.
//   node scripts/perf/fixture-server.mjs --catalogue <catalogue.json> --layers <layers.json> [--polities <rows.ndjson>]
//        [--port 4319] [--dist dist] [--offline]
// The catalogue file is a full /api/catalogue answer (for example a local copy of an earlier read). --polities adds
// database-shaped entity rows (one JSON row per line, as the entities table holds them, for example the Cliopatria
// import) to the index and answers /api/political-geometry from their boundaries the way server/store.mjs selects
// and pages them, so the catalogue and the political layer have production scale. /geography/* is proxied to the
// public atlas data host, as vercel.json rewrites it, unless --offline.
import{createServer}from'node:http'
import{readFileSync,existsSync,statSync}from'node:fs'
import{extname,join,normalize,resolve}from'node:path'
import{fileURLToPath}from'node:url'
import{brotliCompressSync,gzipSync,constants}from'node:zlib'
import{createHandler}from'../../server/handler.mjs'
import{asCatalogue}from'../../server/entities.mjs'
const root=fileURLToPath(new URL('../../',import.meta.url))
const argument=(name,fallback)=>{const i=process.argv.indexOf('--'+name);return i>0?process.argv[i+1]:fallback}
// --dist serves another build (for example a copy of the previous one), so before and after can be measured side by side.
const dist=resolve(root,argument('dist','dist'))
const catalogue=JSON.parse(readFileSync(argument('catalogue'),'utf8')),layers=JSON.parse(readFileSync(argument('layers'),'utf8'))
const politiesFile=argument('polities'),polities=politiesFile?readFileSync(politiesFile,'utf8').split('\n').filter(Boolean).map(line=>JSON.parse(line)):[]
const port=Number(argument('port',4319)),offline=process.argv.includes('--offline')
const hosted=JSON.parse(readFileSync(join(root,'hosted-data.json'),'utf8')).origin
const located=row=>({...row,data:{...row.data,geometries:(row.data.geometries??[]).filter(g=>g.geometry?.type==='Point'&&g.role==='location')}})
const byAge=(a,b)=>(b.older??-Infinity)-(a.older??-Infinity)||a.name.localeCompare(b.name)
// The boundary selection of server/store.mjs politicalGeometry(): valid in the year, inside the box, at most 100 kB each,
// ordered by entity and position, 101 probed from the offset; a page ends at 100 features or 2.5 MB.
function politicalPage(rows,{bp,bbox:[west,south,east,north],offset=0}){
 const found=[]
 for(const row of rows)(row.data.geometries??[]).forEach((g,i)=>{
  if(g.role!=='political-boundary'||g.coordinate_type!=='modern'||g.crs!=='EPSG:4326'||!['control','claim','vassal','reconstruction'].includes(g.boundary_type)||!['Polygon','MultiPolygon'].includes(g.geometry?.type))return
  if(typeof g.older_bp!=='number'||typeof g.younger_bp!=='number'||!(g.older_bp>=bp&&g.younger_bp<=bp)||g.bbox?.length!==4)return
  if(!(g.bbox[0]<=east&&g.bbox[2]>=west&&g.bbox[1]<=north&&g.bbox[3]>=south)||JSON.stringify(g).length>100000)return
  found.push({type:'Feature',id:row.id+':'+(i+1),geometry:g.geometry,properties:{entityId:row.id,name:row.name,boundaryType:g.boundary_type,description:g.description}})
 })
 let bytes=0
 return found.slice(offset,offset+101).map((feature,i)=>{bytes+=JSON.stringify(feature).length;return i<100&&bytes<=2_500_000?feature:null})
}
export function fixtureStore(catalogue,layers,rows=[]){
 // The index is shaped as the production projection (server/store.mjs index() through asCatalogue) answers it:
 // empty bodies and curves, no event or ancestry records, and a bibliography only for migrations with route legs.
 const added=asCatalogue(rows.map(row=>({...located(row),data:{...located(row).data,references:undefined}})),[]).entities
 const entities=[...catalogue.entities.map(({body,series,event,ancestry,...entity})=>({...entity,body:'',series:[],sourceIds:entity.dispersal?entity.sourceIds:[]})),...added].sort(byAge)
 const rowsById=new Map(rows.map(row=>[row.id,row]))
 const cited=new Set(entities.flatMap(entity=>entity.sourceIds))
 const index={...catalogue,entities,sources:(catalogue.sources??[]).filter(source=>cited.has(source.id))}
 const sources=new Map((catalogue.sources??[]).map(source=>[source.id,source]))
 return{
  async index(){return index},async read(){return catalogue},async layers(){return layers},
  async entity(id){if(rowsById.has(id)){const data=asCatalogue([located(rowsById.get(id))],[]);return{entity:data.entities[0],sources:data.sources,revision:data.revision}}
   const entity=catalogue.entities.find(e=>e.id===id);return entity?{entity,sources:entity.sourceIds.map(s=>sources.get(s)).filter(Boolean),revision:entity.updatedAt}:null},
  async health(){return true},async politicalGeometry(query){return politicalPage(rows,query)},async spatialGeometry(){return[]},
 }
}
const api=createHandler({store:fixtureStore(catalogue,layers,polities),snapshot:()=>null})
const types={'.html':'text/html; charset=utf-8','.js':'text/javascript','.css':'text/css','.svg':'image/svg+xml','.png':'image/png','.json':'application/json','.wasm':'application/wasm'}
const compressed=new Map()
function serveStatic(req,res,path){
 let file=normalize(join(dist,decodeURIComponent(path)))
 if(!file.startsWith(dist)||!existsSync(file)||statSync(file).isDirectory())file=join(dist,'index.html')
 const type=types[extname(file)]??'application/octet-stream',body=readFileSync(file),accept=String(req.headers['accept-encoding']??'')
 const encoding=/\bbr\b/.test(accept)&&/text|javascript|svg|json/.test(type)?'br':/\bgzip\b/.test(accept)&&/text|javascript|svg|json/.test(type)?'gzip':null
 res.setHeader('Content-Type',type)
 res.setHeader('Cache-Control',file.startsWith(join(dist,'assets'))?'public, max-age=31536000, immutable':'public, max-age=0, must-revalidate')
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
  if(body===undefined||res.statusCode!==200||!String(res.getHeader('Content-Type')??'').includes('json')||!/\b(br|gzip)\b/.test(accept))return end(body)
  const bytes=Buffer.from(body),br=/\bbr\b/.test(accept)
  // sendCached (Orbcraft 0.14.4; documented in 0.15.1) sets Content-Length for the uncompressed body; a caller that compresses
  // afterwards, as this stand-in for Vercel's compression does, must drop it,
  // or the browser waits for bytes that never come until the connection times out (about 6 s per catalogue read).
  res.removeHeader('Content-Length');res.setHeader('Content-Encoding',br?'br':'gzip');res.setHeader('Vary','Accept-Encoding')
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
server.listen(port,'127.0.0.1',()=>console.log(`fixture: http://127.0.0.1:${port} (${catalogue.entities.length+polities.length} entities${offline?', offline':''})`))
