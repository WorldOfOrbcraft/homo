// Distances on the WGS84 ellipsoid (Karney's geodesics, Orbcraft /geodesy) for the measuring tool and the lengths of
// migration routes. The map itself is drawn on a sphere; lines are drawn along the ellipsoid's geodesic, sampled.
import {Ellipsoid,WGS84} from '@dajiaohuang/orbcraft/geodesy'
import type {LonLat} from '@dajiaohuang/orbcraft'
import type {LineString} from 'geojson'

export const wgs84=new Ellipsoid(WGS84.a,WGS84.f)
/** The mean radius of WGS84, (2a + b) / 3, in metres: the sphere the scale bar takes the map to be of. */
export const meanEarthRadius=(2*WGS84.a+WGS84.a*(1-WGS84.f))/3

export interface MeasuredLeg {distance:number;initialBearing:number}
export interface Measurement {legs:MeasuredLeg[];total:number}

/** Each leg between consecutive points as a geodesic of WGS84, metres and degrees clockwise from north. */
export function measurePath(points:readonly LonLat[]):Measurement{
  const legs:MeasuredLeg[]=[]
  for(let i=1;i<points.length;i++){
    const {distance,initialBearing}=wgs84.inverse(points[i-1],points[i])
    legs.push({distance,initialBearing:(initialBearing+360)%360})
  }
  return {legs,total:legs.reduce((sum,leg)=>sum+leg.distance,0)}
}

/** The length of a line as the sum of the WGS84 geodesics between its positions, in metres. */
export function lineLength(line:LineString):number{
  let total=0
  for(let i=1;i<line.coordinates.length;i++)total+=wgs84.inverse(line.coordinates[i-1] as LonLat,line.coordinates[i] as LonLat).distance
  return total
}

/**
 * The geodesics between consecutive points as one line, with a position at least every `step` metres (default
 * 50 km), so that a sphere's map draws the ellipsoid's path rather than its own great circle between the ends.
 */
export function geodesicLine(points:readonly LonLat[],step=50_000):LineString{
  const coordinates:LonLat[]=points.length?[points[0]]:[]
  for(let i=1;i<points.length;i++){
    const {distance,initialBearing}=wgs84.inverse(points[i-1],points[i])
    const parts=Math.min(512,Math.max(1,Math.ceil(distance/step)))
    for(let k=1;k<parts;k++)coordinates.push(wgs84.direct(points[i-1],initialBearing,distance*k/parts).position)
    coordinates.push(points[i])
  }
  return {type:'LineString',coordinates}
}

/** 1,234 km or 850 m, in the page's Chinese number style. */
export function formatDistance(metres:number):string{
  if(metres>=10_000)return Math.round(metres/1000).toLocaleString('zh-CN')+' km'
  if(metres>=1000)return (metres/1000).toLocaleString('zh-CN',{maximumFractionDigits:1})+' km'
  return Math.round(metres).toLocaleString('zh-CN')+' m'
}
