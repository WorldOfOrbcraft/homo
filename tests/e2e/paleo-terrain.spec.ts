import{test,expect}from'@playwright/test'
test('published terrain, interpolated time and global scenario remain visible across zoom',async({page},info)=>{
 await page.goto('/?age=1250&zoom=2&lat=10&lon=0');await page.getByRole('button',{name:'回到地图'}).click()
 const terrain=page.locator('.terrain-canvas').first()
 await expect(terrain).toHaveAttribute('data-paleo-terrain-status','ready')
 await expect(terrain).toHaveAttribute('data-paleo-terrain',/PaleoMIST.*1,250 BP.*线性插值.*1°/)
 for(let i=0;i<4;i++)await page.getByRole('button',{name:'放大地图',exact:true}).click()
 await expect(terrain).toHaveAttribute('data-paleo-terrain',/0.25°/)
 for(let i=0;i<5;i++)await page.getByRole('button',{name:'缩小地图',exact:true}).click()
 await expect(terrain).toHaveAttribute('data-paleo-terrain',/1°/)
 if(info.project.name==='desktop'){
  await page.getByRole('spinbutton',{name:'输入年代 BP'}).fill('90000')
  await expect(terrain).toHaveAttribute('data-paleo-terrain',/连续估算.*90,000 BP/)
 }
 await page.getByRole('region',{name:'主地图海岸控制'}).getByRole('checkbox').uncheck()
 await expect(terrain).toHaveAttribute('data-paleo-terrain-status','idle')
})
