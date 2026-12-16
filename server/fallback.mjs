import {expandSourceLink} from '../shared/sourceLink.mjs'
import {createHash} from 'node:crypto'
import{readFileSync}from'node:fs'
import{gunzipSync}from'node:zlib'
// Answers for page-visible reads while the database is unavailable (Neon suspended past its quota, or down).
// Order: this instance's last good answer for the same URL, then a deployed snapshot, then 503.
// Neither is ever written back to the database, and both are labelled in the response headers.

// Last good answers, per URL, inside one warm function instance. Bounded by bytes; oldest dropped first.
export class LastGood{
 constructor(maximumBytes=24_000_000){this.maximumBytes=maximumBytes;this.bytes=0;this.entries=new Map()}
 remember(key,entry){
  const previous=this.entries.get(key);if(previous){this.bytes-=previous.body.byteLength;this.entries.delete(key)}
  if(entry.body.byteLength>this.maximumBytes)return
  this.entries.set(key,{...entry,at:Date.now()});this.bytes+=entry.body.byteLength
  for(const[oldest,value]of this.entries){if(this.bytes<=this.maximumBytes)break;this.entries.delete(oldest);this.bytes-=value.body.byteLength}
 }
 recall(key){return this.entries.get(key)}
}

// After a failed database read, skip the database for a short time so a burst of page requests during an
// outage does not keep reconnecting (and retrying) against a suspended or over-quota compute.
export class Breaker{
 constructor(coolDownMs=30_000,now=()=>Date.now()){this.coolDownMs=coolDownMs;this.now=now;this.openedAt=-Infinity}
 get open(){return this.now()-this.openedAt<this.coolDownMs}
 fail(){this.openedAt=this.now()}
 succeed(){this.openedAt=-Infinity}
}

// A snapshot is written by scripts/snapshot.mjs from a complete read-only database read, then deployed
// with the code. It is used only when its manifest says it is complete; a partial local copy never is.
const SNAPSHOT=new URL('../snapshot/',import.meta.url)
let loaded
export function loadSnapshot(read=name=>readFileSync(new URL(name,SNAPSHOT))){
 if(loaded!==undefined)return loaded
 loaded=null
 try{
  const manifest=JSON.parse(read('manifest.json').toString('utf8'))
  if(manifest?.version!==1||manifest.complete!==true)return loaded
  function json(name){
   const bytes=read(name)
   const field=Object.keys(manifest.files).find(key=>manifest.files[key]===name)
   const expected=manifest.written?.[field]
   if(manifest.sourceEncoding===1 && (!expected || expected.bytes!==bytes.length || expected.sha256!==createHash('sha256').update(bytes).digest('hex')))throw Error('Snapshot mismatch')
   return JSON.parse((name.endsWith('.gz')?gunzipSync(bytes):bytes).toString('utf8'),
     (key,v)=>manifest.sourceEncoding===1&&key==='url'&&typeof v==='string'?expandSourceLink(v):v)
  }
  const index=json(manifest.files.index),layers=json(manifest.files.layers),entities=json(manifest.files.entities)
  if(index?.version!==1||!Array.isArray(index.entities)||index.entities.length!==manifest.counts.entities||!Array.isArray(layers))return loaded
  const byId=new Map(entities.map(article=>[article.entity.id,article]))
  if(manifest.sourceEncoding===1 && (byId.size!==manifest.counts.articles || byId.size!==entities.length ||
    layers.length!==manifest.counts.layers || index.revision!==manifest.revision ||
    index.entities.some(item=>item.kind!=='category' && byId.get(item.id)?.entity.updatedAt!==item.updatedAt)))return loaded
  loaded={manifest,index,layers,entities:byId}
 }catch{loaded=null}
 return loaded
}
// The snapshot answer for a route, or undefined when the snapshot does not cover it.
export function snapshotAnswer(snapshot,path,url){
 if(!snapshot)return undefined
 const view=url.searchParams.get('view')
 if(path==='/api/catalogue'&&view==='index')return snapshot.index
 if(path==='/api/categories')return snapshot.index.categories
 if(path==='/api/map-layers')return snapshot.layers
 const id=path==='/api/entity'?url.searchParams.get('id'):/^\/api\/entities\/([a-z0-9-]+)$/.exec(path)?.[1]
 if(id)return snapshot.entities.get(id)
 return undefined
}
export function resetSnapshotForTests(){loaded=undefined}
