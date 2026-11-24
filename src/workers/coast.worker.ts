import{coastlineChunks,prefetchCoast}from'../geography/coastlines'
import{simplifyCoast}from'../../shared/coast'
import type{GeographySource,Bounds}from'../../shared/geography'
import{createProjection,type Camera,type ProjectionId,type Viewport}from'../../shared/map'
let active:AbortController|undefined
self.onmessage=async(event:MessageEvent<{id:number;source:GeographySource;bounds:Bounds;view:Camera;size:Viewport;projection:ProjectionId}>)=>{
 active?.abort();const controller=new AbortController();active=controller
 const{id,source,bounds,view,size,projection}=event.data
 try{const raw=await coastlineChunks(source,bounds,view.zoom,controller.signal);if(controller.signal.aborted)return
  const project=createProjection(projection,view,size)
  const shapes=raw.map(shape=>simplifyCoast(shape,.45,project));self.postMessage({id,shapes,vertices:shapes.reduce((sum,s)=>sum+s.coordinates.reduce((n,l)=>n+l.length,0),0)})
  void prefetchCoast(source,bounds,view.zoom,controller.signal).catch(()=>{/* Prefetch never replaces the current successful frame. */})
 }catch(error){if(!controller.signal.aborted)self.postMessage({id,error:error instanceof Error?error.message:'Coastline unavailable'})}
}
