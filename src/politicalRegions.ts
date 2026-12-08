// Paths of the political layer through Orbcraft's drawRegions, loaded with the basemap module after first paint (the region
// drawing code is about 19 KB of script that the first screen does not need).
import{drawRegions}from'@dajiaohuang/orbcraft/overlays'
import type{RegionLayer}from'@dajiaohuang/orbcraft/content'
import type{GeoProjection}from'd3-geo'
import type{Feature,Polygon,MultiPolygon}from'geojson'
type PoliticalFeature=Feature<Polygon|MultiPolygon,{name:string}>
// The polities of one age as a region layer, one per feature list (the page keeps one list per age), so that Orbcraft keeps
// their paths per view (a redraw of an unmoved view projects nothing) and, on a globe, leaves out what lies off the view and
// gives d3 only the ring points the view needs.
const layers=new WeakMap<PoliticalFeature[],RegionLayer>()
function layerOf(features:PoliticalFeature[]){
  let layer=layers.get(features)
  if(!layer)layers.set(features,layer={id:'political',title:{en:'Polities'},claims:[],regions:features.map((feature,i)=>({id:String(i),name:{en:feature.properties.name},geometry:feature.geometry}))})
  return layer
}
// One path per feature, in order. Nothing is drawn: no fill and no outline are asked for.
export function politicalPaths(ctx:CanvasRenderingContext2D,projection:GeoProjection,features:PoliticalFeature[]):Path2D[]{
  return drawRegions(ctx,projection,layerOf(features),{fill:()=>null,strokeWidth:0}).map(drawn=>drawn.path)
}
