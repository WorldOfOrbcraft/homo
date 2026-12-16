import{createHash}from'node:crypto'
import{bboxMatches,collectPositions,positionsBbox,spatialRoles,validateSpatialItem}from'../shared/spatialGeometry.mjs'
const POLITICAL_MESSAGES={line:'Invalid political geometry',position:'Invalid political geometry',unclosed:'Unclosed political geometry'}
const dateString=value=>value instanceof Date?value.toISOString():String(value??'')
const hasText=value=>typeof value==='string'&&value.trim().length>0
const ageBases=new Set(['radiometric','calibrated-14c','stratigraphic','astrochronologic','molecular-clock','modelled','historical','editorial-window'])
const eventKinds=new Set(['extinction','bottleneck','radiation','origin','climate','volcanic','impact','sea-level','admixture','cultural-transition','epidemic','dispersal','anoxia'])
const refKey=ref=>ref.doi??ref.url??ref.citation
const dispersalSubjects=new Set(['taxon','population','ancestry','haplogroup','language','culture','technology'])
const routeStatuses=new Set(['evidenced-waypoints','inferred','schematic'])
const validPosition=p=>Array.isArray(p)&&p.length===2&&p.every(Number.isFinite)&&Math.abs(p[0])<=180&&Math.abs(p[1])<=90
const validAnchor=p=>p?.kind==='place'&&validPosition(p.position)

function resolveDispersal(data,refs,sourceIds){
 const {legs,dispersal_subject:subject}=data
 if(!Array.isArray(legs)||!legs.length||!hasText(subject?.id)||!dispersalSubjects.has(subject.kind))return
 const resolved=[],ids=new Set()
 for(const leg of legs){
  if(!leg)continue
  const {id,reference,locator,from,to,via,time,route,routeStatus,frame,mode,corridorKm}=leg
  if(!hasText(id)||ids.has(id)||!hasText(reference)||!hasText(locator)||frame!=='present-day'||!routeStatuses.has(routeStatus))continue
  if(!validAnchor(from)||!validAnchor(to)||via!==undefined&&(!Array.isArray(via)||!via.every(validAnchor)))continue
  if(!Number.isFinite(time?.older)||!Number.isFinite(time?.younger)||time.older<time.younger||!ageBases.has(time.basis))continue
  if(route!==undefined&&(route?.type!=='LineString'||!Array.isArray(route.coordinates)||route.coordinates.length<2||!route.coordinates.every(validPosition)))continue
  if(routeStatus==='evidenced-waypoints'&&!via?.length&&!route||corridorKm!==undefined&&(!Number.isFinite(corridorKm)||corridorKm<=0)||mode!==undefined&&!['overland','coastal','maritime','unknown'].includes(mode))continue
  const index=refs.findIndex(ref=>refKey(ref)===reference)
  if(index<0)continue
  ids.add(id)
  resolved.push({id,from,to,via,time,route,routeStatus,frame,mode,corridorKm,sourceId:sourceIds[index],locator})
 }
 return{subjectId:subject.id,subjectKind:subject.kind,legs:resolved}
}

function validMeasure(measure){
 if(!measure||![measure.metric,measure.scope,measure.unit,measure.method,measure.reference,measure.locator].every(hasText))return false
 const {value,low,high}=measure,numbers=[value,low,high].filter(n=>n!==undefined)
 return numbers.length>0&&numbers.every(Number.isFinite)&&!(low>high||value<low||value>high)
}

function resolveEvent(event,refs,sourceIds){
 if(!eventKinds.has(event?.kind)||!ageBases.has(event.basis))return undefined
 const measures=[]
 for(const measure of Array.isArray(event.measures)?event.measures:[]){
  if(!validMeasure(measure))continue
  const {reference,...fields}=measure
  const index=refs.findIndex(ref=>refKey(ref)===reference)
  if(index>=0)measures.push({...fields,sourceId:sourceIds[index]})
 }
 return{kind:event.kind,basis:event.basis,measures}
}

function validateGeneticData({id,kind,older_bp:older,younger_bp:younger},data){
 if(!['haplogroup','haplogroup-survey','ancestry','ancient-sample','admixture'].includes(kind))return
 if(!data.references?.length)throw new Error('Genetic records require a bibliography')
 if(kind==='haplogroup'){
  const {marker,treeVersion,parentId,tmrca,formed}=data.haplogroup??{}
  if(!['Y','mtDNA'].includes(marker)||!hasText(treeVersion)||parentId!==undefined&&(!hasText(parentId)||parentId===id))throw new Error('Invalid haplogroup metadata')
  for(const interval of [tmrca,formed]){
   if(interval===undefined)continue
   if(!Number.isFinite(interval?.older)||!Number.isFinite(interval?.younger)||interval.older<interval.younger||interval.basis!=='molecular-clock')throw new Error('Invalid haplogroup age')
  }
 }
 if(kind==='ancestry'){
  const {samples,method}=data.ancestry??{}
  if(!Array.isArray(samples)||!samples.length||!samples.every(hasText)||!hasText(method))throw new Error('Ancestry requires a defining sample set and method')
 }
 if(kind==='haplogroup-survey'){
  const {marker,sampleSize,coverage,method,frequencies}=data.haplogroup_survey??{}
  if(older!=null||younger!=null||!['Y','mtDNA'].includes(marker)||!Number.isSafeInteger(sampleSize)||sampleSize<1||!hasText(coverage)||!hasText(method)||!Array.isArray(frequencies)||!frequencies.length)throw new Error('Invalid modern haplogroup survey')
  if(frequencies.some(row=>!hasText(row?.haplogroup)||!Number.isFinite(row.percent)||row.percent<0||row.percent>100)||new Set(frequencies.map(row=>row.haplogroup)).size!==frequencies.length)throw new Error('Invalid haplogroup survey frequencies')
  if((data.geometries??[]).some(place=>place.role==='location'&&(place.older_bp!=null||place.younger_bp!=null)))throw new Error('Modern survey locations cannot be placed on the historical timeline')
 }
 if(kind==='ancient-sample'){
  const {ageBasis,siteId,yDNA,mtDNA}=data.ancient_sample??{}
  if(!ageBases.has(ageBasis)||older==null&&younger==null||[siteId,yDNA,mtDNA].some(value=>value!==undefined&&!hasText(value)))throw new Error('Invalid ancient sample metadata')
 }
}
export function validateEntity(entity){
 if(!entity||typeof entity.id!=='string'||!/^[a-z0-9-]+$/.test(entity.id))throw new Error('Invalid entity ID')
 if(typeof entity.name!=='string'||!entity.name.trim()||typeof entity.kind!=='string'||!entity.kind)throw new Error('Name and kind required')
 if(entity.older_bp!=null&&!Number.isFinite(entity.older_bp)||entity.younger_bp!=null&&!Number.isFinite(entity.younger_bp))throw new Error('Invalid date')
 if(entity.older_bp!=null&&entity.younger_bp!=null&&entity.older_bp<entity.younger_bp)throw new Error('Reversed date range')
 const data=entity.data??{}
 if(typeof data!=='object'||Array.isArray(data))throw new Error('Invalid entity data')
 for(const field of ['aliases','phases','geometries','media','series','references'])if(data[field]!==undefined&&!Array.isArray(data[field]))throw new Error(field+' must be an array')
 for(const reference of data.references??[])if(typeof reference.citation!=='string'||!reference.citation.trim())throw new Error('Reference citation required')
 validateGeneticData(entity,data)
 if(entity.kind==='specimen'&&(!data.references?.length||!hasText(data.date_text)))throw new Error('Specimens require a bibliography and a date note')
 if(data.legs!==undefined){
  const dispersal=resolveDispersal(data,data.references??[],[])
  if(entity.kind!=='migration'||!Array.isArray(data.legs)||data.legs.length&&dispersal?.legs.length!==data.legs.length)throw new Error('Invalid migration legs or missing bibliography locator')
 }
 if(data.event!==undefined){
  const event=resolveEvent(data.event,data.references??[],[])
  if(!event||!Number.isFinite(entity.older_bp)||!Number.isFinite(entity.younger_bp)||!data.references?.length)throw new Error('Invalid event metadata')
  const measures=data.event.measures
  if(measures!==undefined&&(!Array.isArray(measures)||event.measures.length!==measures.length))throw new Error('Event measures require a scope, method and located bibliography entry')
 }
 for(const item of data.geometries??[]){
  if(spatialRoles.includes(item.role))validateSpatialItem(item)
  if(!item.geometry||typeof item.geometry.type!=='string')throw new Error('Invalid geometry')
  if(item.crs&&item.crs!=='EPSG:4326')throw new Error('Only modern WGS84 coordinates supported')
  if(item.coordinate_type&&item.coordinate_type!=='modern')throw new Error('Reconstructed coordinates are not supported')
  if(item.role==='location'){
   const {older_bp:older,younger_bp:younger}=item
   if((older!=null&&!Number.isFinite(older))||(younger!=null&&!Number.isFinite(younger)))throw new Error('Invalid location date')
   if(older!=null&&younger!=null&&older<younger)throw new Error('Reversed location date range')
   if(item.geometry.type!=='Point')throw new Error('Location geometry must be a Point')
   if(item.location_note!==undefined&&!hasText(item.location_note))throw new Error('Invalid location note')
  }
  if(item.role==='political-boundary'){
   if(item.crs!=='EPSG:4326'||item.coordinate_type!=='modern'||!['control','claim','vassal','reconstruction'].includes(item.boundary_type)||!['Polygon','MultiPolygon'].includes(item.geometry.type))throw new Error('Invalid political boundary metadata')
   if(!Number.isSafeInteger(item.older_bp)||!Number.isSafeInteger(item.younger_bp)||item.older_bp<item.younger_bp||typeof item.description!=='string'||!item.description.trim())throw new Error('Invalid political boundary interval or description')
   const polygons=item.geometry.type==='Polygon'?[item.geometry.coordinates]:item.geometry.coordinates
   const coords=[]
   if(!Array.isArray(polygons)||!polygons.length)throw new Error('Invalid political geometry')
   for(const polygon of polygons){if(!Array.isArray(polygon)||!polygon.length)throw new Error('Invalid political geometry');for(const ring of polygon)collectPositions(ring,coords,{minimum:4,closed:true,messages:POLITICAL_MESSAGES})}
   if(!bboxMatches(positionsBbox(coords),item.bbox)||Buffer.byteLength(JSON.stringify(item))>100000)throw new Error('Invalid political boundary bbox or size')
  }
  if(item.geometry.type==='Point'){const[cx,cy]=item.geometry.coordinates??[];if(!Number.isFinite(cx)||!Number.isFinite(cy)||Math.abs(cx)>180||Math.abs(cy)>90)throw new Error('Invalid point coordinates')}
 }
 return entity
}
export function asCatalogue(rows,edges){
 const categories=rows.filter(e=>e.kind==='category').sort((a,b)=>(a.data.sort_order??0)-(b.data.sort_order??0)).map(e=>({id:e.id,label:e.name,color:e.data.color??'#6ddab1',kinds:e.data.kinds??[]}))
 const sources=new Map()
 const entities=rows.filter(e=>!['category','dataset'].includes(e.kind)).sort((a,b)=>(b.older_bp??-Infinity)-(a.older_bp??-Infinity)||a.name.localeCompare(b.name)).map(e=>{
  const refs=e.data.references??[],sourceIds=refs.map(ref=>{
   const id='ref-'+createHash('sha256').update(refKey(ref)).digest('hex').slice(0,16)
   sources.set(id,{id,title:ref.title??ref.citation,publisher:ref.citation,url:ref.url??(ref.doi?'https://doi.org/'+ref.doi:''),accessed:'',locator:'',citation:ref.citation})
   return id
  })
  const older=e.older_bp??null,younger=e.younger_bp??null
  return{id:e.id,kind:e.kind,name:e.name,scientificName:e.scientific_name??undefined,summary:e.summary??'',body:e.body??'',older,younger,dateNote:e.data.date_text??'',regions:e.data.regions??[],aliases:Array.isArray(e.data.aliases)?e.data.aliases.filter(a=>typeof a==='string'):[],sourceIds,series:e.data.series??[],updatedAt:dateString(e.updated_at),
   haplogroup:e.data.haplogroup??undefined,haplogroupSurvey:e.data.haplogroup_survey??undefined,ancestry:e.data.ancestry??undefined,ancientSample:e.data.ancient_sample??undefined,
   event:resolveEvent(e.data.event,refs,sourceIds),
   dispersal:e.kind==='migration'?resolveDispersal(e.data,refs,sourceIds):undefined,
   places:(e.data.geometries??[]).filter(p=>p.geometry?.type==='Point'&&p.role==='location').map(p=>{const hasDates=Object.hasOwn(p,'older_bp')||Object.hasOwn(p,'younger_bp'),inheritsDate=['site','ancient-sample'].includes(e.kind),placeOlder=hasDates?p.older_bp??null:inheritsDate?older:null,placeYounger=hasDates?p.younger_bp??null:inheritsDate?younger:null;return{label:p.name??e.name,lat:p.geometry.coordinates[1],lon:p.geometry.coordinates[0],coordinateType:'modern',older:placeOlder,younger:placeYounger,dated:placeOlder!==null||placeYounger!==null,dateNote:p.date_note??p.description??'',locationNote:hasText(p.location_note)?p.location_note:undefined,sourceIds:[]}}),
  }
 })
 const relations=edges.map(r=>({id:String(r.id),from:r.from_id,to:r.to_id,type:r.kind,explanation:r.description??'',older:r.older_bp??null,younger:r.younger_bp??null,sourceIds:[]}))
 const revision=createHash('sha256').update(JSON.stringify([rows,edges])).digest('hex').slice(0,16)
 return{version:1,timeBasis:'Approximate years before 1950 (BP); all geographic coordinates WGS84 modern.',categories,entities,sources:[...sources.values()],relations,revision,updatedAt:rows.reduce((max,e)=>dateString(e.updated_at)>max?dateString(e.updated_at):max,'')}
}
