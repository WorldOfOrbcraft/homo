// Page and interaction measurements against a running server (normally scripts/perf/fixture-server.mjs).
//   node scripts/perf/measure.mjs [--url http://127.0.0.1:4319] [--runs 3] [--out docs/perf/<name>.json] [--chrome <path>]
//        [--profile desktop|mobile] [--route <part of a route name or path>] [--pages-only | --interactions-only]
// Uses the installed Chrome through playwright-core (no bundled browser). Desktop: 1440×900, no throttling.
// "interactive" is the end of the last long task, often the terrain overview decoding; catalogueReady is when the catalogue is in place.
// Mobile: 390×844, 4× CPU slowdown, 1.6 Mbps / 150 ms RTT. Reported values are medians over the runs.
import{chromium}from'playwright-core'
import{writeFileSync,mkdirSync,existsSync}from'node:fs'
import{dirname}from'node:path'
const argument=(name,fallback)=>{const i=process.argv.indexOf('--'+name);return i>0?process.argv[i+1]:fallback}
const base=argument('url','http://127.0.0.1:4319'),runs=Number(argument('runs',3)),out=argument('out')
const chrome=argument('chrome',['C:/Program Files/Google/Chrome/Application/chrome.exe','/usr/bin/google-chrome','/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].find(existsSync))
const routes={
 '默认 70 ka':'/',
 '打开条目阅读窗':'/?entity=sahelanthropus-tchadensis',
 '文明史年代（公元前 500 年）':'/?age=2450',
}
const profiles={
 desktop:{viewport:{width:1440,height:900},deviceScaleFactor:1,cpu:1,network:null},
 mobile:{viewport:{width:390,height:844},deviceScaleFactor:3,isMobile:true,hasTouch:true,cpu:4,network:{downloadThroughput:1.6e6/8,uploadThroughput:750e3/8,latency:150}},
}
const median=values=>{const s=values.filter(Number.isFinite).sort((a,b)=>a-b);return s.length?s[Math.floor((s.length-1)/2)]:null}
const quantile=(values,q)=>{const s=[...values].sort((a,b)=>a-b);return s.length?s[Math.min(s.length-1,Math.floor(q*s.length))]:null}
const round=value=>value==null?null:Math.round(value*10)/10
async function open(browser,profile){
 const context=await browser.newContext({viewport:profile.viewport,deviceScaleFactor:profile.deviceScaleFactor,isMobile:profile.isMobile,hasTouch:profile.hasTouch})
 const page=await context.newPage(),cdp=await context.newCDPSession(page)
 await cdp.send('Network.enable');await cdp.send('Network.setCacheDisabled',{cacheDisabled:true})
 if(profile.cpu>1)await cdp.send('Emulation.setCPUThrottlingRate',{rate:profile.cpu})
 if(profile.network)await cdp.send('Network.emulateNetworkConditions',{offline:false,...profile.network})
 await page.addInitScript(()=>{
  const m=window.__perf={lcp:0,cls:0,longTasks:[]}
  new PerformanceObserver(list=>{for(const e of list.getEntries())m.lcp=e.startTime}).observe({type:'largest-contentful-paint',buffered:true})
  new PerformanceObserver(list=>{for(const e of list.getEntries())if(!e.hadRecentInput)m.cls+=e.value}).observe({type:'layout-shift',buffered:true})
  new PerformanceObserver(list=>{for(const e of list.getEntries())m.longTasks.push([e.startTime,e.duration])}).observe({type:'longtask',buffered:true})
 })
 return{context,page,cdp}
}
async function load(browser,profile,path){
 const{context,page}=await open(browser,profile)
 const started=Date.now()
 await page.goto(base+path,{waitUntil:'load'})
 // Quiet: no request in flight for 1.5 s, or 20 s at most.
 await page.waitForLoadState('networkidle',{timeout:20000}).catch(()=>{})
 await page.waitForTimeout(1500)
 const result=await page.evaluate(()=>{
  const m=window.__perf,fcp=performance.getEntriesByName('first-contentful-paint')[0]?.startTime??0
  const resources=performance.getEntriesByType('resource'),nav=performance.getEntriesByType('navigation')[0]
  const tbt=m.longTasks.filter(([start])=>start>=fcp).reduce((sum,[,d])=>sum+Math.max(0,d-50),0)
  const lastLong=m.longTasks.reduce((t,[s,d])=>Math.max(t,s+d),fcp)
  return{fcp,lcp:m.lcp,cls:m.cls,tbt,longTasks:m.longTasks.length,interactive:lastLong,requests:resources.length+1,
   bytes:resources.reduce((s,r)=>s+r.transferSize,nav.transferSize),apiRequests:resources.filter(r=>r.name.includes('/api/')).length,
   apiBytes:resources.filter(r=>r.name.includes('/api/')).reduce((s,r)=>s+r.transferSize,0),
   heapMB:performance.memory?performance.memory.usedJSHeapSize/1048576:null,
   // When the catalogue index finished arriving, and when the page first rendered it (builds that set the homo:catalogue mark).
   catalogueResponse:resources.find(r=>r.name.includes('/api/catalogue'))?.responseEnd??null,catalogueReady:performance.getEntriesByName('homo:catalogue')[0]?.startTime??null}
 })
 result.wallMs=Date.now()-started
 return{context,page,result}
}
// Frame times while dragging the map and the timeline, from requestAnimationFrame deltas.
async function frames(page,action){
 await page.evaluate(()=>{window.__frames=[];let last=performance.now();const tick=now=>{window.__frames.push(now-last);last=now;if(window.__recording)requestAnimationFrame(tick)};window.__recording=true;requestAnimationFrame(tick)})
 await action()
 const deltas=await page.evaluate(()=>{window.__recording=false;return window.__frames.slice(1)})
 return{frames:deltas.length,p50:round(quantile(deltas,.5)),p95:round(quantile(deltas,.95)),p99:round(quantile(deltas,.99))}
}
async function interactions(browser,profile){
 const{context,page}=await load(browser,profile,'/')
 const box=await page.locator('.world-map').boundingBox()
 const cx=box.x+box.width/2,cy=box.y+box.height/2
 const map=await frames(page,async()=>{await page.mouse.move(cx,cy);await page.mouse.down();for(let i=0;i<60;i++)await page.mouse.move(cx+Math.sin(i/6)*200,cy+Math.cos(i/9)*80);await page.mouse.up()})
 const zoom=await frames(page,async()=>{await page.mouse.move(cx,cy);for(let i=0;i<20;i++){await page.mouse.wheel(0,i<10?-120:120);await page.waitForTimeout(16)}})
 const slider=page.getByRole('slider',{name:'浏览年代'})
 let timeline=null
 if(await slider.count()){const s=await slider.first().boundingBox();timeline=await frames(page,async()=>{await page.mouse.move(s.x+s.width*.7,s.y+s.height/2);await page.mouse.down();for(let i=0;i<60;i++)await page.mouse.move(s.x+s.width*(.7-.4*i/60),s.y+s.height/2);await page.mouse.up()})}
 const requests=await page.evaluate(()=>performance.getEntriesByType('resource').filter(r=>r.name.includes('/api/spatial-geometry')).length)
 await context.close()
 return{mapDrag:map,wheelZoom:zoom,timelineDrag:timeline,spatialRequestsAfterInteraction:requests}
}
const browser=await chromium.launch({executablePath:chrome,headless:true})
const report={generatedAt:new Date().toISOString(),base,runs,pages:{},interactions:{},samples:{}}
// Filters for focused alternating measurements; without them every profile, route and interaction is measured.
const onlyProfile=argument('profile'),onlyRoute=argument('route'),pagesOnly=process.argv.includes('--pages-only'),interactionsOnly=process.argv.includes('--interactions-only')
for(const[profileName,profile]of Object.entries(profiles)){
 if(onlyProfile&&onlyProfile!==profileName)continue
 for(const[routeName,path]of Object.entries(routes)){
  if(interactionsOnly||(onlyRoute&&!routeName.includes(onlyRoute)&&path!==onlyRoute))continue
  const samples=[]
  for(let i=0;i<runs;i++){const{context,result}=await load(browser,profile,path);samples.push(result);await context.close()}
  const pick=key=>round(median(samples.map(s=>s[key])))
  report.samples[`${profileName} · ${routeName}`]=samples
  report.pages[`${profileName} · ${routeName}`]=Object.fromEntries(Object.keys(samples[0]).map(key=>[key,key==='cls'?Math.round(median(samples.map(s=>s.cls))*1000)/1000:pick(key)]))
 }
 if(pagesOnly)continue
 const samples=[];for(let i=0;i<runs;i++)samples.push(await interactions(browser,profile))
 const pickFrames=key=>Object.fromEntries(['frames','p50','p95','p99'].map(q=>[q,round(median(samples.map(s=>s[key]?.[q])))]))
 report.interactions[profileName]={mapDrag:pickFrames('mapDrag'),wheelZoom:pickFrames('wheelZoom'),timelineDrag:pickFrames('timelineDrag'),spatialRequestsAfterInteraction:median(samples.map(s=>s.spatialRequestsAfterInteraction))}
}
await browser.close()
const text=JSON.stringify(report,null,1)
if(out){mkdirSync(dirname(out),{recursive:true});writeFileSync(out,text+'\n')}
console.log(text)
