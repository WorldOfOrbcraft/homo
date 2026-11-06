import{test,expect}from'@playwright/test'
test('overview defers DEM work and loads full articles only when opened',async({page})=>{
 const urls:string[]=[];page.on('request',r=>urls.push(r.url()))
 await page.goto('/')
 await expect(page.locator('.map-label')).toContainText('GEBCO 2026')
 await expect(page.getByRole('button',{name:'搜索资料'})).toBeVisible()
 expect(urls.some(url=>/dem\.worker|copdem.*tiles\.txt|\/api\/dem\?/.test(url))).toBe(false)
 expect(urls.some(url=>/\/api\/entities\//.test(url))).toBe(false)
 const response=await page.request.get('/api/catalogue?view=index'),index=await response.json()
 expect(index.entities.every((e:{body:string;series:unknown[]})=>e.body===''&&e.series.length===0)).toBe(true)
 expect((await response.body()).length).toBeLessThan(200000)
 await page.goto('/?entity=de-boer-global-sea-level-2014')
 await expect(page.locator('.series-chart')).toBeVisible()
 expect(urls.some(url=>url.includes('/api/entities/de-boer-global-sea-level-2014'))).toBe(true)
})
test('large directory stays windowed and search reaches records outside the rendered window',async({page})=>{
 const response=await page.request.get('/api/catalogue?view=index'),data=await response.json(),sample=data.entities[0]
 data.entities=Array.from({length:10000},(_,i)=>({...sample,id:`synthetic-${i}`,name:`Synthetic record ${i}`,places:[]}));data.revision='large-directory'
 await page.route('**/api/catalogue?view=index',route=>route.fulfill({json:data,headers:{etag:'"large-directory"'}}))
 await page.goto('/')
 await page.getByRole('button',{name:'搜索资料'}).click()
 await expect(page.locator('.entity-card').first()).toBeVisible()
 expect(await page.locator('.entity-card').count()).toBeLessThan(30)
 await page.locator('.catalogue-scroll').evaluate(e=>{e.scrollTop=e.scrollHeight})
 await expect(page.locator('.entity-card').filter({hasText:'Synthetic record 9999'})).toBeVisible()
 await page.getByRole('textbox',{name:'搜索名称或地区'}).fill('Synthetic record 7312')
 await expect(page.locator('.entity-card')).toHaveCount(1)
 await expect(page.locator('.entity-card')).toContainText('Synthetic record 7312')
})
