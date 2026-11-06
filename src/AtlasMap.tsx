import { useEffect, useRef } from 'react'
import L from 'leaflet'
import { feature } from 'topojson-client'
import type { Topology, GeometryCollection } from 'topojson-specification'
import world from 'world-atlas/countries-110m.json'
import type { Entity } from '../shared/model'
import 'leaflet/dist/leaflet.css'
const topology=world as unknown as Topology<{countries:GeometryCollection}>
const land=feature(topology,topology.objects.countries)
// Leaflet joins raw longitudes across the whole map at the antimeridian.
// Unwrap each polygon ring so adjacent vertices stay on the same world copy.
for(const country of land.features){
  const geometry=country.geometry
  const polygons=geometry.type==='MultiPolygon'?geometry.coordinates:geometry.type==='Polygon'?[geometry.coordinates]:[]
  for(const polygon of polygons)for(const ring of polygon){
    for(let i=1;i<ring.length;i++){
      while(ring[i][0]-ring[i-1][0]>180)ring[i][0]-=360
      while(ring[i][0]-ring[i-1][0]<-180)ring[i][0]+=360
    }
  }
}
export function AtlasMap({entities,age,selected,onSelect}:{entities:Entity[];age:number;selected:string|null;onSelect:(id:string)=>void}) {
  const container=useRef<HTMLDivElement>(null)
  const markers=useRef<L.LayerGroup|null>(null)
  useEffect(()=>{
    if(!container.current)return
    const instance=L.map(container.current,{center:[16,54],zoom:2,minZoom:1,maxZoom:7,zoomControl:false,attributionControl:false,maxBounds:[[-85,-210],[85,210]],maxBoundsViscosity:.8})
    L.geoJSON(land,{style:{color:'#334b45',weight:.65,fillColor:'#243d35',fillOpacity:1},interactive:false}).addTo(instance)
    L.control.zoom({position:'bottomright'}).addTo(instance)
    const grid=L.layerGroup().addTo(instance)
    for(let lat=-60;lat<=60;lat+=30)L.polyline([[lat,-180],[lat,180]],{color:'#a0b6a3',weight:.5,opacity:.1,interactive:false}).addTo(grid)
    for(let lon=-180;lon<=180;lon+=30)L.polyline([[-80,lon],[80,lon]],{color:'#a0b6a3',weight:.5,opacity:.1,interactive:false}).addTo(grid)
    markers.current=L.layerGroup().addTo(instance)
    const observer=new ResizeObserver(()=>instance.invalidateSize());observer.observe(container.current)
    return()=>{observer.disconnect();instance.remove();markers.current=null}
  },[])
  useEffect(()=>{
    const layer=markers.current;if(!layer)return
    layer.clearLayers()
    for(const e of entities)for(const place of e.places.filter(p=>p.older>=age&&p.younger<=age)){
      const label=document.createElement('span');label.textContent=`${e.name} · ${place.label}`
      L.circleMarker([place.lat,place.lon],{radius:selected===e.id?9:6,color:'#d2dfaa',fillColor:'#d2dfaa',fillOpacity:.7,weight:2}).bindTooltip(label).on('click',()=>onSelect(e.id)).addTo(layer)
    }
  },[entities,age,selected,onSelect])
  return <div ref={container} className="world-map" role="region" aria-label="可拖动缩放的世界地图，现代海岸参考；记录也可通过左侧目录访问"/>
}
