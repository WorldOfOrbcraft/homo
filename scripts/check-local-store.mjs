import assert from 'node:assert/strict'
import { once } from 'node:events'
import { openLocalStore } from './local-store.mjs'
import { createApi } from './server.mjs'

for (const invalid of ['postgres://homo_reader@example.org/homo',
  'postgres://homo_writer@127.0.0.1/homo', 'postgres://homo_reader@127.0.0.1/homo?host=elsewhere']) {
  assert.throws(() => openLocalStore(invalid), /loopback/)
}
const local = openLocalStore(process.env.HOMO_LOCAL_READ_URL)
const server = createApi(local.store)
try {
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  const get = async path => {
    const response = await fetch('http://127.0.0.1:' + server.address().port + '/api/' + path)
    assert.equal(response.status, 200, path)
    assert.equal(response.headers.has('X-Homo-Data-Source'), false)
    return response.json()
  }
  assert.equal((await get('health')).status, 'ok')
  const index = await get('catalogue?view=index')
  const ids = new Set(index.entities.map(e => e.id))
  assert.ok(ids.size > 0)
  assert.equal(ids.size, index.entities.length)
  assert.ok(index.relations.every(r => ids.has(r.from) && ids.has(r.to)))
  const first = index.entities[0]
  assert.equal((await get('entities/' + first.id)).entity.name, first.name)
  const layers = await get('map-layers')
  console.log({ records: ids.size, relations: index.relations.length, layers: layers.length })
} finally {
  server.close()
  await local.close()
}
