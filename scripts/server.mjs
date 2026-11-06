import { createServer } from 'node:http'
import { pathToFileURL } from 'node:url'
import { openDatabase, readCatalogue, seed, loadCatalogue } from './catalogue.mjs'
export function createApi(db) {
  return createServer((req, res) => {
    const url = new URL(req.url, 'http://localhost')
    res.setHeader('Content-Type','application/json; charset=utf-8')
    res.setHeader('X-Content-Type-Options','nosniff')
    const send = (status, body) => { res.writeHead(status); res.end(JSON.stringify(body)) }
    if (req.method !== 'GET') return send(405,{error:'Read-only API'})
    try {
      if (url.pathname === '/api/health') return send(200,{status:'ok',schemaVersion:1})
      if (url.pathname === '/api/catalogue') return send(200,readCatalogue(db))
      if (url.pathname === '/api/entities') {
        const rawAge = url.searchParams.get('age'), age = rawAge === null ? null : Number(rawAge)
        if (age !== null && (rawAge.trim() === '' || !Number.isFinite(age) || age < 0)) return send(400,{error:'age must be a non-negative BP number'})
        const kind = url.searchParams.get('kind'), q = (url.searchParams.get('q') ?? '').toLocaleLowerCase()
        return send(200,readCatalogue(db).entities.filter(e => (!kind || e.kind===kind) && (age===null || e.older>=age && e.younger<=age) && `${e.name} ${e.scientificName ?? ''} ${e.regions.join(' ')}`.toLocaleLowerCase().includes(q)))
      }
      return send(404,{error:'Not found'})
    } catch { return send(500,{error:'Database read failed'}) }
  })
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const db = openDatabase()
  // Explicit db:seed is the only operation which replaces catalogue data.
  if (!db.prepare("SELECT value FROM metadata WHERE key='version'").get()) seed(db,loadCatalogue())
  const server = createApi(db)
  server.listen(Number(process.env.PORT ?? 4318),'127.0.0.1',() => console.log('homo API: http://127.0.0.1:'+(process.env.PORT ?? 4318)))
  for (const signal of ['SIGINT','SIGTERM']) process.on(signal,() => server.close(() => {db.close();process.exit(0)}))
}
