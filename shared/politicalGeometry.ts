import type {Polygon,MultiPolygon,Position} from 'geojson'

// GeoJSON exterior rings are counterclockwise; D3's spherical convention is
// clockwise. Unwrap adjacent longitudes first so a dateline crossing does not
// look like a nearly global ring in the planar winding calculation.
export function ringWinding(ring:Position[]):number {
 let previous=ring[0][0],first=previous,area=0
 for(let i=1;i<ring.length;i++){
  let lon=ring[i][0]
  while(lon-previous>180)lon-=360
  while(lon-previous< -180)lon+=360
  area+=previous*ring[i][1]-lon*ring[i-1][1]
  previous=lon
 }
 // A ring encircling a pole has no unique planar unwrapping. Do not infer it.
 if(Math.abs(previous-first)>1e-8||Math.abs(area)<1e-12)throw new Error('Ambiguous polygon winding')
 return Math.sign(area)
}
export function forD3(geometry:Polygon|MultiPolygon):Polygon|MultiPolygon {
 const polygon=(rings:Position[][])=>rings.map((ring,index)=>{
  const sign=ringWinding(ring),desired=index===0?-1:1
  return sign===desired?ring.map(p=>[...p]):ring.slice().reverse().map(p=>[...p])
 })
 return geometry.type==='Polygon'?{type:'Polygon',coordinates:polygon(geometry.coordinates)}:{type:'MultiPolygon',coordinates:geometry.coordinates.map(polygon)}
}
