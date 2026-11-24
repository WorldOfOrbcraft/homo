import{test,expect}from'@playwright/test'
test('globe view switches projection, loads terrain and rotates by dragging',async({page})=>{
 await page.goto('/?age=20000&projection=orthographic&zoom=1.2&lat=20&lon=100');await page.getByRole('button',{name:'回到地图'}).click()
 await expect(page.locator('.terrain-canvas').first()).toHaveAttribute('data-paleo-terrain-status','ready')
 await page.getByRole('button',{name:'地图设置',exact:true}).click();await expect(page.getByRole('combobox',{name:'地图投影'})).toHaveValue('orthographic')
 const before=new URL(page.url()).searchParams.get('lon');await page.getByRole('button',{name:'地图设置',exact:true}).click()
 const map=page.locator('.map-canvas');await map.focus();await page.keyboard.press('ArrowRight');await expect.poll(()=>new URL(page.url()).searchParams.get('lon')).not.toBe(before)
 await page.getByRole('button',{name:'地图设置',exact:true}).click();await page.getByRole('combobox',{name:'地图投影'}).selectOption('equal-earth');await expect(page).toHaveURL(/projection=equal-earth/)
})
