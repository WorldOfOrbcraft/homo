import { readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { gunzipSync } from 'node:zlib'
import assert from 'node:assert/strict'
import release from '../shared/reading.json' with {type:'json'}
import corpus from '../shared/cliopatria.json' with {type:'json'}
const hash=data=>createHash('sha256').update(data).digest('hex')
function verifyReading(){
  const paths=new Set()
  function read(file){
    assert.equal(file.url,'/reading/'+file.sha256.slice(0,24)+'.json.gz')
    const packed=readFileSync('public'+file.url)
    assert.equal(hash(packed),file.sha256)
    assert.equal(packed.length,file.bytes)
    const raw=gunzipSync(packed,{maxOutputLength:12000000})
    assert.equal(hash(raw),file.sourceSha256)
    assert.equal(raw.length,file.sourceBytes)
    paths.add(file.url)
    return JSON.parse(raw)
  }
  const index=read(release.index), {byId,chunks}=read(release.directory)
  assert.equal(index.revision,release.revision)
  assert.equal(index.entities.length,release.entities)
  assert(read(release.layers).length)
  const ids=new Map(index.entities.map(entity=>[entity.id,entity]))
  assert.equal(ids.size,release.entities)
  assert(corpus.ids.every(id=>ids.has(id)))
  const seen=new Set()
  chunks.forEach((chunk,i)=>{
    for(const {entity,sources} of read(chunk)){
      assert(!seen.has(entity.id)&&ids.has(entity.id))
      assert.equal(byId[entity.id],i)
      assert.equal(ids.get(entity.id).updatedAt,entity.updatedAt)
      assert(entity.sourceIds.every(id=>sources.some(s=>s.id===id)))
      seen.add(entity.id)
    }
  })
  assert.equal(seen.size,release.articles)
  assert.equal(Object.keys(byId).length,seen.size)
  assert(index.entities.every(e=>e.kind==='category'||seen.has(e.id)))
  for(const file of [...release.spatial,...release.political]){
    for(const row of read(file)){
      assert(ids.has(row.feature.properties.entityId))
      assert(row.younger>=file.younger && row.older<=file.older && row.older>=row.younger)
    }
  }
  // release.archive marks the labelled partial archive built from the 2026-11-08 catalogue (docs/snapshot-after-recovery.md); a
  // complete snapshot has archive false. Every shard is verified either way; the flag only says which kind of release is served.
  const kind=release.archive?'partial archive (archive: true, catalogue as of '+release.asOf.slice(0,10)+'; expected until a complete Neon snapshot replaces it)':'complete snapshot'
  console.log('Reading release: '+seen.size+' records, '+paths.size+' files verified; '+kind)
  return paths
}
export const readingFiles=verifyReading()
