// The located records on the map as CSV, KML and GPX, written in the browser from what the page has already read,
// and the reader's own points read from such files. Orbcraft's /data/points reads these formats (scripts/check-tools.mjs
// reads every file written here back with it); it has no writers, so they are here. Only fields the site's public API already serves are written: names,
// modern WGS84 coordinates, the dating of each place and the bibliography of the record. Article text, summaries,
// modern haplogroup surveys, polity outlines, spatial layers and map datasets are not exported.
import {readGpx,readKml,readPointTable} from '@dajiaohuang/orbcraft/data/points'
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

const csvField=(value:string|number|boolean|null)=>{
  const text=value===null?'':String(value)
  return /[",\r\n]/.test(text)?`"${text.replaceAll('"','""')}"`:text
}
const csvColumns=['id','name','kind','place','longitude','latitude','older_bp','younger_bp','dated','date_note','sources','source_urls','page'] as const

/** RFC 4180 with a header row; several sources are joined by " | ". */
export function placesToCsv(rows:readonly ExportedPlace[]):string{
  const lines=[csvColumns.join(',')]
  for(const r of rows)lines.push([r.id,r.name,r.kind,r.place,r.longitude,r.latitude,r.olderBP,r.youngerBP,r.dated,r.dateNote,r.sources.join(' | '),r.sourceUrls.join(' | '),r.page].map(csvField).join(','))
  return lines.join('\r\n')+'\r\n'
}

const xml=(text:string)=>text.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'})[c]!)
const age=(r:ExportedPlace)=>r.dated?`${r.olderBP??'?'}–${r.youngerBP??'?'} BP`:'年代未定'
const describe=(r:ExportedPlace)=>[`${kindName(r.kind)} · ${r.place}`,age(r),r.dateNote,...r.sources.map(source=>'来源：'+source),r.page].filter(Boolean).join('\n')

/** KML 2.2: one Placemark per place, with the table's fields as ExtendedData. */
export function placesToKml(rows:readonly ExportedPlace[],title:string):string{
  const data=(r:ExportedPlace)=>([['id',r.id],['kind',r.kind],['place',r.place],['older_bp',r.olderBP],['younger_bp',r.youngerBP],['dated',r.dated],['date_note',r.dateNote],['sources',r.sources.join(' | ')],['source_urls',r.sourceUrls.join(' | ')],['page',r.page]] as const)
    .map(([name,value])=>`<Data name="${name}"><value>${xml(value===null?'':String(value))}</value></Data>`).join('')
  const marks=rows.map(r=>`<Placemark><name>${xml(r.name)}</name><description>${xml(describe(r))}</description><ExtendedData>${data(r)}</ExtendedData><Point><coordinates>${r.longitude},${r.latitude}</coordinates></Point></Placemark>`)
  return `<?xml version="1.0" encoding="UTF-8"?>\n<kml xmlns="http://www.opengis.net/kml/2.2"><Document><name>${xml(title)}</name><description>${xml(exportNotice)}</description>\n${marks.join('\n')}\n</Document></kml>\n`
}

/** GPX 1.1 waypoints. */
export function placesToGpx(rows:readonly ExportedPlace[],title:string):string{
  const points=rows.map(r=>`<wpt lat="${r.latitude}" lon="${r.longitude}"><name>${xml(r.name)}</name><cmt>${xml(age(r))}</cmt><desc>${xml(describe(r))}</desc><src>${xml(r.sources.join(' | '))}</src><link href="${xml(r.page)}"/><type>${xml(r.kind)}</type></wpt>`)
  return `<?xml version="1.0" encoding="UTF-8"?>\n<gpx version="1.1" creator="homo" xmlns="http://www.topografix.com/GPX/1/1"><metadata><name>${xml(title)}</name><desc>${xml(exportNotice)}</desc></metadata>\n${points.join('\n')}\n</gpx>\n`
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

