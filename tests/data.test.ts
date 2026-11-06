import test from 'node:test'
import assert from 'node:assert/strict'
import { loadCatalogue, validateCatalogue, openDatabase, seed, readCatalogue } from '../scripts/catalogue.mjs'
import { createApi } from '../scripts/server.mjs'
import { ageToPosition, positionToAge, MAX_AGE } from '../shared/time'

test('time mapping is monotonic, bounded and reversible including zero',()=>{
  let previous=2
  for(const age of [0,1,100,1000,10000,70000,1000000,MAX_AGE]){
    const position=ageToPosition(age)
    assert.ok(position>=0&&position<=1&&position<previous)
    assert.ok(Math.abs(positionToAge(position)-age)<.00001)
    previous=position
  }
  assert.equal(ageToPosition(-1),1)
  assert.equal(positionToAge(2),0)
})
test('catalogue round-trips through normalized SQLite; repeated seed is idempotent',()=>{
  const db=openDatabase(':memory:')
  try {
    const input=loadCatalogue();seed(db,input);seed(db,input)
    const output=validateCatalogue(readCatalogue(db))
    assert.equal(output.entities.length,input.entities.length)
    assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(),[])
    for(const entity of input.entities) assert.deepEqual(output.entities.find(e=>e.id===entity.id),entity)
    for(const source of input.sources) assert.deepEqual({...output.sources.find(s=>s.id===source.id)},source)
    assert.throws(()=>db.prepare('INSERT INTO entity_sources VALUES (?,?)').run('missing','missing'),/FOREIGN KEY/)
  } finally {db.close()}
})
test('invalid scientific data fails closed before replacing existing rows',()=>{
  const db=openDatabase(':memory:');const original=loadCatalogue();seed(db,original)
  try {
    const missingSource=structuredClone(original);missingSource.entities[0].claims[0].sourceIds=['missing']
    assert.throws(()=>seed(db,missingSource),/source binding/)
    const reversed=structuredClone(original);reversed.entities[0].younger=9000000
    assert.throws(()=>validateCatalogue(reversed),/date interval/)
    const fakePoint=structuredClone(original);fakePoint.entities[0].places=[{label:'test',lat:100,lon:0,coordinateType:'modern',older:1,younger:0,sourceIds:['si-erectus']}]
    assert.throws(()=>validateCatalogue(fakePoint),/coordinates/)
    assert.equal(readCatalogue(db).entities.length,original.entities.length)
  } finally {db.close()}
})
test('API filters BP intervals, rejects invalid input and refuses writes',async()=>{
  const db=openDatabase(':memory:');seed(db,loadCatalogue());const api=createApi({read:async()=>readCatalogue(db),health:async()=>true})
  await new Promise<void>(resolve=>api.listen(0,'127.0.0.1',resolve))
  const address=api.address();assert.ok(address&&typeof address!=='string')
  const base=`http://127.0.0.1:${address.port}`
  try {
    const result=await fetch(`${base}/api/entities?age=70000&kind=taxon`)
    const items=await result.json();assert.equal(items.length,3)
    assert.equal((await fetch(`${base}/api/entities?age=bad`)).status,400)
    assert.equal((await fetch(`${base}/api/entities?age=-1`)).status,400)
    assert.equal((await fetch(`${base}/api/entities?age=`)).status,400)
    for(const method of ['POST','PUT','PATCH','DELETE']){
      const response=await fetch(`${base}/api/catalogue`,{method})
      assert.equal(response.status,405)
      assert.equal(response.headers.get('allow'),'GET')
    }
    assert.equal((await fetch(`${base}/api/nope`)).status,404)
  } finally {await new Promise<void>((resolve,reject)=>api.close(error=>error?reject(error):resolve()));db.close()}
})
