import{feature,mesh}from'topojson-client'
import type{Topology,GeometryCollection}from'topojson-specification'
import world from'world-atlas/countries-110m.json'
const topology=world as unknown as Topology<{countries:GeometryCollection}>
export const basemap={land:feature(topology,topology.objects.countries),borders:mesh(topology,topology.objects.countries,(a,b)=>a!==b)}
// The political layer's paths travel with the basemap: both are needed only once the map is up, and a module of their own
// made Rolldown split a shared chunk off the entry (one more first-screen request).
export{politicalPaths}from'../politicalRegions'
// What d3 needs of the basemap's lines and land for a view (Orbcraft's viewGeometry), with the region code it shares.
export{viewGeometry}from'@dajiaohuang/orbcraft/overlays'
