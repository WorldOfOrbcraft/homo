import{test,expect}from'@playwright/test'
test('live layer refresh replaces same-path geometry while preserving the scene',async({page})=>{
 let revision='one';const requests:string[]=[]
 await page.clock.install()
 await page.route('**/api/map-layers',r=>r.fulfill({json:[{id:'live-coast',updatedAt:revision,name:'Live coast',summary:'',data:{type:'paleo-coastlines',older_bp:26000,younger_bp:0,time_step_bp:500,coastlineBaseUrl:'/live-coast'}}]}))
 await page.route('**/live-coast/**',r=>{requests.push(r.request().url());return r.fulfill({json:{type:'MultiLineString',coordinates:revision==='one'?[[[0,0],[1,1]]]:[[[0,0],[1,1]],[[2,2],[3,3]]]}})})
 await page.goto('/?age=21000&lat=1&lon=1&zoom=4&coastSource=live-coast');await page.getByRole('button',{name:'回到地图'}).click();await page.clock.runFor(500)
 const map=page.locator('.map-canvas');await expect(map).toHaveAttribute('data-paleo-coast-lines','1');const center=await map.getAttribute('data-center'),zoom=await map.getAttribute('data-zoom')
 revision='two';await page.clock.runFor(31000);await expect(map).toHaveAttribute('data-paleo-coast-lines','2')
 await expect(map).toHaveAttribute('data-center',center!);await expect(map).toHaveAttribute('data-zoom',zoom!);await expect(page.getByRole('combobox',{name:'主地图岸线区域'})).toHaveValue('live-coast')
 expect(requests.some(u=>u.endsWith('revision=one'))).toBe(true);expect(requests.some(u=>u.endsWith('revision=two'))).toBe(true)
})
