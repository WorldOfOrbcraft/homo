import{test}from'node:test'
import assert from'node:assert/strict'
import{validateEntity}from'../server/entities.mjs'
import{validateSpatialGeometry}from'../shared/spatialGeometry.mjs'
test('spatial authoring enforces dates, role, modern coordinates, bounds and finite geometry',()=>{
 const item={role:'migration-route',crs:'EPSG:4326',coordinate_type:'modern',older_bp:10000,younger_bp:9000,description:'Supported route hypothesis',bbox:[1,2,3,4],geometry:{type:'LineString',coordinates:[[1,2],[3,4]]}}
 const entity={id:'route-test',name:'Route',kind:'migration',data:{geometries:[item]}}
 assert.equal(validateEntity(entity),entity)
 for(const patch of[{older_bp:null},{younger_bp:11000},{bbox:[0,0,3,4]},{coordinate_type:'reconstructed'},{geometry:{type:'LineString',coordinates:[[181,2],[3,4]]}},{description:''}])assert.throws(()=>validateEntity({...entity,data:{geometries:[{...item,...patch}]}}))
 assert.throws(()=>validateSpatialGeometry({type:'Polygon',coordinates:[[[0,0],[1,0],[1,1],[0,1]]]}))
 assert.deepEqual(validateSpatialGeometry({type:'LineString',coordinates:[[179,20],[-179,20]]}),[-179,20,179,20])
})
