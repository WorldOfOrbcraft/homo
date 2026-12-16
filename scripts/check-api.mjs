// Offline checks of the read API: cache policy per route, ETag 304s, and the outage order
// (last good answer → complete snapshot → 503). Uses an in-memory store; never touches the database.
import assert from'node:assert/strict'
import{gzipSync}from'node:zlib'
import{createHandler}from'../server/handler.mjs'
import{Breaker,LastGood,loadSnapshot,resetSnapshotForTests}from'../server/fallback.mjs'

const index={version:1,revision:'r1',updatedAt:'2026-01-01',categories:[{id:'c',label:'C',kinds:['site']}],entities:[{id:'a',kind:'site',name:'A',regions:[],older:10,younger:0,updatedAt:'2026-01-01 00:00:00+00'}],relations:[],sources:[]}
const article={entity:index.entities[0],sources:[],revision:'e1'}
function fakeStore(){
 const store={down:false,calls:0}
 const guard=value=>async()=>{store.calls++;if(store.down)throw new Error('402');return value}
 Object.assign(store,{index:guard(index),read:guard(index),layers:guard([{id:'gshhg',name:'GSHHG'}]),entity:async id=>{store.calls++;if(store.down)throw new Error('402');return id==='a'?article:null},
  health:guard(true),politicalGeometry:guard([]),spatialGeometry:guard([])})
 return store
}
async function call(handler,path,headers={}){
 const response={statusCode:200,headers:{},body:'',setHeader(name,value){this.headers[name.toLowerCase()]=String(value)},getHeader(name){return this.headers[name.toLowerCase()]},end(body){this.body=body===undefined?'':Buffer.from(body).toString('utf8');this.ended=true},on(){},once(){},off(){},removeListener(){}}
 await handler({method:'GET',url:path,headers},response)
 return response
}
let clock=0
const make=(store,snapshot=()=>null)=>createHandler({store,snapshot,lastGood:new LastGood(),breaker:new Breaker(30_000,()=>clock)})

// Cache policies.
{
 const store=fakeStore(),handler=make(store)
 const index1=await call(handler,'/api/catalogue?view=index')
 assert.equal(index1.statusCode,200)
 assert.match(index1.headers['cache-control'],/stale-if-error=2592000/)
 assert.match(index1.headers['vercel-cdn-cache-control'],/s-maxage=21600/)
 assert.match(index1.headers['vercel-cdn-cache-control'],/stale-while-revalidate=604800/)
 const not=await call(handler,'/api/catalogue?view=index',{'if-none-match':index1.headers.etag})
 assert.equal(not.statusCode,304)
 assert.match((await call(handler,'/api/entity?id=a&v=x')).headers['vercel-cdn-cache-control'],/s-maxage=604800/)
 assert.match((await call(handler,'/api/entity?id=a')).headers['vercel-cdn-cache-control'],/s-maxage=21600/)
 assert.match((await call(handler,'/api/spatial-geometry?bp=100&bbox=-10,-10,10,10&rev=r1')).headers['vercel-cdn-cache-control'],/s-maxage=604800/)
 assert.match((await call(handler,'/api/map-layers')).headers['vercel-cdn-cache-control'],/s-maxage=21600/)
 assert.match((await call(handler,'/api/health')).headers['cache-control'],/no-store/)
 assert.match((await call(handler,'/api/entity?id=zz')).headers['cache-control'],/no-store/)
 assert.equal((await call(handler,'/api/spatial-geometry?bp=1&bbox=1,1,1,1')).statusCode,400)
 // Time buckets: bp opens the bucket and older must close it.
 let seen
 store.spatialGeometry=async parameters=>{seen=parameters;return[]}
 assert.equal((await call(handler,'/api/spatial-geometry?bp=70000&older=74999&bbox=-10,-10,10,10')).statusCode,200)
 assert.equal(seen.bp,70000);assert.equal(seen.older,74999)
 assert.equal((await call(handler,'/api/spatial-geometry?bp=70001&older=74999&bbox=-10,-10,10,10')).statusCode,400)
 assert.equal((await call(handler,'/api/spatial-geometry?bp=70000&older=80000&bbox=-10,-10,10,10')).statusCode,400)
 await call(handler,'/api/spatial-geometry?bp=70123&bbox=-10,-10,10,10');assert.equal(seen.older,undefined)
}
// Outage: last good answer first, then the breaker keeps the database untouched for 30 s.
{
 const store=fakeStore(),handler=make(store)
 await call(handler,'/api/catalogue?view=index')
 store.down=true
 const stale=await call(handler,'/api/catalogue?view=index')
 assert.equal(stale.statusCode,200);assert.equal(stale.headers['x-homo-data-source'],'last-good');assert.match(stale.headers['vercel-cdn-cache-control'],/no-store/)
 const calls=store.calls
 assert.equal((await call(handler,'/api/map-layers')).statusCode,503)
 assert.equal(store.calls,calls,'breaker open: no database call')
 clock+=31_000;store.down=false
 assert.equal((await call(handler,'/api/map-layers')).statusCode,200)
}
// Snapshot: used only when complete, never for routes it does not cover.
{
 const files={'index.json.gz':gzipSync(JSON.stringify(index)),'layers.json.gz':gzipSync('[]'),'entities.json.gz':gzipSync(JSON.stringify([article]))}
 const manifest=complete=>({version:1,complete,generatedAt:'2026-12-08T00:00:00Z',revision:'r1',counts:{entities:1},files:{index:'index.json.gz',layers:'layers.json.gz',entities:'entities.json.gz'}})
 const reader=complete=>name=>name==='manifest.json'?Buffer.from(JSON.stringify(manifest(complete))):files[name]
 resetSnapshotForTests();assert.equal(loadSnapshot(reader(false)),null)
 resetSnapshotForTests();const snapshot=loadSnapshot(reader(true));assert.ok(snapshot)
 const store=fakeStore();store.down=true
 const handler=make(store,()=>snapshot)
 const answer=await call(handler,'/api/catalogue?view=index')
 assert.equal(answer.statusCode,200);assert.equal(answer.headers['x-homo-data-source'],'snapshot');assert.equal(JSON.parse(answer.body).revision,'r1')
 assert.equal((await call(handler,'/api/entity?id=a')).statusCode,200)
 assert.equal((await call(handler,'/api/entity?id=b')).statusCode,404)
 assert.equal((await call(handler,'/api/political-geometry?bp=100&bbox=-180,-90,180,90')).statusCode,503)
 resetSnapshotForTests()
}
{
 const store=fakeStore(),handler=make(store,()=>({entities:new Map([['a',article]])}))
 const hit=await call(handler,'/api/entity?id=a&v='+encodeURIComponent(article.entity.updatedAt))
 assert.equal(hit.headers['x-homo-data-source'],'static-revision')
 assert.equal(store.calls,0)
 await call(handler,'/api/entity?id=a&v=other')
 assert.equal(store.calls,1)
 const {default:boundaries}=await import('../shared/cliopatria.json',{with:{type:'json'}})
 let excluded
 store.politicalGeometry=async options=>{excluded=options.excludedIds;return []}
 const path='/api/political-geometry?bp=100&bbox=-180,-90,180,90&withoutCliopatria='
 await call(handler,path+'outdated')
 assert.equal(excluded,undefined)
 await call(handler,path+boundaries.version)
 assert.deepEqual(excluded,boundaries.ids)
}
console.log('check-api: ok')
