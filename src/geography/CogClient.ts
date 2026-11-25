import { ByteCache, HttpRangeReader, type HttpRange } from '@dajiaohuang/orbcraft/data/cache'
import { BaseClient, BaseResponse } from 'geotiff'

const ranges = new ByteCache<HttpRange>(32 * 1024 * 1024, range => range.bytes.byteLength)

class RangeResponse extends BaseResponse {
  private readonly range: HttpRange

  constructor(range: HttpRange) {
    super()
    this.range = range
  }

  get status() {
    return 206
  }

  getHeader(name: string) {
    switch (name.toLowerCase()) {
      case 'content-range': return `bytes ${this.range.start}-${this.range.end}/${this.range.total}`
      case 'content-length': return String(this.range.bytes.length)
      case 'etag': return this.range.etag ?? undefined
      default: return undefined
    }
  }

  async getData() {
    return this.range.bytes.buffer
  }
}

/** Read public DEM and release-specific ETOPO data through the bounded range proxy. */
export class CogClient extends BaseClient {
  private readonly reader: HttpRangeReader

  constructor(url: string, version?: string) {
    super(url)
    this.reader = new HttpRangeReader(url, { version, cache: ranges, request: { credentials: 'omit' } })
  }

  async request(options: RequestInit = {}): Promise<BaseResponse> {
    const range = new Headers(options.headers).get('range')
    const match = /^bytes=(\d+)-(\d+)$/.exec(range ?? '')
    if (!match) throw new Error('COG requests require a byte range')
    return new RangeResponse(await this.reader.read(Number(match[1]), Number(match[2]), options.signal ?? undefined))
  }
}
