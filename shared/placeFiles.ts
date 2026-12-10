// The located records on the map as CSV, KML and GPX, written in the browser from what the page has already read,
// and the reader's own points read from such files, both with Orbcraft's /data/points (scripts/check-tools.mjs reads
// every file written here back with its readers). The writers add nothing of their own: the notice below goes in as the
// KML document's description and the GPX metadata's desc, and the CSV carries the fields alone, as before. Only fields
// the site's public API already serves are written: names, modern WGS84 coordinates, the dating of each place and the
// bibliography of the record. Article text, summaries, modern haplogroup surveys, polity outlines, spatial layers and
// map datasets are not exported.
import {readGpx,readKml,readPointTable,writeDelimited,writeGpxWaypoints,writeKmlPoints} from '@dajiaohuang/orbcraft/data/points'
import type {Entity,Source} from './model'

export interface ExportedPlace {
  id:string; name:string; kind:string; place:string; longitude:number; latitude:number;
  olderBP:number|null; youngerBP:number|null; dated:boolean; dateNote:string;
  sources:string[]; sourceUrls:string[]; page:string;
}

const kindNames:Record<string,string>={site:'遗址',taxon:'分类单元',specimen:'标本','ancient-sample':'古 DNA 样本',culture:'考古学文化',population:'人群',language:'语言',ethnicity:'族群',migration:'迁徙'}
export const kindName=(kind:string)=>kindNames[kind]??kind

/**
 * The places of the given records that the map shows at this age: a dated place inside its own window, and an
 * undated place only for the selected record (as shared/dispersals.ts mapLocations decides).
 */
export function placesOnMap(entities:readonly Entity[],sources:readonly Source[],age:number,selected:string|null,origin:string):ExportedPlace[]{
  const byId=new Map(sources.map(source=>[source.id,source]))
  const rows:ExportedPlace[]=[]
  for(const entity of entities)for(const place of entity.places){
    const inside=place.dated?(place.older===null||age<=place.older)&&(place.younger===null||age>=place.younger):selected===entity.id
    if(!inside)continue
    const cited=(place.sourceIds.length?place.sourceIds:entity.sourceIds).map(id=>byId.get(id)).filter((source):source is Source=>!!source)
    rows.push({id:entity.id,name:entity.name,kind:entity.kind,place:place.label,longitude:place.lon,latitude:place.lat,
      olderBP:place.older,youngerBP:place.younger,dated:place.dated,dateNote:place.dateNote||entity.dateNote||'',
      sources:cited.map(source=>source.citation||source.title),sourceUrls:cited.map(source=>source.url).filter(Boolean),
      page:`${origin}/?entity=${encodeURIComponent(entity.id)}`})
  }
  return rows
}

export const exportNotice='Homo 人类图谱导出：坐标为现代 WGS84（EPSG:4326）经纬度，指材料出土或报告的现代位置，不是古地理重建；年代为距今年数（BP，1950 年为 0），是该地点材料的年代窗口，不表示连续占据。引用请注明各条的原始文献。'

const csvColumns=['id','name','kind','place','longitude','latitude','older_bp','younger_bp','dated','date_note','sources','source_urls','page']

/** RFC 4180 with a header row (CRLF, the last record too); several sources are joined by " | ". `bom` starts the text with
 * U+FEFF, which spreadsheet programs take as UTF-8 and the readers skip. A coordinate of -0 is written 0, as the KML and
 * GPX writers write it (writeDelimited keeps -0 in a cell). */
const unsigned=(value:number)=>value===0?0:value
export function placesToCsv(rows:readonly ExportedPlace[],options:{bom?:boolean}={}):string{
  return writeDelimited([csvColumns,...rows.map(r=>[r.id,r.name,r.kind,r.place,unsigned(r.longitude),unsigned(r.latitude),r.olderBP,r.youngerBP,r.dated,r.dateNote,r.sources.join(' | '),r.sourceUrls.join(' | '),r.page])],{bom:options.bom})
}

const age=(r:ExportedPlace)=>r.dated?`${r.olderBP??'?'}–${r.youngerBP??'?'} BP`:'年代未定'
const describe=(r:ExportedPlace)=>[`${kindName(r.kind)} · ${r.place}`,age(r),r.dateNote,...r.sources.map(source=>'来源：'+source),r.page].filter(Boolean).join('\n')
const point=(r:ExportedPlace)=>({type:'Point' as const,coordinates:[r.longitude,r.latitude]})

// Quotes and apostrophes (the bibliography's names have them) are written as &quot; and &apos;, the bytes the site's
// own writers wrote before Orbcraft's; the readers give back the same text either way.
const quoteEntities=true

/** KML 2.2: one Placemark per place, with the table's fields as ExtendedData; the notice is the document's description. */
export function placesToKml(rows:readonly ExportedPlace[],title:string):string{
  return writeKmlPoints(rows.map(r=>({type:'Feature' as const,geometry:point(r),properties:{name:r.name,description:describe(r),id:r.id,kind:r.kind,place:r.place,
    older_bp:r.olderBP,younger_bp:r.youngerBP,dated:r.dated,date_note:r.dateNote,sources:r.sources.join(' | '),source_urls:r.sourceUrls.join(' | '),page:r.page}})),
  {name:title,description:exportNotice,quoteEntities})
}

/** GPX 1.1 waypoints; the notice is the metadata's desc. */
export function placesToGpx(rows:readonly ExportedPlace[],title:string):string{
  return writeGpxWaypoints(rows.map(r=>({type:'Feature' as const,geometry:point(r),properties:{name:r.name,cmt:age(r),desc:describe(r),src:r.sources.join(' | '),links:[r.page],type:r.kind}})),
    {creator:'homo',metadata:{name:title,desc:exportNotice},quoteEntities})
}

export interface ImportedPoint {name:string;position:[number,number]}
const coordinate=([lon,lat]:[number,number])=>`${Math.abs(lat).toFixed(3)}°${lat<0?'S':'N'} ${Math.abs(lon).toFixed(3)}°${lon<0?'W':'E'}`
/** Point features of a CSV/TSV, GPX or KML file as named positions; lines, areas and bad rows are counted, not kept. */
export function importPoints(text:string,fileName:string):{points:ImportedPoint[];skipped:number}{
  const lower=fileName.toLowerCase()
  const features=lower.endsWith('.gpx')?readGpx(text).features:lower.endsWith('.kml')?readKml(text).features:(()=>{const table=readPointTable(text,{invalid:'skip'});return Object.assign(table.features,{rejected:table.rejected.length})})()
  const points:ImportedPoint[]=[];let skipped=(features as {rejected?:number}).rejected??0
  for(const feature of features){
    if(feature.geometry?.type!=='Point'){skipped++;continue}
    const [lon,lat]=feature.geometry.coordinates,properties=feature.properties??{}
    const name=[properties.name,properties.label,properties.title,properties.id,feature.id].find(value=>typeof value==='string'&&value.trim()||typeof value==='number')
    points.push({name:name===undefined?coordinate([lon,lat]):String(name),position:[lon,lat]})
  }
  return {points,skipped}
}

