// Interaction checks of the projection choice and the map tools against a running build (normally the fixture server):
//   node scripts/check-tools-browser.mjs [--url http://127.0.0.1:4319] [--shots dir] [--chrome <path>]
// Uses the installed Chrome through playwright-core. Fails (exit 1) on the first broken expectation or page error.
import{chromium}from'playwright-core'
import assert from'node:assert/strict'
import{existsSync,mkdirSync,readFileSync,writeFileSync}from'node:fs'
import{readGpx,readKml,readPointTable}from'@dajiaohuang/orbcraft/data/points'
import{matchZoom}from'@dajiaohuang/orbcraft'
import{settledScreenshot}from'@dajiaohuang/orbcraft/site'
for(const id of['mollweide','azimuthal-equal-area','azimuthal-equidistant'])(await import(`@dajiaohuang/orbcraft/projections/${id}`)).register()
const argument=(name,fallback)=>{const i=process.argv.indexOf('--'+name);return i>0?process.argv[i+1]:fallback}
const base=argument('url','http://127.0.0.1:4319'),shots=argument('shots')
const chrome=argument('chrome',['C:/Program Files/Google/Chrome/Application/chrome.exe','/usr/bin/google-chrome','/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].find(existsSync))
if(shots)mkdirSync(shots,{recursive:true})
const browser=await chromium.launch({executablePath:chrome,headless:true})
const desktop={viewport:{width:1440,height:900},deviceScaleFactor:1,acceptDownloads:true}
const mobile={viewport:{width:390,height:844},deviceScaleFactor:2,isMobile:true,hasTouch:true,acceptDownloads:true}
async function open(profile,path){
 const context=await browser.newContext(profile),page=await context.newPage(),errors=[],requests=[]
 page.on('pageerror',error=>errors.push(error.message));page.on('console',message=>{if(message.type()==='error'&&!/Failed to load resource/.test(message.text()))errors.push(message.text())})
 page.on('request',request=>requests.push(request.url()))
 await page.goto(base+path,{waitUntil:'load'});await page.waitForLoadState('networkidle',{timeout:30000}).catch(()=>{});await page.waitForTimeout(1500)
 return{context,page,errors,requests}
}
// Share of the map's central area that is not the page's background colour (terrain or the drawn sphere).
async function painted(page){
 const png=await page.screenshot({clip:{x:520,y:300,width:400,height:240}})
 return page.evaluate(async source=>{const image=new Image();image.src='data:image/png;base64,'+source;await image.decode()
  const canvas=new OffscreenCanvas(image.width,image.height),g=canvas.getContext('2d');g.drawImage(image,0,0);const d=g.getImageData(0,0,image.width,image.height).data
  let n=0;for(let k=0;k<d.length;k+=4)if(Math.abs(d[k]-8)+Math.abs(d[k+1]-17)+Math.abs(d[k+2]-21)>24)n++;return n/(d.length/4)},png.toString('base64'))
}
const param=(page,key)=>new URL(page.url()).searchParams.get(key)
let checks=0;const ok=(value,message)=>{assert.ok(value,message);checks++}
// A picture for --shots once fonts and images are ready and two captures in a row are equal; the waits above are for the page's own state.
const shoot=async(page,file)=>{const settled=await settledScreenshot(page,{},{timeoutMs:4000});writeFileSync(file,settled?.bytes??await page.screenshot());if(settled&&!settled.settled)console.log(file+': not settled within 4000 ms')}

// The default page loads none of the new chunks.
{const{context,page,errors,requests}=await open(desktop,'/')
 ok(!requests.some(url=>/MapTools-|\/(mollweide|azimuthal[-\w]*|define)-[\w-]+\.js|Extended\.worker/.test(url)),'default page requests no tools, extended projection or extended worker')
 ok(errors.length===0,'default page errors: '+errors.join('; '))
 await context.close()}

// Every projection from the settings panel, and a link that names an extended one.
{const{context,page,errors,requests}=await open(desktop,'/?projection=mollweide&lat=20&lon=30&zoom=2')
 ok((await page.locator('.scene-status').innerText()).includes('Mollweide'),'a link opens in Mollweide')
 ok(requests.some(url=>/coastExtended\.worker/.test(url)),'the extended coast worker serves Mollweide')
 ok(requests.some(url=>/\/mollweide-[\w-]+\.js/.test(url))&&!requests.some(url=>/\/azimuthal[-\w]*-[\w-]+\.js/.test(url)),'a Mollweide link loads Mollweide alone')
 ok(await painted(page)>.5,'Mollweide terrain is drawn')
 await page.getByRole('button',{name:'地图设置'}).click()
 const select=page.getByLabel('地图投影')
 for(const[id,name]of[['equal-earth','Equal Earth'],['natural-earth','Natural Earth'],['mercator','Mercator'],['orthographic','Orthographic'],['azimuthal-equal-area','兰伯特方位等积'],['azimuthal-equidistant','方位等距'],['mollweide','Mollweide']]){
  const from=param(page,'projection'),camera={longitude:+param(page,'lon'),latitude:+param(page,'lat'),zoom:+param(page,'zoom')}
  await select.selectOption(id);await page.waitForTimeout(1800)
  ok(param(page,'projection')===id,'URL keeps '+id)
  // The scale at the view's centre is kept (Orbcraft's matchZoom from the URL's rounded camera), within the zoom limits 1-14.
  const zoom=Math.min(14,Math.max(1,matchZoom(from,id,camera)));ok(Math.abs(+param(page,'zoom')-zoom)<2e-3,`${from} to ${id} keeps the centre's scale (zoom ${param(page,'zoom')}, expected ${zoom.toFixed(3)})`)
  ok((await page.locator('.scene-status').innerText()).includes(name),'status names '+id)
  const share=await painted(page);ok(share>.5,`${id} terrain drawn (${share.toFixed(2)})`)
  if(shots)await shoot(page,`${shots}/projection-${id}.png`)
 }
 // A drag moves the camera of an extended projection.
 await page.keyboard.press('Escape')
 await select.selectOption('azimuthal-equidistant').catch(()=>{})
 const before=param(page,'lon');const box=await page.locator('.map-canvas').boundingBox()
 await page.mouse.move(box.x+700,box.y+450);await page.mouse.down();await page.mouse.move(box.x+600,box.y+420,{steps:8});await page.mouse.up();await page.waitForTimeout(800)
 ok(param(page,'lon')!==before,'dragging an extended projection moves the camera')
 ok(errors.length===0,'projection errors: '+errors.join('; '))
 await context.close()}

// Measuring, guides, export and import.
{const{context,page,errors}=await open(desktop,'/?age=150000&lat=15&lon=100&zoom=3')
 const tools=page.getByRole('button',{name:/^地图工具/})
 await tools.focus();await page.keyboard.press('Enter')
 const panel=page.getByRole('region',{name:'地图工具'});await panel.waitFor()
 ok(param(page,'panel')==='tools','URL keeps the tools panel')
 await panel.getByRole('button',{name:'在地图上点选'}).click()
 ok(await page.locator('.map-canvas[data-measuring=true]').count()===1,'the map shows measuring')
 const box=await page.locator('.map-canvas').boundingBox()
 await page.mouse.click(box.x+700,box.y+450);await page.mouse.click(box.x+900,box.y+520);await page.waitForTimeout(300)
 ok(/共 [\d,.]+ (k?m)（2 点）/.test(await panel.locator('.tools-total').innerText()),'two clicks give a total')
 ok((param(page,'measure')??'').split(';').length===2,'URL keeps the measured points')
 await panel.getByRole('button',{name:'加入视图中心'}).focus();await page.keyboard.press('Enter')
 ok((await panel.locator('.tools-legs li').count())===2,'the keyboard adds the view centre')
 await panel.getByRole('button',{name:'结束点选'}).click()
 await panel.getByLabel('比例尺').check();await panel.getByLabel(/经纬度标注/).check();await page.waitForTimeout(300)
 ok(param(page,'guides')==='scale,labels','URL keeps the guides')
 if(shots)await shoot(page,`${shots}/tools-desktop.png`)
 // Export: the record of 150 ka with its bibliography read from /api/entity.
 for(const kind of ['CSV','KML','GPX']){
  const[download]=await Promise.all([page.waitForEvent('download'),panel.getByRole('button',{name:kind,exact:true}).click()])
  const text=readFileSync(await download.path(),'utf8'),features=(kind==='CSV'?readPointTable(text):kind==='KML'?readKml(text):readGpx(text)).features
  ok(features.length>0,kind+' holds the places on the map')
  const sources=kind==='GPX'?features[0].properties.src:features[0].properties.sources
  ok(typeof sources==='string'&&sources.length>10,kind+' carries the bibliography')
  ok(download.suggestedFilename()===`homo-150000bp.${kind.toLowerCase()}`,'file name '+download.suggestedFilename())
 }
 await panel.getByLabel(/选择 CSV/).setInputFiles({name:'mine.csv',mimeType:'text/csv',buffer:Buffer.from('name,lat,lon\n甲,10,105\n乙,20,95\n')})
 await page.waitForTimeout(300);const importText=await panel.locator('[role=status]').allInnerTexts();ok(importText.some(t=>t.includes('读入 2 个点')),'the reader\'s CSV is read: '+importText.join(' / '))
 ok((await panel.locator('.tools-imported li').count())===2,'imported points are listed')
 await panel.locator('.tools-imported button').first().click();await page.waitForTimeout(300)
 ok(Math.abs(Number(param(page,'lat'))-10)<.01,'locating an imported point moves the map')
 await page.keyboard.press('Escape');await page.waitForTimeout(200)
 ok(await panel.count()===0&&param(page,'panel')===null,'Escape closes the tools')
 ok(errors.length===0,'tools errors: '+errors.join('; '))
 await context.close()}

// The panel fits a phone.
{const{context,page,errors}=await open(mobile,'/?panel=tools&guides=scale')
 const panel=page.getByRole('region',{name:'地图工具'});await panel.waitFor()
 const box=await panel.boundingBox();ok(box.x>=0&&box.x+box.width<=390&&box.y+box.height<=844,'the tools panel fits 390 px')
 if(shots)await shoot(page,`${shots}/tools-mobile.png`)
 ok(errors.length===0,'mobile errors: '+errors.join('; '))
 await context.close()}
await browser.close()
console.log(`check-tools-browser: ok (${checks} checks)`)
