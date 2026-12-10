// Registers the site's extended projections (shared/map.ts) from a chunk of their own, once, on the page's thread.
// Workers do not import this: a dynamic import in a classic worker bundle would be inlined into it.
import {extendedIds,projectionReady,type ProjectionId} from '../shared/map'

let loading:Promise<void>|undefined
/** Resolves once createProjection takes the id; at once for the core ones. */
export function loadProjection(id:ProjectionId):Promise<void>{
  if(projectionReady(id))return Promise.resolve()
  return loading??=import('@dajiaohuang/orbcraft/projections').then(module=>{
    const missing=extendedIds.filter(id=>!projectionReady(id))
    if(missing.length)module.registerExtendedProjections([...missing])
  },error=>{loading=undefined;throw error})
}
