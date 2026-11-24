import{createHash}from'node:crypto'
import{spatialRoles,validateSpatialItem}from'../shared/spatialGeometry.mjs'
const dateString=value=>value instanceof Date?value.toISOString():String(value??'')
export function validateEntity(entity){
 if(!entity||typeof entity.id!=='string'||!/^[a-z0-9-]+$/.test(entity.id))throw new Error('Invalid entity ID')
 if(typeof entity.name!=='string'||!entity.name.trim()||typeof entity.kind!=='string'||!entity.kind)throw new Error('Name and kind required')
 if(entity.older_bp!=null&&!Number.isFinite(entity.older_bp)||entity.younger_bp!=null&&!Number.isFinite(entity.younger_bp))throw new Error('Invalid date')
 if(entity.older_bp!=null&&entity.younger_bp!=null&&entity.older_bp<entity.younger_bp)throw new Error('Reversed date range')
 const data=entity.data??{}
 if(typeof data!=='object'||Array.isArray(data))throw new Error('Invalid entity data')
 for(const field of ['aliases','phases','geometries','media','series','references'])if(data[field]!==undefined&&!Array.isArray(data[field]))throw new Error(field+' must be an array')
 for(const reference of data.references??[])if(typeof reference.citation!=='string'||!reference.citation.trim())throw new Error('Reference citation required')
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
  }
  if(item.role==='political-boundary'){
   if(item.crs!=='EPSG:4326'||item.coordinate_type!=='modern'||!['control','claim','vassal','reconstruction'].includes(item.boundary_type)||!['Polygon','MultiPolygon'].includes(item.geometry.type))throw new Error('Invalid political boundary metadata')
   if(!Number.isSafeInteger(item.older_bp)||!Number.isSafeInteger(item.younger_bp)||item.older_bp<item.younger_bp||typeof item.description!=='string'||!item.description.trim())throw new Error('Invalid political boundary interval or description')
   const polygons=item.geometry.type==='Polygon'?[item.geometry.coordinates]:item.geometry.coordinates
   const coords=[]
   if(!Array.isArray(polygons)||!polygons.length)throw new Error('Invalid political geometry')
   for(const polygon of polygons){if(!Array.isArray(polygon)||!polygon.length)throw new Error('Invalid political geometry');for(const ring of polygon){if(!Array.isArray(ring)||ring.length<4)throw new Error('Invalid political geometry');for(const p of ring){if(!Array.isArray(p)||p.length!==2||!p.every(Number.isFinite)||Math.abs(p[0])>180||Math.abs(p[1])>90)throw new Error('Invalid political geometry');coords.push(p)}if(ring[0][0]!==ring.at(-1)[0]||ring[0][1]!==ring.at(-1)[1])throw new Error('Unclosed political geometry')}}
   const bbox=coords.reduce((b,p)=>[Math.min(b[0],p[0]),Math.min(b[1],p[1]),Math.max(b[2],p[0]),Math.max(b[3],p[1])],[180,90,-180,-90])
   if(!Array.isArray(item.bbox)||item.bbox.length!==4||!bbox.every((v,i)=>v===item.bbox[i])||Buffer.byteLength(JSON.stringify(item))>100000)throw new Error('Invalid political boundary bbox or size')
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
   const id='ref-'+createHash('sha256').update(ref.doi??ref.url??ref.citation).digest('hex').slice(0,16)
   sources.set(id,{id,title:ref.title??ref.citation,publisher:ref.citation,url:ref.url??(ref.doi?'https://doi.org/'+ref.doi:''),accessed:'',locator:'',citation:ref.citation})
   return id
  })
  const older=e.older_bp??null,younger=e.younger_bp??null
  return{id:e.id,kind:e.kind,name:e.name,scientificName:e.scientific_name??undefined,summary:e.summary??'',body:e.body??'',older,younger,dateNote:e.data.date_text??'',regions:e.data.regions??[],sourceIds,series:e.data.series??[],updatedAt:dateString(e.updated_at),
   places:(e.data.geometries??[]).filter(p=>p.geometry?.type==='Point'&&p.role==='location').map(p=>{const hasDates=Object.hasOwn(p,'older_bp')||Object.hasOwn(p,'younger_bp'),placeOlder=hasDates?p.older_bp??null:e.kind==='site'?older:null,placeYounger=hasDates?p.younger_bp??null:e.kind==='site'?younger:null;return{label:p.name??e.name,lat:p.geometry.coordinates[1],lon:p.geometry.coordinates[0],coordinateType:'modern',older:placeOlder,younger:placeYounger,dated:placeOlder!==null||placeYounger!==null,dateNote:p.date_note??p.description??'',sourceIds:[]}}),
  }
 })
 const relations=edges.map(r=>({id:String(r.id),from:r.from_id,to:r.to_id,type:r.kind,explanation:r.description??'',older:r.older_bp??null,younger:r.younger_bp??null,sourceIds:[]}))
 const revision=createHash('sha256').update(JSON.stringify([rows,edges])).digest('hex').slice(0,16)
 return{version:1,timeBasis:'Approximate years before 1950 (BP); all geographic coordinates WGS84 modern.',categories,entities,sources:[...sources.values()],relations,revision,updatedAt:rows.reduce((max,e)=>dateString(e.updated_at)>max?dateString(e.updated_at):max,'')}
}
