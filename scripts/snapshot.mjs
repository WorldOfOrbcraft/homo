// Write the outage snapshot served by server/fallback.mjs: the catalogue index, the map source list and every
// article, exactly as the live API answers them. One read-only transaction-free pass over the database; nothing
// is written to it. Run only while the database is healthy, then review and deploy the snapshot with the code:
//   node scripts/snapshot.mjs            (reads DATABASE_URL from .env.local)
// The manifest is marked complete only when every indexed entity has its article; a partial read is refused.
import {compactSourceLink} from '../shared/sourceLink.mjs'
import corpus from '../shared/cliopatria.json' with {type:'json'}
import{mkdirSync,writeFileSync,renameSync,rmSync}from'node:fs'
import{gzipSync}from'node:zlib'
import{createHash}from'node:crypto'
import{createStore}from'../server/store.mjs'
if(!process.env.DATABASE_URL)process.loadEnvFile('.env.local')
const store=createStore()
const started=Date.now()
const index=await store.index(),layers=await store.layers(),articles=await store.articles()
const geometry=await store.publicationGeometry(corpus.ids)
if ((await store.index()).revision!==index.revision) throw Error('Catalogue changed during geometry read')
const entities=index.entities.filter(entity=>entity.kind!=='category')
const byId=new Map(articles.map(article=>[article.entity.id,article]))
const missing=entities.filter(entity=>!byId.has(entity.id)).map(entity=>entity.id)
if(missing.length)throw new Error(`Snapshot refused: ${missing.length} indexed entities have no article (${missing.slice(0,5).join(', ')}…)`)
const stale=entities.filter(entity=>byId.get(entity.id).entity.updatedAt!==entity.updatedAt).map(entity=>entity.id)
if(stale.length)throw new Error(`Snapshot refused: ${stale.length} articles changed during the read; run again`)
const out=new URL('../snapshot/',import.meta.url),tmp=new URL('../snapshot.tmp/',import.meta.url)
rmSync(tmp,{recursive:true,force:true});mkdirSync(tmp,{recursive:true})
const files={index:'index.json.gz',layers:'layers.json.gz',entities:'entities.json.gz',geometry:'geometry.json.gz'}
const write=(name,value)=>{const bytes=gzipSync(Buffer.from(JSON.stringify(value,(key,v)=>key==='url'&&typeof v==='string'&&v.startsWith('https://')?compactSourceLink(v):v)),{level:9,mtime:0});writeFileSync(new URL(name,tmp),bytes);return{bytes:bytes.byteLength,sha256:createHash('sha256').update(bytes).digest('hex')}}
const written={index:write(files.index,index),layers:write(files.layers,layers),entities:write(files.entities,articles),geometry:write(files.geometry,geometry)}
const manifest={boundaryVersion:corpus.version,sourceEncoding:1,version:1,complete:true,generatedAt:new Date().toISOString(),revision:index.revision,counts:{entities:index.entities.length,articles:articles.length,layers:layers.length,relations:index.relations.length},files,written,
 note:'Outage stand-in for page-visible reads only. Never imported back into the database. Regenerate after content changes.'}
writeFileSync(new URL('manifest.json',tmp),JSON.stringify(manifest,null,1)+'\n')
rmSync(out,{recursive:true,force:true});renameSync(tmp,out)
console.log(`Snapshot ${manifest.revision}: ${manifest.counts.entities} index entries, ${articles.length} articles, ${layers.length} map sources in ${Date.now()-started} ms`)
