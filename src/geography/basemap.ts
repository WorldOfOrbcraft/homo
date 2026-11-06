import{feature,mesh}from'topojson-client'
import type{Topology,GeometryCollection}from'topojson-specification'
import world from'world-atlas/countries-110m.json'
const topology=world as unknown as Topology<{countries:GeometryCollection}>
export const basemap={land:feature(topology,topology.objects.countries),borders:mesh(topology,topology.objects.countries,(a,b)=>a!==b)}
