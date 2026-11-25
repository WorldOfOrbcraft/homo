import{test,expect}from'@playwright/test'
import type{Catalogue}from'../../shared/model'
test('global terrain and database sea-level series remain readable',async({page})=>{
 const indexResponse=page.waitForResponse(response=>response.ok()&&response.url().endsWith('/api/catalogue?view=index'))
 await page.goto('/?entity=de-boer-global-sea-level-2014&coasts=0')
 const chart=page.locator('.series-chart');await expect(chart).toBeVisible()
 const catalogue:Catalogue=await(await indexResponse).json()
 const indexed=catalogue.entities.find(entity=>entity.id==='de-boer-global-sea-level-2014')
 expect(indexed).toMatchObject({body:'',series:[]})
 await chart.getByRole('combobox').selectOption('recent')
 const slider=chart.getByRole('slider');await slider.focus();const before=await slider.getAttribute('aria-valuenow');await page.keyboard.press('ArrowRight');expect(await slider.getAttribute('aria-valuenow')).not.toBe(before)
 await page.getByRole('button',{name:'关闭阅读窗'}).click()
 await expect(page.locator('.map-label')).toContainText('GEBCO 2026')
 await expect(page.locator('.map-canvas')).toHaveAttribute('data-coast-vertices',/[1-9]/)
 const response=await page.request.get('/geography/coasts/index.json');expect(response.ok()).toBe(true);expect((await response.json()).files.length).toBe(904)
})
test('public GLO-90 fills a missing GLO-30 tile through bounded COG ranges',async({page})=>{
 test.setTimeout(90000)
 await page.goto('/?lat=38.5&lon=45.5&zoom=12')
 const canvas=page.locator('.terrain-canvas:not(.sensitivity-canvas)')
 await expect(canvas).toHaveAttribute('data-dem90',/[1-9]/,{timeout:80000})
 await expect(canvas).toHaveAttribute('data-dem-failed','0')
})
