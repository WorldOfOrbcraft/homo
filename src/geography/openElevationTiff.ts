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

type ElevationTiff = Awaited<ReturnType<typeof openElevationTiff>>

/** Opened TIFF handles bounded by count; their block reads already share the byte-budgeted range cache above.
 * Concurrent opens of one URL share a load, which is aborted only when every caller has aborted.
 */
export function elevationTiffs(maxEntries: number, cacheSize: number, version?: string) {
  const handles = new ByteCache<ElevationTiff>(Number.POSITIVE_INFINITY, () => 0, { maxEntries })
  const key = (url: string) => ({ resource: url, version: version ?? '', part: '' })
  return {
    open: (url: string, signal: AbortSignal) => handles.get(key(url), load => openElevationTiff(url, cacheSize, load, version), { signal }),
    /** Forget a handle whose read failed so the next request opens it again. */
    forget: (url: string) => { handles.delete(key(url)) },
  }
}
