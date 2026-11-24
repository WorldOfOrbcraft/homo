import test from'node:test'
import assert from'node:assert/strict'
import{createServer}from'node:http'
import{validateEntity,asCatalogue}from'../server/entities.mjs'

test('catalogue preserves the independent BP bounds of dated relations',()=>{
 const edge={id:1,from_id:'migration',to_id:'site',kind:'documented-at'}
 const dated=asCatalogue([],[{...edge,older_bp:11600,younger_bp:11270}])
 const undated=asCatalogue([],[edge])
 assert.deepEqual([dated.relations[0].older,dated.relations[0].younger],[11600,11270])
 assert.deepEqual([undated.relations[0].older,undated.relations[0].younger],[null,null])
 assert.notEqual(dated.revision,undated.revision)
})
import{createHandler}from'../server/handler.mjs'
import{terrainParameters}from'../server/geography.mjs'
import{demTileName}from'../shared/geography'
const category={id:'evolution',kind:'category',name:'人类演化',data:{color:'#b4cb9b',kinds:['taxon'],sort_order:0}}
const entity={id:'example',kind:'taxon',category_id:'evolution',name:'示例',body:'正文第一段。\n\n正文第二段。',older_bp:100000,younger_bp:0,data:{references:[{citation:'Example publication.',url:'https://example.org/paper'}],geometries:[{name:'地点',role:'location',geometry:{type:'Point',coordinates:[120,30]}}]}}
test('two-table entities accept citation lists and reject invalid dates or coordinates',()=>{
 assert.equal(validateEntity(entity),entity)
 assert.throws(()=>validateEntity({...entity,older_bp:0,younger_bp:1}),/Reversed/)
 assert.throws(()=>validateEntity({...entity,data:{geometries:[{geometry:{type:'Point',coordinates:[181,30]}}]}}),/coordinates/)
 assert.throws(()=>validateEntity({...entity,data:{references:[{url:'https://example.org'}]}}),/citation/)
 const place=entity.data.geometries[0]
 const at=(older_bp:unknown,younger_bp:unknown)=>({...entity,data:{...entity.data,geometries:[{...place,older_bp,younger_bp}]}})
 assert.throws(()=>validateEntity(at('1000',null)),/Invalid location date/)
 assert.throws(()=>validateEntity(at(1000,2000)),/Reversed location date range/)
 assert.equal(asCatalogue([validateEntity(at(1000,null))],[]).entities[0].places[0].older,1000)
})
test('two-table rows preserve content, references and real places in the reader contract',()=>{
 const result=asCatalogue([category,entity],[])
 assert.equal(result.entities.length,1);assert.equal(result.entities[0].body,entity.body);assert.equal(result.sources[0].citation,'Example publication.')
 assert.equal(result.entities[0].places[0].lon,120)
 assert.equal(result.entities[0].places[0].dated,false)
 assert.equal(result.entities[0].places[0].older,null)
 assert.notEqual(result.revision,asCatalogue([category,{...entity,body:'改变的正文'}],[]).revision)
})
test('index conditional reads avoid retransmitting unchanged data and keep articles on demand',async()=>{
 const data=asCatalogue([category,{...entity,body:'',data:{...entity.data,references:[]}}],[]),detail={entity:asCatalogue([entity],[]).entities[0],sources:asCatalogue([entity],[]).sources,revision:'article-v1'}
 const server=createServer(createHandler({store:{index:async()=>data,entity:async(id:string)=>id===entity.id?detail:null}}));await new Promise<void>(resolve=>server.listen(0,'127.0.0.1',resolve));const address=server.address();assert.ok(address&&typeof address!=='string');const base=`http://127.0.0.1:${address.port}`
 try{const first=await fetch(base+'/api/catalogue?view=index'),tag=first.headers.get('etag')!;assert.equal((await first.json()).entities[0].body,'');const unchanged=await fetch(base+'/api/catalogue?view=index',{headers:{'If-None-Match':tag}});assert.equal(unchanged.status,304);assert.equal(await unchanged.text(),'');const article=await(await fetch(base+'/api/entity?id=example')).json();assert.equal(article.entity.body,entity.body);assert.equal(article.sources.length,1);assert.equal((await fetch(base+'/api/entity?id=missing')).status,404)}finally{await new Promise<void>(resolve=>server.close(()=>resolve()))}
})
test('geographic requests enforce WGS84 axis order, bounded images and deterministic DEM names',()=>{
 const result=terrainParameters(new URL('http://localhost/api/terrain?bbox=100,-10,120,10&width=1024&height=768'))
 assert.equal(result.searchParams.get('bbox'),'-10,100,10,120')
 assert.throws(()=>terrainParameters(new URL('http://localhost/api/terrain?bbox=120,0,100,10')),/Invalid/)
 assert.equal(demTileName(-.2,103.5,30),'Copernicus_DSM_COG_10_S01_00_E103_00_DEM')
 assert.equal(demTileName(38.2,45.1,90),'Copernicus_DSM_COG_30_N38_00_E045_00_DEM')
})
test('site API is read-only, dynamically filters categories and validates geographic access',async()=>{
 const data=asCatalogue([category,entity],[]),server=createServer(createHandler({store:{read:async()=>data,layers:async()=>[],health:async()=>true}}))
 await new Promise<void>(resolve=>server.listen(0,'127.0.0.1',resolve));const address=server.address();assert.ok(address&&typeof address!=='string');const base=`http://127.0.0.1:${address.port}`
 try{
  for(const method of['POST','PUT','PATCH','DELETE'])assert.equal((await fetch(base+'/api/catalogue',{method})).status,405)
  assert.equal((await(await fetch(base+'/api/entities?category=evolution&age=70000')).json()).length,1)
  assert.equal((await fetch(base+'/api/entities?age=bad')).status,400)
  assert.equal((await fetch(base+'/api/terrain?bbox=invalid')).status,400)
  assert.equal((await fetch(base+'/api/dem?lat=0&lon=0&resolution=30')).status,416)
  assert.deepEqual(await(await fetch(base+'/api/map-layers')).json(),[])
 }finally{await new Promise<void>(resolve=>server.close(()=>resolve()))}
})
