import { ByteCache } from '@dajiaohuang/orbcraft/data/cache'
import { fetchVerifiedJson } from '@dajiaohuang/orbcraft/data/verified'
import type { PoliticalFeature } from './AtlasMap'
import manifest from '../shared/boundaries.json'

type Row = { younger: number; older: number; feature: PoliticalFeature }
const shards = new ByteCache<{ rows: Row[]; size: number }, string>(32_000_000, item => item.size)
export const boundaryVersion = manifest.version

export async function boundariesAt(bp: number, signal: AbortSignal) {
  const needed = manifest.shards.filter(file => file.younger <= bp && file.older >= bp)
  const batches = await Promise.all(needed.map(file => shards.get(file.sha256, async signal => ({
    rows: await fetchVerifiedJson<Row[]>(file, { maximumBytes: 4_000_000, signal }),
    size: file.sourceBytes * 3,
  }), {signal})))
  return batches.flatMap(({ rows }) => rows.filter(row => row.younger <= bp && bp <= row.older)
    .map(row => row.feature))
}
