// Input is the original staged Cliopatria v0.2.1 import, not a database dump.
import { readFileSync, mkdirSync, writeFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { gzipSync } from 'node:zlib'
import assert from 'node:assert/strict'

const source = readFileSync(process.argv[2] ?? '.local/focus-data/cliopatria-full.ndjson')
const hash = data => createHash('sha256').update(data).digest('hex')
const ids = new Set(), groups = new Map()
const root = 'public/boundaries/'
let count = 0
for (const line of source.toString().trim().split(/\r?\n/)) {
  const {id, name, data} = JSON.parse(line)
  assert(/^cliopatria-[0-9a-f]{20}$/.test(id) && !ids.has(id))
  ids.add(id)
  for (const [i, g] of data.geometries.entries()) {
    const { older_bp: older, younger_bp: younger } = g
    assert(g.crs === 'EPSG:4326' && g.coordinate_type === 'modern' && g.role === 'political-boundary')
    assert(g.boundary_type === 'reconstruction' && ['MultiPolygon','Polygon'].includes(g.geometry.type))
    assert(Number.isInteger(older) && Number.isInteger(younger) && older >= younger)
    // Store once, grouped by duration and start. No duplication across calendar slices.
    const span = 2 ** Math.ceil(Math.log2(Math.max(32, older - younger + 1)))
    const key = span + '-' + Math.floor(younger/span)
    if (!groups.has(key)) groups.set(key, [])
    groups.get(key).push({ older, younger, feature: {
      type:'Feature', id:id+':'+(i+1), geometry:g.geometry,
      properties:{entityId:id,name,boundaryType:g.boundary_type,description:g.description,sourceRow:g.cliopatria_row}
    } })
    count++
  }
}
assert.equal(ids.size,1637)
assert.equal(count,13797)
mkdirSync(root,{recursive:true})
const shards = []
function emit(rows) {
  const raw = Buffer.from(JSON.stringify(rows))
  if (raw.length > 4_000_000 && rows.length > 1) {
    const mid = rows.length >> 1
    emit(rows.slice(0,mid))
    emit(rows.slice(mid))
    return
  }
  const gzip = gzipSync(raw,{level:9})
  const sha256 = hash(gzip)
  const url = '/boundaries/'+sha256.slice(0,24)+'.json.gz'
  writeFileSync('public'+url,gzip)
  shards.push({url,sha256,bytes:gzip.length,sourceSha256:hash(raw),sourceBytes:raw.length,
    younger:Math.min(...rows.map(r=>r.younger)),older:Math.max(...rows.map(r=>r.older))})
}
for(const rows of groups.values()) emit(rows.sort((a,b)=>a.younger-b.younger))
const version = hash(source)
writeFileSync('shared/cliopatria.json',JSON.stringify({ version, ids:[...ids].sort() },null,1)+'\n')
writeFileSync('shared/boundaries.json', JSON.stringify({version,count,shards,
  attribution:'Seshat Global History Databank, Cliopatria v0.2.1. Converted to BP, staged geometry grouped by time. CC BY 4.0.',
  license:'https://creativecommons.org/licenses/by/4.0/',source:'https://github.com/Seshat-Global-History-Databank/cliopatria/tree/v0.2.1'},null,1)+'\n')
console.log(count,shards.length,shards.reduce((n,s)=>n+s.bytes,0))
