// What the migration panel lists: one row per migration that has drawn routes, with its time span, the length of its
// routes, how well its routes are evidenced and where it runs. All of it is read from the catalogue's own records; a row
// never adds a leg, a date or a place. Lengths are the WGS84 length of the stored route polylines (as the map tools give
// them): how long the line is, not how far anyone walked.
import {legLine,type Dispersal,type DispersalSubjectKind,type RouteStatus} from '@dajiaohuang/orbcraft/content'
import type {LonLat} from '@dajiaohuang/orbcraft'
import {lineLength} from './measure'

export const routeStatusLabels:Record<RouteStatus,string>={'evidenced-waypoints':'有证据的途经点',inferred:'推断路线',schematic:'仅示意','endpoints-only':'仅端点有据'}
export const subjectKindLabels:Record<string,string>={migration:'仅年代记录',taxon:'类群',population:'人群',ancestry:'祖源成分',haplogroup:'单倍群',language:'语言',culture:'考古文化',technology:'技术'}
export const subjectKindLabel=(kind:DispersalSubjectKind)=>subjectKindLabels[kind]??kind
export const modeLabels:Record<string,string>={overland:'陆路',coastal:'沿岸',maritime:'海上',unknown:'方式未定'}

export interface MigrationRow {
  id:string;name:string;subjectKind:DispersalSubjectKind
  /** The earliest start and the latest end over its legs, years before 1950. */
  older:number;younger:number
  legs:number;statuses:Partial<Record<RouteStatus,number>>;modes:string[]
  /** Whether any route of it is drawn on the map. A migration the catalogue records only with its dates has none, and says so. */
  routed:boolean
  /** Metres along the stored routes, summed over the legs. */
  lengthM:number
  /** West, south, east, north in degrees; the west edge may be below -180 or the east edge above 180 for a route that crosses the date line. */
  bbox:[number,number,number,number]|null
}
export type MigrationState='before'|'active'|'after'

/** Longitudes continued across the antimeridian (a route that goes from 170°E to 170°W reads 170 … 190), so a box around them is narrow. */
export function unwrapLongitudes(points:readonly LonLat[]):LonLat[]{
 const out:LonLat[]=[];let shift=0,previous:number|null=null
 for(const [lon,lat] of points){
  if(previous!==null){const jump=lon-previous;if(jump>180)shift-=360;else if(jump<-180)shift+=360}
  previous=lon;out.push([lon+shift,lat])
 }
 return out
}
function extend(box:[number,number,number,number]|null,points:readonly LonLat[]):[number,number,number,number]|null{
 for(const [lon,lat] of points){
  if(!Number.isFinite(lon)||!Number.isFinite(lat))continue
  box=box?[Math.min(box[0],lon),Math.min(box[1],lat),Math.max(box[2],lon),Math.max(box[3],lat)]:[lon,lat,lon,lat]
 }
 return box
}

/** A catalogue record of kind `migration`: what a row needs when the record has no dispersal legs. */
export interface MigrationRecord {id:string;name:string;older:number|null;younger:number|null}

export function migrationRows(dispersals:readonly Dispersal[],records:readonly MigrationRecord[]=[]):MigrationRow[]{
 const rows:MigrationRow[]=[]
 for(const dispersal of dispersals){
  if(!dispersal.legs.length)continue
  let older=-Infinity,younger=Infinity,lengthM=0
  const path:LonLat[]=[]
  const statuses:MigrationRow['statuses']={},modes=new Set<string>()
  for(const leg of dispersal.legs){
   older=Math.max(older,leg.time.older);younger=Math.min(younger,leg.time.younger)
   statuses[leg.routeStatus]=(statuses[leg.routeStatus]??0)+1
   modes.add(leg.mode??'unknown')
   if(leg.route)lengthM+=lineLength(leg.route)
   path.push(...(legLine(leg).coordinates as LonLat[]))
  }
  // The legs in their order, continued across the antimeridian as one path: a route from 170°E to 170°W reads 170 … 190, so
  // its box is 20° wide, not 340°. A leg that starts far from where the last one ended starts a new continuation.
  const box=extend(null,unwrapLongitudes(path))
  rows.push({id:dispersal.id,name:dispersal.title.zh??dispersal.title.en??dispersal.id,subjectKind:dispersal.subjectKind,older,younger,legs:dispersal.legs.length,statuses,modes:[...modes],routed:true,lengthM,bbox:box})
 }
 // Records with dates but no routes are listed as such, so the panel also reads an edition whose routes are missing; a record without a
 // dated span has nothing to place on the axis and is left out.
 const drawn=new Set(rows.map(row=>row.id))
 for(const record of records){
  if(drawn.has(record.id)||record.older===null||record.younger===null)continue
  rows.push({id:record.id,name:record.name,subjectKind:'migration',older:record.older,younger:record.younger,legs:0,statuses:{},modes:[],routed:false,lengthM:0,bbox:null})
 }
 // Oldest first, then by name, so the list does not change order when the age moves.
 return rows.sort((a,b)=>b.older-a.older||a.name.localeCompare(b.name,'zh'))
}

/** Where a migration stands at an age: before it starts, under way (progress 0 to 1 along its whole time span, a display convention) or over. */
export function migrationAt(row:Pick<MigrationRow,'older'|'younger'>,age:number):{state:MigrationState;progress:number}{
 if(age>row.older)return {state:'before',progress:0}
 if(age<row.younger)return {state:'after',progress:1}
 const span=row.older-row.younger
 return {state:'active',progress:span>0?(row.older-age)/span:1}
}

/** The ages a replay walks through, oldest to youngest, and how many years each second covers for a replay of `seconds`. */
export function replayPlan(row:Pick<MigrationRow,'older'|'younger'>,seconds:number){
 const span=Math.max(0,row.older-row.younger)
 return {from:row.older,to:row.younger,yearsPerSecond:seconds>0?span/seconds:span}
}

/** Where the replay is after `elapsedMs` of a replay that began at `age`: the age, and whether it has reached the end. */
export function replayStep(age:number,elapsedMs:number,plan:ReturnType<typeof replayPlan>):{age:number;done:boolean}{
 const next=age-plan.yearsPerSecond*Math.min(elapsedMs,100)/1000
 return next<=plan.to?{age:plan.to,done:true}:{age:next,done:false}
}

export function filterRows(rows:readonly MigrationRow[],options:{kinds?:ReadonlySet<string>;activeAt?:number|null}):MigrationRow[]{
 return rows.filter(row=>(!options.kinds?.size||options.kinds.has(row.subjectKind))&&(options.activeAt==null||migrationAt(row,options.activeAt).state==='active'))
}

/** The kinds present among the rows, with how many rows each has, most common first. */
export function kindCounts(rows:readonly MigrationRow[]):{kind:string;count:number}[]{
 const counts=new Map<string,number>()
 for(const row of rows)counts.set(row.subjectKind,(counts.get(row.subjectKind)??0)+1)
 return [...counts].map(([kind,count])=>({kind,count})).sort((a,b)=>b.count-a.count||a.kind.localeCompare(b.kind))
}
