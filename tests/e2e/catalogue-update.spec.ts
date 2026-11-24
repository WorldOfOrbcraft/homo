import{test,expect}from'@playwright/test'
test('catalogue update refreshes reading, map, timeline and search without resetting scene',async({page})=>{
 let updated=false
 const entity=()=>({id:'live-record',kind:'culture',name:updated?'更新后的材料':'原始材料',summary:'动态记录',body:updated?'更新后的正文。':'原始正文。',older:1000,younger:0,regions:[],sourceIds:[],updatedAt:updated?'two':'one',places:[{label:'记录位置',lat:0,lon:updated?1:0,coordinateType:'modern',dated:true,older:1000,younger:0}]})
 await page.clock.install()
 await page.route('**/api/catalogue?*',r=>r.fulfill({json:{version:1,revision:updated?'two':'one',entities:[entity()],categories:[{id:'culture',label:'文化',kinds:['culture'],color:'#6ddab1'}],relations:[],sources:[]}}))
 await page.route('**/api/entity?*',r=>r.fulfill({json:{entity:entity(),sources:[],revision:updated?'two':'one'}}))
 await page.goto('/?age=500&lat=0&lon=0&zoom=4&entity=live-record&coasts=0');await page.clock.runFor(500)
 await expect(page.getByRole('heading',{name:'原始材料',exact:true,level:1})).toBeVisible();await expect(page.locator('.map-points')).toHaveAttribute('data-record-count','1')
 const map=page.locator('.map-canvas'),center=await map.getAttribute('data-center'),zoom=await map.getAttribute('data-zoom')
 updated=true;await page.clock.runFor(16000)
 await expect(page.getByRole('heading',{name:'更新后的材料',exact:true,level:1})).toBeVisible();await expect(page.getByText('更新后的正文。',{exact:true})).toBeVisible()
 await expect(page.getByRole('button',{name:'阅读更新后的材料年代范围'})).toBeAttached();await expect(map).toHaveAttribute('data-center',center!);await expect(map).toHaveAttribute('data-zoom',zoom!)
 await expect(page).toHaveURL(/entity=live-record/);await expect(page.getByRole('slider',{name:'浏览年代',exact:true})).toHaveAttribute('aria-valuenow','500')
 await page.getByRole('button',{name:'搜索资料'}).click();await page.getByRole('textbox',{name:'搜索名称或地区'}).fill('更新后的');await expect(page.getByRole('complementary',{name:'资料目录'}).getByRole('heading',{name:'更新后的材料',exact:true})).toBeVisible()
})
