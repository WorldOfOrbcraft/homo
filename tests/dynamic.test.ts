import test from 'node:test'
import assert from 'node:assert/strict'
import {createServer} from 'node:http'
import {readFileSync} from 'node:fs'
import {createHandler} from '../server/handler.mjs'
import {validateDocument} from '../server/store.mjs'
import {loadCatalogue} from '../scripts/catalogue.mjs'

test('dynamic API authenticates writes, validates bindings, detects conflicts and reads updated categories',async()=>{
  let data={...loadCatalogue(),categories:JSON.parse(readFileSync(new URL('../data/default-categories.json',import.meta.url),'utf8')),revision:1}
  const store={health:async()=>true,read:async()=>structuredClone(data),save:async(document,revision)=>{
    validateDocument(document)
    if(revision!==data.revision)return null
    data={...structuredClone(document),revision:data.revision+1}
    return {revision:data.revision,updatedAt:new Date().toISOString()}
  }}
  const server=createServer(createHandler({store,adminToken:'test-only-secret'}))
  await new Promise<void>(resolve=>server.listen(0,'127.0.0.1',resolve))
  const address=server.address();assert.ok(address&&typeof address!=='string')
  const base=`http://127.0.0.1:${address.port}`
  const write=(body,revision=1,token='test-only-secret')=>fetch(base+'/api/catalogue',{method:'PUT',headers:{'Content-Type':'application/json',Authorization:`Bearer ${token}`,'If-Match':String(revision)},body:JSON.stringify(body)})
  try{
    assert.equal((await write(data,1,'wrong')).status,401)
    const next=structuredClone(data);next.categories[0].label='人类演化资料'
    assert.equal((await write(next)).status,200)
    const read=await fetch(base+'/api/categories');assert.match(read.headers.get('cache-control')??'',/no-store/)
    assert.equal((await read.json())[0].label,'人类演化资料')
    assert.equal((await write(next)).status,409)
    const invalid=structuredClone(next);invalid.entities[0].sourceIds=['nonexistent']
    assert.equal((await write(invalid,2)).status,400)
    const duplicate=structuredClone(next);duplicate.categories[0].kinds.push('site')
    assert.equal((await write(duplicate,2)).status,400)
    assert.equal((await(await fetch(base+'/api/catalogue')).json()).revision,2)
    assert.equal((await(await fetch(base+'/api/entities?category=evolution')).json()).length,4)
    assert.equal((await(await fetch(base+'/api/entities?category=missing')).json()).length,0)
  }finally{await new Promise<void>(resolve=>server.close(()=>resolve()))}
})
