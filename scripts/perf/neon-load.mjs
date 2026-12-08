// Modelled daily Neon load before and after CDN caching of the read API. A deterministic simulation of the
// browser's request schedule against a single CDN region; it is an estimate from the code paths, not a
// measurement (Vercel keeps about an hour of request logs on this plan and Neon usage was not readable).
//   node scripts/perf/neon-load.mjs [--json]
// Neon keeps a compute awake for SUSPEND_S after its last query; awake time is the union of those windows.
import{spatialWindow}from'../../shared/spatialGeometry.mjs'
const SUSPEND_S=300,DAY=86400,LIVE_S=21600
const scenarios={
 'one idle tab open 24 h':{visits:[{start:0,minutes:1440,yearChanges:0,pans:0,articles:0}]},
 'one tab in active use 8 h':{visits:[{start:9*3600,minutes:480,yearChanges:120,pans:240,articles:20}]},
 '50 visits × 5 min':{visits:Array.from({length:50},(_,i)=>({start:Math.round((i+0.5)*DAY/50),minutes:5,yearChanges:20,pans:10,articles:3}))},
 '300 visits × 5 min':{visits:Array.from({length:300},(_,i)=>({start:Math.round((i+0.5)*DAY/300),minutes:5,yearChanges:20,pans:10,articles:3}))},
}
// Request schedule of one visit, as [seconds, url] pairs. The default view (70 ka, world box) is shared by all visitors.
// The year moves as a timeline drag (a random walk of up to ±3,000 years per change from 70 ka); pans land on random
// 1° boxes, which the after policy widens to the 10° grid; articles are drawn from 2,337 entries.
function* visit({start,minutes,yearChanges,pans,articles},random,{catalogueEvery,layersEvery,year:name,box}){
 const end=start+minutes*60
 for(let t=start;t<end;t+=catalogueEvery)yield[t,'/api/catalogue?view=index']
 for(let t=start;t<end;t+=layersEvery)yield[t,'/api/map-layers']
 yield[start,`/api/spatial-geometry?bp=${name(70000)}&bbox=world`]
 let bp=70000
 for(let i=0;i<yearChanges;i++){bp=Math.max(0,Math.round(bp+(random()*2-1)*3000));yield[start+(i+1)/(yearChanges+1)*(end-start),`/api/spatial-geometry?bp=${name(bp)}&bbox=world`]}
 for(let i=0;i<pans;i++)yield[start+random()*(end-start),`/api/spatial-geometry?bp=${name(70000)}&bbox=${box(Math.floor(random()*360),Math.floor(random()*180))}`]
 for(let i=0;i<articles;i++)yield[start+random()*(end-start),`/api/entity?id=${Math.floor(random()*2337)}`]
}
const policies={
 before:{catalogueEvery:15,layersEvery:30,year:bp=>bp,box:(x,y)=>x+','+y,ttl:()=>0},
 after:{catalogueEvery:600,layersEvery:1800,year:bp=>{const w=spatialWindow(bp);return w.younger+'&older='+w.older},box:(x,y)=>Math.floor(x/10)+','+Math.floor(y/10),ttl:url=>url.startsWith('/api/map-layers')?LIVE_S:url.startsWith('/api/catalogue')?LIVE_S:7*DAY},
}
function simulate(scenario,policy){
 let seed=1;const random=()=>(seed=(seed*16807)%2147483647)/2147483647
 const requests=scenario.visits.flatMap(v=>[...visit(v,random,policy)]).sort((a,b)=>a[0]-b[0])
 const cachedUntil=new Map(),queries=[]
 for(const[t,url]of requests){
  // A stale-while-revalidate hit still revalidates once in the background: one query per expiry.
  if((cachedUntil.get(url)??-1)>t)continue
  cachedUntil.set(url,t+policy.ttl(url));queries.push(t)
 }
 let awake=0,until=-Infinity
 for(const t of queries){const from=Math.max(t,until);until=t+SUSPEND_S;if(until>from)awake+=until-from}
 return{requests:requests.length,queries:queries.length,awakeHours:+(awake/3600).toFixed(2)}
}
const rows=Object.entries(scenarios).map(([name,scenario])=>({scenario:name,before:simulate(scenario,policies.before),after:simulate(scenario,policies.after)}))
if(process.argv.includes('--json'))console.log(JSON.stringify(rows,null,1))
else{
 console.log('| 场景 | 浏览器请求 | 库查询 前→后 | 计算唤醒小时 前→后 |\n| --- | ---: | ---: | ---: |')
 for(const r of rows)console.log(`| ${r.scenario} | ${r.before.requests}→${r.after.requests} | ${r.before.queries}→${r.after.queries} (${Math.round((r.after.queries/r.before.queries-1)*100)}%) | ${r.before.awakeHours}→${r.after.awakeHours} (${Math.round((r.after.awakeHours/r.before.awakeHours-1)*100)}%) |`)
}
