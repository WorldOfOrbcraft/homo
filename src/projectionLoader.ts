// Registers one of the site's extended projections (shared/map.ts) from a chunk of its own, once, on the page's thread:
// Orbcraft's /projections/<id> entry carries that projection alone (its definition and frame), so choosing Mollweide
// loads Mollweide and nothing of the other catalogue maps. Workers do not import this: a dynamic import in a classic
// worker bundle would be inlined into it.
import {projectionReady,type ExtendedProjectionId,type ProjectionId} from '../shared/map'

const entries:Record<ExtendedProjectionId,()=>Promise<{register():void}>>={
  'mollweide':()=>import('@dajiaohuang/orbcraft/projections/mollweide'),
  'azimuthal-equal-area':()=>import('@dajiaohuang/orbcraft/projections/azimuthal-equal-area'),
  'azimuthal-equidistant':()=>import('@dajiaohuang/orbcraft/projections/azimuthal-equidistant'),
}
const loading=new Map<ProjectionId,Promise<void>>()
/** Resolves once createProjection takes the id; at once for the core ones. */
export function loadProjection(id:ProjectionId):Promise<void>{
  if(projectionReady(id))return Promise.resolve()
  let pending=loading.get(id)
  if(!pending){
    pending=entries[id as ExtendedProjectionId]().then(module=>module.register(),error=>{loading.delete(id);throw error})
    loading.set(id,pending)
  }
  return pending
}
