// Publish only public projections. No SQL, credentials, or draft ingestion.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { gzipSync, gunzipSync } from 'node:zlib'
import { createHash } from 'node:crypto'
import assert from 'node:assert/strict'
import corpus from '../shared/cliopatria.json' with {type:'json'}
import { spatialRoles, iceExtentRoles, validateSpatialGeometry } from '../shared/spatialGeometry.mjs'
import { loadSnapshot } from '../server/fallback.mjs'
import { compactSourceLink } from '../shared/sourceLink.mjs'

const hash = data => createHash('sha256').update(data).digest('hex')
const json = path => JSON.parse(readFileSync(path,'utf8').replace(/^\uFEFF/,''))
const archive = process.argv.includes('--partial-archive')
if(archive) assert(json('shared/reading.json').archive,'Cannot overwrite a complete release with the partial archive')
let index, layers, articles, geometry=[], asOf
if (archive) {
  index=json('.local/catalogue-full.json')
  layers=json('.local/live-layers.json')
  asOf=index.updatedAt
  assert.equal(index.entities.length,186)
  assert.equal(asOf,'2026-11-08T13:15:02.843Z')
  const input=readFileSync('.local/focus-data/cliopatria-full.ndjson')
  assert.equal(hash(input),corpus.version)
  const source={id:'cliopatria-v021',title:'Cliopatria v0.2.1',publisher:'Seshat Global History Databank',
    citation:'Seshat Global History Databank. Cliopatria v0.2.1. CC BY 4.0.',accessed:'',locator:'',
    url:'https://github.com/Seshat-Global-History-Databank/cliopatria/tree/v0.2.1'}
  index.sources.push(source)
  for (const line of input.toString().trim().split(/\r?\n/)) {
    const row=JSON.parse(line)
    const rows=row.data.geometries
    index.entities.push({id:row.id,kind:'polity',name:row.name,summary:row.summary,
      body:'本条收录 Cliopatria v0.2.1 的 '+rows.length+' 条疆界重建记录。年份表示资料覆盖范围，未必连续。重建范围不能单独证明实际控制范围。',
      older:row.older_bp,younger:row.younger_bp,dateNote:'Cliopatria v0.2.1 · 重建年代',regions:[],places:[],aliases:[],
      sourceIds:[source.id],series:[],updatedAt:corpus.version})
  }
  const additions=json('shared/archive-additions.json')
  const baseIds=new Set(index.entities.map(e=>e.id))
  const sources=new Map(index.sources.map(s=>[s.id,s]))
  for(const source of additions.sources){
    if(!sources.has(source.id)) index.sources.push(source)
    sources.set(source.id,source)
  }
  for(const site of additions.entities){
    assert(site.kind==='site'&&!baseIds.has(site.id))
    assert(site.body && site.sourceIds.length)
    for(const point of site.places) assert(Math.abs(point.lat)<=90&&Math.abs(point.lon)<=180)
    index.entities.push(site)
  }
  index.relations.push(...additions.relations)
  assert.equal(new Set(index.relations.map(r=>String(r.id))).size,index.relations.length)
  index.updatedAt=additions.updatedAt
  articles=index.entities.map(entity=>({entity,sources:entity.sourceIds.map(id=>{assert(sources.has(id));return sources.get(id)}),revision:entity.updatedAt}))
  index.entities=index.entities.map(e=>({...e,aliases:e.aliases??[],body:'',series:[]}))
  index.revision='partial-'+hash(JSON.stringify(index)).slice(0,20)
} else {
  const snapshot=loadSnapshot()
  assert(snapshot,'Complete verified snapshot required')
  const {manifest}=snapshot
  assert.equal(manifest.boundaryVersion,corpus.version)
  assert(manifest.counts.entities>=2337 && manifest.sourceEncoding===1)
  index=snapshot.index
  layers=snapshot.layers
  articles=[...snapshot.entities.values()]
  asOf=manifest.generatedAt
  const raw=readFileSync('snapshot/'+manifest.files.geometry)
  assert.equal(hash(raw),manifest.written.geometry.sha256)
  geometry=JSON.parse(gunzipSync(raw))
}
const ids=new Set(index.entities.map(e=>e.id))
assert.equal(ids.size,index.entities.length)
assert(index.relations.every(r=>ids.has(r.from)&&ids.has(r.to)))
assert(layers.length>0)
assert(corpus.ids.every(id=>ids.has(id)))
const root='public/reading/'
mkdirSync(root,{recursive:true})
function emit(value) {
  const raw=Buffer.from(JSON.stringify(value,(key,v)=>key==='url' && typeof v==='string'?compactSourceLink(v):v))
  assert(raw.length<=12000000)
  const packed=gzipSync(raw,{level:9})
  const sha256=hash(packed),url='/reading/'+sha256.slice(0,24)+'.json.gz'
  writeFileSync('public'+url,packed)
  return {url,sha256,sourceSha256:hash(raw),bytes:packed.length,sourceBytes:raw.length}
}
const chunks=[], byId={}
function chunk(rows) {
  if(rows.length>1 && (rows.length>64||JSON.stringify(rows).length>300000)){
    const mid=rows.length>>1
    chunk(rows.slice(0,mid));chunk(rows.slice(mid));return
  }
  for(const {entity} of rows){
    assert(ids.has(entity.id)&&!Object.hasOwn(byId,entity.id))
    byId[entity.id]=chunks.length
  }
  chunks.push(emit(rows))
}
chunk(articles)
const spatial=[],political=[]
for(const {id,name,kind,ordinality,item:g} of geometry) {
  if(!ids.has(id)||(!spatialRoles.includes(g.role)&&g.role!=='political-boundary'))continue
  const ice=Object.entries(iceExtentRoles).find(([,role])=>role===g.role)?.[0]
  const older=g.older_bp,younger=g.younger_bp
  assert(Number.isFinite(older)&&Number.isFinite(younger)&&older>=younger)
  const feature={type:'Feature',id:id+':'+ordinality,geometry:g.geometry,properties:{
    entityId:id,name,kind,older,younger,description:g.description,role:ice?'ice-extent-area':g.role,iceScenario:ice,boundaryType:g.boundary_type}}
  if(g.role==='political-boundary')political.push({feature,older,younger})
  else {validateSpatialGeometry(g.geometry);spatial.push({feature,older,younger,bbox:g.bbox})}
}
function groups(rows) {
  rows.sort((a,b)=>a.younger-b.younger)
  const out=[]
  for(let i=0;i<rows.length;i+=32){
    const batch=rows.slice(i,i+32)
    out.push({...emit(batch),younger:batch[0].younger,older:Math.max(...batch.map(x=>x.older))})
  }
  return out
}
const release={archive,asOf,revision:index.revision,entities:ids.size,articles:articles.length,
  index:emit(index),layers:emit(layers),directory:emit({byId,chunks}),spatial:groups(spatial),political:groups(political)}
writeFileSync('shared/reading.json',JSON.stringify(release,null,2)+'\n')
console.log({archive,asOf,entities:ids.size,articles:articles.length,relations:index.relations.length,shards:chunks.length,spatial:spatial.length})
