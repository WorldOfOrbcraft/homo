export const iceExtentRoles={
 optimal:'ice-extent-area',
 min:'minimum-ice-extent-area',
 max:'maximum-ice-extent-area',
}
export const isIceScenario=value=>typeof value==='string'&&Object.hasOwn(iceExtentRoles,value)
export const spatialRoles=['migration-route','distribution','cultural-area','language-area','religion-area','model-activity-area',...Object.values(iceExtentRoles)]
// Shared by spatial records and political boundaries; each caller keeps its own messages and limits.
// Check one line or ring of [longitude,latitude] positions and append them to `points`.
export function collectPositions(coords,points,{minimum,closed=false,maximumPoints=Infinity,messages}){
 if(!Array.isArray(coords)||coords.length<minimum)throw Error(messages.line)
 for(const p of coords){if(!Array.isArray(p)||p.length!==2||!p.every(Number.isFinite)||Math.abs(p[0])>180||Math.abs(p[1])>90)throw Error(messages.position);points.push(p);if(points.length>maximumPoints)throw Error(messages.tooLarge)}
 if(closed&&(coords[0][0]!==coords.at(-1)[0]||coords[0][1]!==coords.at(-1)[1]))throw Error(messages.unclosed)
}
export const positionsBbox=points=>points.reduce((b,p)=>[Math.min(b[0],p[0]),Math.min(b[1],p[1]),Math.max(b[2],p[0]),Math.max(b[3],p[1])],[180,90,-180,-90])
export const bboxMatches=(bbox,declared)=>Array.isArray(declared)&&declared.length===4&&bbox.every((v,i)=>v===declared[i])
const SPATIAL_MESSAGES={line:'Invalid spatial line',position:'Invalid spatial coordinates',tooLarge:'Spatial geometry too large',unclosed:'Unclosed spatial ring'}
export function validateSpatialGeometry(geometry){
 if(!geometry||!['LineString','MultiLineString','Polygon','MultiPolygon'].includes(geometry.type))throw Error('Unsupported spatial geometry')
 const points=[]
 const line=(coords,ring=false)=>collectPositions(coords,points,{minimum:ring?4:2,closed:ring,maximumPoints:50000,messages:SPATIAL_MESSAGES})
 const polygon=coords=>{if(!Array.isArray(coords)||!coords.length)throw Error('Empty spatial polygon');for(const ring of coords)line(ring,true)}
 const c=geometry.coordinates
 if(geometry.type==='LineString')line(c)
 else{if(!Array.isArray(c)||!c.length)throw Error('Empty spatial geometry');if(geometry.type==='MultiLineString')for(const l of c)line(l);else if(geometry.type==='Polygon')polygon(c);else for(const p of c)polygon(p)}
 return positionsBbox(points)
}
export function validateSpatialItem(item){
 if(!spatialRoles.includes(item.role))throw Error('Unknown spatial role')
 if(item.crs!=='EPSG:4326'||item.coordinate_type!=='modern')throw Error('Spatial records require modern WGS84')
 if(!Number.isFinite(item.older_bp)||!Number.isFinite(item.younger_bp)||item.older_bp<item.younger_bp)throw Error('Spatial records require an explicit valid time interval')
 if(typeof item.description!=='string'||!item.description.trim())throw Error('Spatial description required')
 if(item.role==='migration-route'&&!['LineString','MultiLineString'].includes(item.geometry?.type))throw Error('Migration routes require lines')
 if(item.role.endsWith('-area')&&!['Polygon','MultiPolygon'].includes(item.geometry?.type))throw Error('Area records require polygons')
 const bbox=validateSpatialGeometry(item.geometry)
 if(!bboxMatches(bbox,item.bbox))throw Error('Spatial bbox must match geometry')
 return item
}
// Time buckets for spatial requests. A request names a bucket (bp = its younger edge, older = its older edge) and
// returns every geometry whose interval overlaps it; the browser then keeps the ones valid in the displayed year,
// so dragging the timeline inside a bucket needs no request and every viewer of a bucket shares one cached answer.
export function spatialWindow(bp){
 const size=Math.abs(bp)<30000?1000:Math.abs(bp)<130000?5000:Math.abs(bp)<1000000?25000:100000
 const younger=Math.floor(bp/size)*size
 return{younger,older:younger+size-1}
}
// Whether a feature's [older, younger] interval (BP, both ends included) contains the year.
export const validAt=(older,younger,bp)=>typeof older==='number'&&typeof younger==='number'&&older>=bp&&younger<=bp
