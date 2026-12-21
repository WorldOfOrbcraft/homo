// Interaction and layout checks of the timeline against a running build (normally the fixture server, scripts/perf/fixture-server.mjs):
//   node scripts/check-timeline-browser.mjs [--url http://127.0.0.1:4319] [--shots dir] [--chrome <path>]
// Desktop: two band rows, the density of dated places, wheel zoom about the pointer, Shift + wheel pan, + and − keys and the
// dragged cursor. Phone (touch): one band row, a two-finger pinch that scales the window about the fingers and leaves the
// age alone, a one-finger drag of the cursor and the toolbar swipe that folds and opens the timeline. Fails (exit 1) on
// the first broken expectation or page error.
import { writeFileSync } from 'node:fs'
import { openBrowserCheck } from './open-browser-check.mjs'
import assert from'node:assert/strict'
import{settledScreenshot}from'@dajiaohuang/orbcraft/site'
const { base, shots, browser } = await openBrowserCheck()
const desktop={viewport:{width:1440,height:900},deviceScaleFactor:1}
const mobile={viewport:{width:390,height:844},deviceScaleFactor:2,isMobile:true,hasTouch:true}
async function open(profile,path){
 const context=await browser.newContext(profile),page=await context.newPage(),errors=[]
 page.on('pageerror',error=>errors.push(error.message));page.on('console',message=>{if(message.type()==='error'&&!/Failed to load resource/.test(message.text()))errors.push(message.text())})
 await page.goto(base+path,{waitUntil:'load'});await page.waitForLoadState('networkidle',{timeout:30000}).catch(()=>{})
 // The catalogue has arrived once the timeline lists ranges.
 await page.locator('.time-range').first().waitFor({timeout:30000})
 await page.waitForTimeout(500)
 return{context,page,errors}
}
let checks=0;const ok=(value,message)=>{assert.ok(value,message);checks++}
const param=(page,key)=>new URL(page.url()).searchParams.get(key)
const windowOf=page=>({older:Number(param(page,'older')),younger:Number(param(page,'younger'))})
const span=window=>window.older-window.younger
// The URL is written after the change settles (the full state 120 ms after the last change).
const settle=page=>page.waitForTimeout(400)
const shoot=async(page,file)=>{const settled=await settledScreenshot(page,{},{timeoutMs:4000});writeFileSync(file,settled?.bytes??await page.screenshot())}
// The age at a share across the axis, for a linear window.
const ageAt=(window,share)=>window.older-share*span(window)
async function axisBox(page){const box=await page.locator('.time-axis').boundingBox();return{...box,inner:box.width-24,left:box.x+12}}

{const{context,page,errors}=await open(desktop,'/?age=70000')
 const axis=page.locator('.time-axis')
 ok(await axis.evaluate(element=>element.getBoundingClientRect().height)===78,'the wide axis is 78 px tall')
 ok(await page.locator('.timeline').evaluate(element=>element.getBoundingClientRect().height)===230,'the wide timeline is 230 px tall')
 ok(await page.locator('.timeline').evaluate(element=>element.querySelector('.timeline-caption').getBoundingClientRect().bottom<=element.getBoundingClientRect().bottom-1),'the wide timeline holds its caption')
 ok(await page.locator('.time-ranges').evaluate(element=>element.getBoundingClientRect().height)===72,'the wide range strip holds three 24 px lanes')
 const ranks=await page.locator('.time-band').evaluateAll(groups=>[...new Set(groups.map(group=>group.dataset.rank))])
 ok(ranks.length===2&&ranks.includes('epoch')&&ranks.includes('age'),'two band rows on a wide screen, epochs over stages: '+ranks)
 const density=await page.locator('.time-density').getAttribute('d')
 ok(density&&density.split('L').length>50,'the density of dated places is drawn')
 if(shots)await shoot(page,`${shots}/timeline-desktop.png`)

 // Wheel zoom about the pointer: the window narrows and the age under the pointer stays (within rounding).
 let box=await axisBox(page)
 const share=.8,before=windowOf(page),pointerAge=ageAt(before,share)
 await page.mouse.move(box.left+share*box.inner,box.y+box.height/2)
 for(let i=0;i<4;i++){await page.mouse.wheel(0,-250);await page.waitForTimeout(40)}
 await settle(page)
 const zoomed=windowOf(page)
 ok(span(zoomed)<span(before)/2,`the wheel zooms in: ${span(before)} → ${span(zoomed)}`)
 // A wheel event's clientX is a whole pixel, so each of the four steps anchors within half a pixel of the pointer and the
 // later steps magnify that: three pixels of the final window.
 ok(Math.abs(ageAt(zoomed,share)-pointerAge)<3*span(zoomed)/box.inner,`the age under the pointer stays under it: ${JSON.stringify({before,zoomed,pointerAge,after:ageAt(zoomed,share)})}`)
 ok(param(page,'age')==='70000','zooming leaves the age alone')
 ok(await page.locator('.time-band[data-rank="age"]').count()>0,'stages stay on the finest row after zooming in')

 // Panned far into the past the age is outside the window and its cursor waits at the edge, dashed.
 await page.keyboard.down('Shift');for(let i=0;i<6;i++)await page.mouse.wheel(0,-600);await page.keyboard.up('Shift');await settle(page)
 ok(await page.locator('.time-cursor[data-outside]').count()===1,'an age outside the window is drawn faint at the edge')
 await page.keyboard.down('Shift');for(let i=0;i<6;i++)await page.mouse.wheel(0,600);await page.keyboard.up('Shift');await settle(page)
 const back=windowOf(page)
 ok(Math.abs(back.older-zoomed.older)<1e-6*span(zoomed),'panning back returns the same window: '+JSON.stringify({back,zoomed}))
 // Shift + wheel pans by the window's own width share, keeping its span.
 await page.keyboard.down('Shift');await page.mouse.wheel(0,-200);await page.keyboard.up('Shift');await settle(page)
 const panned=windowOf(page)
 ok(panned.older>zoomed.older&&Math.abs(span(panned)-span(zoomed))<1e-6*span(zoomed),'Shift + wheel pans toward the past with the span kept')

 // + and − on the focused axis scale about the age.
 await axis.focus();await page.keyboard.press('Equal');await settle(page)
 const keyed=windowOf(page)
 ok(Math.abs(span(keyed)/span(panned)-.5)<1e-6,'+ halves the window')
 await page.keyboard.press('Minus');await settle(page)
 ok(Math.abs(span(windowOf(page))/span(panned)-1)<1e-6,'− doubles it back')

 // A drag moves the cursor (the age), not the window.
 box=await axisBox(page)
 const dragWindow=windowOf(page)
 await page.mouse.move(box.left+.3*box.inner,box.y+box.height/2);await page.mouse.down();await page.mouse.move(box.left+.6*box.inner,box.y+box.height/2,{steps:6});await page.mouse.up();await settle(page)
 ok(Math.abs(Number(param(page,'age'))-ageAt(dragWindow,.6))<span(dragWindow)/box.inner*2,'a drag sets the age under the pointer')
 ok(span(windowOf(page))===span(dragWindow),'a drag leaves the window alone')
 ok(errors.length===0,'desktop errors: '+errors.join('; '))
 await context.close()}

// Layout on a phone: the timeline holds its caption, the tick labels keep apart, and the map's bars (coast, political year,
// archive notice) stand in one column without covering each other, the zoom buttons or the paleo legend.
const boxesApart=(a,b)=>!a||!b||a.right<=b.left||b.right<=a.left||a.bottom<=b.top||b.bottom<=a.top
async function layout(page){
 return page.evaluate(()=>{const box=s=>{const e=document.querySelector(s);if(!e)return null;const b=e.getBoundingClientRect();return{left:b.left,top:b.top,right:b.right,bottom:b.bottom}}
  const timeline=box('.timeline'),labels=[...document.querySelectorAll('.time-axis .time-tick text')].map(text=>{const b=text.getBoundingClientRect();return{left:b.left,right:b.right}})
  return{fits:box('.timeline-caption').bottom<=timeline.bottom-1,labels,timeline,bars:box('.map-bars'),coast:box('.coast-map-bar'),political:box('.political-panel'),notice:box('.data-source-notice'),legend:box('.paleo-legend'),controls:box('.map-controls'),status:box('.scene-status')}})
}
for(const viewport of [{width:390,height:844},{width:360,height:640}]){
 const{context,page,errors}=await open({...mobile,viewport},'/?age=70000&political=1')
 const found=await layout(page),name=`${viewport.width} × ${viewport.height}`
 ok(found.fits,name+': the timeline holds its caption')
 ok(found.labels.length>=2&&found.labels.every((label,i)=>i===0||found.labels[i-1].right<=label.left),name+': tick labels do not overlap')
 const bars=[found.coast,found.political,found.notice].filter(Boolean)
 ok(found.coast&&found.political&&found.legend&&found.controls,name+': the map bars, legend and zoom controls are shown')
 ok(bars.every(bar=>bar.top>=found.bars.top&&bar.bottom<=found.bars.bottom),name+': all map bars fit in the column: '+JSON.stringify(found))
 ok(bars.every((a,i)=>bars.every((b,j)=>i===j||boxesApart(a,b))),name+': the map bars do not overlap')
 ok(bars.every(bar=>boxesApart(bar,found.controls)&&boxesApart(bar,found.legend)),name+': the map bars leave the zoom buttons and the legend free: '+JSON.stringify(found))
 ok(boxesApart(found.legend,found.status)&&boxesApart(found.legend,found.timeline),name+': the legend stays clear of the map status and timeline')
 if(shots)await shoot(page,`${shots}/layout-${viewport.width}.png`)
 ok(errors.length===0,name+' errors: '+errors.join('; '))
 await context.close()
}

// On a wide screen the open catalogue leaves the coast bar free, and the bar keeps clear of the political panel.
for(const viewport of [{width:1440,height:900},{width:1024,height:768}]){
 const{context,page,errors}=await open({...desktop,viewport},'/?age=70000&political=1')
 const found=await page.evaluate(()=>{const box=s=>{const e=document.querySelector(s);if(!e||e.closest('[hidden]'))return null;const b=e.getBoundingClientRect();return{left:b.left,top:b.top,right:b.right,bottom:b.bottom}}
  return{catalogue:box('.catalogue'),coast:box('.coast-map-bar'),political:box('.political-panel'),controls:box('.map-controls')}})
 const name=`${viewport.width} × ${viewport.height}`
 ok(found.catalogue&&found.coast,name+': the catalogue is open and the coast bar shown')
 ok(boxesApart(found.catalogue,found.coast)&&boxesApart(found.coast,found.political)&&boxesApart(found.coast,found.controls),name+': the coast bar is not covered: '+JSON.stringify(found))
 if(shots)await shoot(page,`${shots}/layout-${viewport.width}.png`)
 ok(errors.length===0,name+' errors: '+errors.join('; '))
 await context.close()
}

{const{context,page,errors}=await open(mobile,'/?age=70000')
 const axis=page.locator('.time-axis')
 ok(await axis.evaluate(element=>element.getBoundingClientRect().height)===58,'the phone axis keeps its 58 px')
 const ranks=await page.locator('.time-band').evaluateAll(groups=>[...new Set(groups.map(group=>group.dataset.rank))])
 ok(ranks.length===1,'one band row on a phone: '+ranks)
 if(shots)await shoot(page,`${shots}/timeline-phone.png`)
 const session=await context.newCDPSession(page),box=await axisBox(page),y=box.y+box.height/2
 const touch=(type,points)=>session.send('Input.dispatchTouchEvent',{type,touchPoints:points.map(([x,id])=>({x,y,id,radiusX:4,radiusY:4,force:1}))})
 // Two fingers spread from 40 px apart to 200 px about the axis' 70 % mark.
 const before=windowOf(page),middle=box.left+.7*box.inner,fingerAge=ageAt(before,.7)
 await touch('touchStart',[[middle-20,1]]);await touch('touchStart',[[middle-20,1],[middle+20,2]])
 for(let k=1;k<=8;k++){const d=20+k*10;await touch('touchMove',[[middle-d,1],[middle+d,2]]);await page.waitForTimeout(20)}
 await touch('touchEnd',[[middle+100,2]]);await touch('touchEnd',[])
 await settle(page)
 const pinched=windowOf(page)
 ok(span(pinched)<span(before)/3,`a pinch zooms in: ${span(before)} → ${span(pinched)}`)
 ok(Math.abs(ageAt(pinched,.7)-fingerAge)<span(pinched)*.02,'the age between the fingers stays between them')
 ok(param(page,'age')==='70000','a pinch leaves the age alone')
 // One finger drags the cursor.
 await touch('touchStart',[[box.left+.2*box.inner,3]]);await touch('touchMove',[[box.left+.5*box.inner,3]]);await touch('touchEnd',[])
 await settle(page)
 ok(Math.abs(Number(param(page,'age'))-ageAt(pinched,.5))<span(pinched)*.02,'a one-finger drag sets the age')
 // A swipe down on the toolbar folds the timeline; a swipe up opens it.
 const heading=await page.locator('.time-heading').boundingBox(),hx=heading.x+heading.width/2,hy=heading.y+heading.height/2
 const swipe=async(dy)=>{await session.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:hx,y:hy,id:9}]});for(let k=1;k<=5;k++)await session.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:hx,y:hy+dy*k/5,id:9}]});await session.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await settle(page)}
 await swipe(60)
 ok(await page.locator('.timeline[data-collapsed]').count()===1&&param(page,'timeline')==='min','a swipe down folds the timeline')
 if(shots)await shoot(page,`${shots}/timeline-phone-folded.png`)
 const folded=await page.locator('.time-heading').boundingBox()
 await session.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:folded.x+folded.width/2,y:folded.y+folded.height/2,id:10}]})
 for(let k=1;k<=5;k++)await session.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:folded.x+folded.width/2,y:folded.y+folded.height/2-12*k,id:10}]})
 await session.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await settle(page)
 ok(await page.locator('.timeline[data-collapsed]').count()===0&&param(page,'timeline')===null,'a swipe up opens it again')
 ok(errors.length===0,'phone errors: '+errors.join('; '))
 await context.close()}
await browser.close()
console.log(`check-timeline-browser: ok (${checks} checks)`)
