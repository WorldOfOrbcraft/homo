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
 * A handle leaving the cache is closed (a no-op for range-backed handles; their block cache is then released
 * with the handle), and a handle whose open or read failed is dropped so the next request opens it again.
 */
export function elevationTiffs(maxEntries: number, cacheSize: number, version?: string) {
  const handles = ByteCache.count<ElevationTiff>(maxEntries, { onEvict: tiff => { void Promise.resolve(tiff.close()).catch(() => undefined) } })
  const key = (url: string) => ({ resource: url, version: version ?? '', part: '' })
  return {
    /** Read through the handle for `url`; any failure, including an abort, drops the handle. */
    async read<T>(url: string, signal: AbortSignal, use: (tiff: ElevationTiff) => Promise<T>): Promise<T> {
      try {
        return await use(await handles.get(key(url), load => openElevationTiff(url, cacheSize, load, version), { signal }))
      } catch (error) {
        handles.delete(key(url))
        throw error
      }
    },
  }
}
