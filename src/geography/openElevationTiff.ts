import { ByteCache, type HttpRange } from '@dajiaohuang/orbcraft/data/cache'
import { openCog } from '@dajiaohuang/orbcraft/data/geotiff'

const cache = new ByteCache<HttpRange>(32 * 1024 * 1024, range => range.bytes.byteLength)

export function openElevationTiff(url: string, cacheSize: number, signal: AbortSignal, version?: string) {
  return openCog(url, {
    blockSize: 65536,
    cacheSize,
    signal,
    range: { cache, version, conditional: true, maxReadBytes: 32_000_001, request: { credentials: 'omit' } },
  })
}
