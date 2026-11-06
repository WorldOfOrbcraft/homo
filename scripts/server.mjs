import { createServer } from 'node:http'
import { pathToFileURL } from 'node:url'
import { createHandler } from '../server/handler.mjs'
export function createApi(store) { return createServer(createHandler({store})) }
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  process.loadEnvFile('.env.local')
  const server = createApi()
  server.listen(Number(process.env.PORT ?? 4318),'127.0.0.1',() => console.log('homo API: http://127.0.0.1:'+(process.env.PORT ?? 4318)))
  for (const signal of ['SIGINT','SIGTERM']) process.on(signal,() => server.close(() => process.exit(0)))
}
