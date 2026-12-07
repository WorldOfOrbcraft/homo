import{coastlineChunks,prefetchCoast}from'../geography/coastlines'
import{simplifyCoast}from'../../shared/coast'
import type{MultiLineString}from'geojson'
import type{GeographySource,Bounds}from'../../shared/geography'
import{createProjection,type Camera,type ProjectionId,type Viewport}from'../../shared/map'
import{LatestRequestGate,serveWorkerRpc}from'@dajiaohuang/orbcraft/render/worker'
// A prefetch outlives its reply; the next request aborts it.
const prefetches=new LatestRequestGate()
// The page cancels a superseded request after posting the newer one, so tile loads both need keep running.
serveWorkerRpc<{source:GeographySource;bounds:Bounds;view:Camera;size:Viewport;projection:ProjectionId},{shapes:MultiLineString[];vertices:number}>(async({source,bounds,view,size,projection},{signal})=>{
 const prefetch=prefetches.begin()
 const raw=await coastlineChunks(source,bounds,view.zoom,signal);signal.throwIfAborted()
 const project=createProjection(projection,view,size)
 const shapes=raw.map(shape=>simplifyCoast(shape,.45,project))
 void prefetchCoast(source,bounds,view.zoom,prefetch.controller.signal).catch(()=>{/* Prefetch never replaces the current successful frame. */})
 return{shapes,vertices:shapes.reduce((sum,s)=>sum+s.coordinates.reduce((n,l)=>n+l.length,0),0)}
},{errorMessage:error=>error instanceof Error?error.message:'Coastline unavailable'})
