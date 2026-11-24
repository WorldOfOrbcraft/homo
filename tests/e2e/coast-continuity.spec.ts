import{test,expect}from'@playwright/test'
test('new time slice loads without blanking the previously displayed coastline',async({page},info)=>{
 test.skip(info.project.name==='mobile','Exact BP field is hidden in mobile layout; zoom continuity is checked separately')
 await page.route('**/api/map-layers',r=>r.fulfill({json:[{id:'continuity',name:'Continuity fixture',summary:'',data:{type:'paleo-coastlines',older_bp:130000,younger_bp:0,epoch_scheme:'regional-coast-v1',bbox:[90,-15,125,20],coastlineBaseUrl:'/continuity'}}]}))
 let release:()=>void=()=>{};const delayed=new Promise<void>(r=>release=r)
 await page.route('**/continuity/**',async r=>{if(r.request().url().includes('71000'))await delayed;await r.fulfill({json:{type:'MultiLineString',coordinates:[[[100,0],[110,10]]]}})})
 await page.goto('/?age=70000&lat=4&lon=106&zoom=4');await page.getByRole('button',{name:'回到地图'}).click();const map=page.locator('.map-canvas')
 await expect(map).toHaveAttribute('data-paleo-coast-lines','1')
 await page.getByRole('spinbutton',{name:'输入年代 BP'}).fill('71000')
 await expect(page.getByRole('region',{name:'主地图海岸控制'})).toContainText('暂留 70,000 BP');await expect(map).toHaveAttribute('data-paleo-coast-lines','1')
 release();await expect(page.getByRole('region',{name:'主地图海岸控制'})).not.toContainText('暂留')
 for(let i=0;i<5;i++)await page.getByRole('button',{name:'缩小地图',exact:true}).click()
 await expect(map).toHaveAttribute('data-paleo-coast-lines','1');await expect(page.getByRole('region',{name:'主地图海岸控制'})).not.toContainText('超出')
})
