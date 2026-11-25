import{test,expect}from'@playwright/test'
import type{Catalogue,Entity}from'../../shared/model'

const entry:Entity={
 id:'sea-level-fixture',name:'Sea level fixture',kind:'environmental-series',summary:'',
 older:80000,younger:0,dateNote:'',regions:[],sourceIds:[],body:'',places:[],series:[],
}
const catalogue:Catalogue={
 version:1,timeBasis:'BP',revision:'catalogue-fixture',updatedAt:'2026-11-25',
 entities:[entry],categories:[{id:'environment',label:'Climate',kinds:['environmental-series'],color:'#6ddab1'}],sources:[],relations:[],
}

test('overview defers DEM work and loads full articles only when opened',async({page})=>{
 await page.route('**/api/catalogue?view=index',route=>route.fulfill({json:catalogue}))
 await page.route('**/api/entity?id='+entry.id,route=>route.fulfill({json:{
  entity:{...entry,body:'Fixture article body.',series:[{name:'Sea level',unit:'m',points:[[80000,-20],[0,0]]}]},
  sources:[],revision:catalogue.revision,
 }}))
 await page.route('**/api/map-layers',route=>route.fulfill({json:[{
  id:'paleomist',name:'PaleoMIST',summary:'Published terrain fixture',
  data:{type:'paleo-terrain',older_bp:80000,published_older_bp:80000,epochs_bp:[70000],baseUrl:'/geography/paleoterrain/paleomist'},
 }]}))
 const urls:string[]=[];page.on('request',r=>urls.push(r.url()))
 await page.goto('/')
 await expect(page.locator('.map-label')).toContainText(/PaleoMIST.*原始时片.*1° 网格/)
 expect(urls.filter(url=>/\/paleomist\/overview\/\d+\.bin\.gz/.test(url)).map(url=>new URL(url).pathname.split('/').at(-1))).toEqual(['70000.bin.gz'])
 await expect(page.getByRole('button',{name:'搜索资料'})).toBeVisible()
 expect(urls.some(url=>/dem\.worker|copdem.*tiles\.txt|\/api\/dem\?/.test(url))).toBe(false)
 expect(urls.some(url=>/\/api\/entity\?/.test(url))).toBe(false)
 await page.getByRole('button',{name:'搜索资料'}).click()
 await page.locator('.entity-card').filter({hasText:entry.name}).click()
 await expect(page.getByText('Fixture article body.')).toBeVisible()
 await expect(page.locator('.series-chart')).toBeVisible()
 expect(urls.some(url=>url.includes('/api/entity?id='+entry.id))).toBe(true)
})
test('large directory stays windowed and search reaches records outside the rendered window',async({page})=>{
 const entities=Array.from({length:10000},(_,i)=>({...entry,id:`synthetic-${i}`,name:`Synthetic record ${i}`}))
 const data={...catalogue,entities,revision:'large-directory'}
 await page.route('**/api/catalogue?view=index',route=>route.fulfill({json:data,headers:{etag:'"large-directory"'}}))
 await page.goto('/')
 await page.getByRole('button',{name:'搜索资料'}).click()
 await expect(page.locator('.entity-card').first()).toBeVisible()
 await expect(page.locator('.entity-card').filter({hasText:'Synthetic record 9999'})).toHaveCount(0)
 await page.locator('.catalogue-scroll').evaluate(e=>{e.scrollTop=e.scrollHeight})
 await expect(page.locator('.entity-card').filter({hasText:'Synthetic record 9999'})).toBeVisible()
 await page.getByRole('textbox',{name:'搜索名称或地区'}).fill('Synthetic record 7312')
 await expect(page.locator('.entity-card')).toHaveCount(1)
 await expect(page.locator('.entity-card')).toContainText('Synthetic record 7312')
})
