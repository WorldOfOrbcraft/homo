import {test,expect} from '@playwright/test'

test('Sunda geographic sensitivity texture remains visible during camera changes',async({page},testInfo)=>{
 const requests:string[]=[],errors:string[]=[]
 page.on('pageerror',e=>errors.push(e.message))
 page.on('request',request=>{if(request.url().includes('/sunda-expanded/'))requests.push(request.url())})
 await page.route('**/api/map-layers',route=>route.fulfill({json:[{id:'test-sunda',name:'Sunda test',summary:'synthetic descriptor for candidate assets',data:{type:'paleo-coastlines',older_bp:130000,younger_bp:0,epoch_scheme:'sunda-expanded-v1',coastlineBaseUrl:'/geography/estimates/sunda-expanded',bbox:[92,-13,123,17]}}]}))
 await page.route('**/api/catalogue?*',route=>route.fulfill({json:{version:1,revision:'test',entities:[],categories:[],sources:[],relations:[]}}))
 await page.goto('/?age=123000&lat=0&lon=110&zoom=2.1')
 await page.getByRole('button',{name:'海平面与海岸线',exact:true}).click()
 const panel=page.getByRole('region',{name:'海平面与海岸线'}),map=page.locator('.map-canvas')
 await panel.getByRole('checkbox',{name:'古海岸图层'}).check()
 await expect(map).toHaveAttribute('data-paleo-raster','active',{timeout:30000})
 await expect(page.locator('.sensitivity-canvas')).toHaveAttribute('data-mask-status','ready')
 expect(requests.some(url=>url.includes('/123000.band.bin.gz'))).toBe(true)
 await panel.getByRole('button',{name:'关闭海平面'}).click()
 const box=(await map.boundingBox())!,x=box.x+box.width*.65,y=box.y+box.height*.4
 await page.mouse.move(x,y);await page.mouse.down();await page.mouse.move(x+35,y+15,{steps:5})
 await expect(map).toHaveAttribute('data-paleo-raster','active')
 await page.mouse.up();await expect(map).toHaveAttribute('data-paleo-raster','active',{timeout:30000})
 const renderMs=await map.getAttribute('data-render-ms')
 await testInfo.attach('sunda-canvas-after-drag',{body:await page.screenshot(),contentType:'image/png'})
 await testInfo.attach('sunda-observation',{body:JSON.stringify({renderMs,requests,errors}),contentType:'application/json'})
 expect(errors).toEqual([])
})
