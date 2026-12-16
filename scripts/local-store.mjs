import postgres from 'postgres'
import { createReadStore } from '../server/store.mjs'

export function openLocalStore(connection) {
  const url = new URL(connection)
  if (!['postgres:', 'postgresql:'].includes(url.protocol) ||
      url.hostname !== '127.0.0.1' || url.search || url.hash ||
      url.username !== 'homo_reader' || url.pathname !== '/homo') {
    throw new Error('Expected a loopback homo_reader connection to homo')
  }
  const sql = postgres(connection, { max: 3, connect_timeout: 5 })
  const store = createReadStore(sql, queries =>
    sql.begin('isolation level repeatable read read only', queries))
  return { store, close: () => sql.end() }
}
