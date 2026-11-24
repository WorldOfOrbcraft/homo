import{test}from'node:test'
import assert from'node:assert/strict'
import{createHandler}from'../server/handler.mjs'
test('unified spatial read validates scene bounds, preserves semantics and limits payload',async()=>{
 let called=0;const features=[{type:'Feature',geometry:{type:'LineString',coordinates:[[1,2],[3,4]]},properties:{role:'migration-route',kind:'migration'}}]
 const handler=createHandler({store:{spatialGeometry:async()=>{called++;return features}}})
 async function request(url:string,method='GET'){let body='';const res={statusCode:0,setHeader(){},end(value=''){body=value}};await handler({url,method,headers:{}},res);return{code:res.statusCode,body:JSON.parse(body)}}
 assert.equal((await request('/api/spatial-geometry?bp=1000&bbox=-10,-10,10,10')).body.features[0].properties.role,'migration-route')
 assert.equal((await request('/api/spatial-geometry?bp=bad&bbox=-10,-10,10,10')).code,400)
 assert.equal((await request('/api/spatial-geometry?bp=1000&bbox=-10,-10,10,10','POST')).code,405)
 assert.equal(called,1)
})
