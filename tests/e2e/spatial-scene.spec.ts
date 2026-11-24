import{test,expect}from'@playwright/test'
test('spatial scene follows catalogue categories and reports actual coverage',async({page})=>{
 const entity={id:'culture-fixture',kind:'culture',name:'Culture fixture',summary:'',body:'',older:50000,younger:0,regions:[],places:[],sourceIds:[]}
 await page.route('**/api/catalogue?*',r=>r.fulfill({json:{version:1,revision:'fixture',entities:[entity],categories:[{id:'culture',label:'文化图层',kinds:['culture'],color:'#93a9e0'}],relations:[],sources:[]}}))
 await page.route('**/api/entity?*',r=>r.fulfill({json:{entity,sources:[],revision:'fixture'}}))
 await page.route('**/api/spatial-geometry?*',r=>r.fulfill({json:{type:'FeatureCollection',coverage:'incomplete',features:[{type:'Feature',geometry:{type:'LineString',coordinates:[[100,4],[112,4]]},properties:{entityId:entity.id,kind:'culture',role:'migration-route',name:entity.name,description:'fixture'}}]}}))
 await page.goto('/?age=21000&lat=4&lon=106&zoom=4&coasts=0');await page.getByRole('button',{name:'回到地图'}).click()
 await expect(page.locator('.map-canvas')).toHaveAttribute('data-spatial-features','1')
 const point=await page.evaluate(async()=>{const url='/shared/map.ts',m=await import(url),c=document.querySelector('.map-canvas') as HTMLCanvasElement;return m.createProjection('equal-earth',{center:c.dataset.center!.split(',').map(Number),zoom:Number(c.dataset.zoom)},{width:c.clientWidth,height:c.clientHeight})([106,4])})
 await page.mouse.click(point[0],point[1]);await expect(page.getByRole('heading',{name:'Culture fixture',exact:true})).toBeVisible()
 await page.getByRole('button',{name:'图层',exact:true}).click();await page.getByRole('checkbox',{name:/文化图层/}).uncheck()
 await expect(page.locator('.map-canvas')).toHaveAttribute('data-spatial-features','0')
})
