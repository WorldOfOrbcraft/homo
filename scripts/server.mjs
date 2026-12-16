import { createServer } from 'node:http'
import { pathToFileURL } from 'node:url'
import { createHandler } from '../server/handler.mjs'
export function createApi(store) { return createServer(createHandler({store})) }
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  let local
  if (process.env.HOMO_LOCAL_READ_URL) {
    const { openLocalStore } = await import('./local-store.mjs')
    local = openLocalStore(process.env.HOMO_LOCAL_READ_URL)
    await local.store.health()
    console.log('Homo local recovery database (partial snapshot)')
  } else {
    process.loadEnvFile('.env.local')
  }
  const server = createApi(local?.store)
  server.listen(Number(process.env.PORT ?? 4318),'127.0.0.1',() => console.log('homo API: http://127.0.0.1:'+(process.env.PORT ?? 4318)))
  for (const signal of ['SIGINT','SIGTERM']) process.on(signal,() => server.close(async () => {
    await local?.close()
    process.exit(0)
  }))
}
