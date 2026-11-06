import{createHash}from'node:crypto'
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
  if(!item.geometry||typeof item.geometry.type!=='string')throw new Error('Invalid geometry')
  if(item.crs&&item.crs!=='EPSG:4326')throw new Error('Only modern WGS84 coordinates supported')
  if(item.coordinate_type&&item.coordinate_type!=='modern')throw new Error('Reconstructed coordinates are not supported')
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
 const relations=edges.map(r=>({id:String(r.id),from:r.from_id,to:r.to_id,type:r.kind,explanation:r.description??'',sourceIds:[]}))
 const revision=createHash('sha256').update(JSON.stringify([rows,edges])).digest('hex').slice(0,16)
 return{version:1,timeBasis:'Approximate years before 1950 (BP); all geographic coordinates WGS84 modern.',categories,entities,sources:[...sources.values()],relations,revision,updatedAt:rows.reduce((max,e)=>dateString(e.updated_at)>max?dateString(e.updated_at):max,'')}
}
