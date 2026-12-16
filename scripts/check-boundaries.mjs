import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {createHash} from 'node:crypto'
import manifest from '../shared/boundaries.json' with {type:'json'}
import corpus from '../shared/cliopatria.json' with {type:'json'}
const hash = bytes => createHash('sha256').update(bytes).digest('hex')
assert.equal(manifest.version,corpus.version)
const seen=new Map(), ids=new Set()
for(const file of manifest.shards){
  const gzip=readFileSync('public'+file.url),raw=gunzipSync(gzip)
  assert.equal(hash(gzip),file.sha256)
  assert.equal(hash(raw),file.sourceSha256)
  assert.equal(gzip.length,file.bytes)
  assert.equal(raw.length,file.sourceBytes)
  assert(raw.length<=4_000_000)
  for(const {feature,older,younger} of JSON.parse(raw)){
    assert(!seen.has(feature.id) && older<=file.older && younger>=file.younger && older>=younger)
    seen.set(feature.id,{older,younger,geometry:feature.geometry})
    ids.add(feature.properties.entityId)
  }
}
assert.equal(seen.size,manifest.count)
assert.deepEqual([...ids].sort(),corpus.ids)
if(process.argv[2]){
  const input=readFileSync(process.argv[2])
  assert.equal(hash(input),manifest.version)
  for(const line of input.toString().trim().split(/\r?\n/)){
    const {id,data}=JSON.parse(line)
    for(const [index,g] of data.geometries.entries()){
      const key=id+':'+(index+1)
      assert.deepEqual(seen.get(key),{older:g.older_bp,younger:g.younger_bp,geometry:g.geometry})
      seen.delete(key)
    }
  }
  assert.equal(seen.size,0)
}
console.log('Verified',manifest.count,'boundaries in',manifest.shards.length,'shards')
