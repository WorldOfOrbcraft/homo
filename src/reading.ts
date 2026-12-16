import { ByteCache } from '@dajiaohuang/orbcraft/data/cache'
import { fetchVerified } from '@dajiaohuang/orbcraft/data/verified'
import type { Article, Catalogue } from '../shared/model'
import type { GeographySource } from '../shared/geography'
import { expandSourceLink } from '../shared/sourceLink.mjs'
import release from '../shared/reading.json'

type File = typeof release.index
type Directory = {byId: Record<string, number>; chunks: File[]}
type GeometryFile = File & {older:number; younger:number}
export const edition = release
const cache = new ByteCache<{value:unknown;size:number},string>(32_000_000, x => x.size)

async function read<T>(file: File, signal?: AbortSignal): Promise<T> {
  const item = await cache.get(file.sha256, async shared => {
    const raw = await fetchVerified(file, {signal:shared,maximumBytes:12_000_000,timeoutMs:30000})
    const value:unknown = JSON.parse(new TextDecoder().decode(raw),(key,v:unknown) =>
      key==='url' && typeof v==='string' ? expandSourceLink(v) : v)
    return {value,size:raw.byteLength*2}
  },{signal})
  return item.value as T
}
export async function loadIndex(signal:AbortSignal){
  const data=await read<Catalogue>(release.index,signal)
  if(data.version!==1 || data.revision!==release.revision || data.entities.length!==release.entities)
    throw Error('目录版本不匹配')
  return data
}
export const loadLayers=(signal:AbortSignal)=>read<GeographySource[]>(release.layers,signal)
export async function readArticle(id:string,signal?:AbortSignal){
  const directory=await read<Directory>(release.directory,signal)
  const file=Object.hasOwn(directory.byId,id) && directory.chunks[directory.byId[id]]
  const article=file && (await read<Article[]>(file,signal)).find(item=>item.entity.id===id)
  if(!article)throw Error('此版本未收录该条目')
  return article
}
export async function geometryAt<T>(kind:'political'|'spatial',younger:number,older:number,signal:AbortSignal){
  type Row={feature:T;older:number;younger:number;bbox?:number[]}
  const files:GeometryFile[]=release[kind]
  const chunks=await Promise.all(files.filter(f=>f.older>=younger&&f.younger<=older).map(f=>read<Row[]>(f,signal)))
  return chunks.flat().filter(r=>r.older>=younger&&r.younger<=older)
}
