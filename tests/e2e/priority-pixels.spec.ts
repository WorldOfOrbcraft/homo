import{test,expect}from'@playwright/test'
import{readFileSync,writeFileSync}from'node:fs'
import{gunzipSync}from'node:zlib'
for(const region of ['sahul','bering','east-asia','north-sea','red-sea']){
test(region+' actual mask pixels align in both projections',async({page},info)=>{
 const receipt=JSON.parse(readFileSync('.local/openrig-homo/seats/environment/results/regions/'+region+'/receipt.json','utf8')), [height,width]=receipt.crop_shape, [west,south,east,north]=receipt.crop_centers, grid={width,height,originX:west,originY:south,step:1/60}
 const mask=gunzipSync(readFileSync('public/geography/estimates/'+region+'/123000.band.bin.gz')).toString('base64')
 await page.route('**/api/map-layers',r=>r.fulfill({json:[{id:'test-sunda',name:'Sunda candidate',summary:'Actual candidate geometry',data:{type:'paleo-coastlines',older_bp:130000,younger_bp:0,epoch_scheme:'regional-coast-v1',band_grid:grid,coastlineBaseUrl:'/geography/estimates/'+region,bbox:[west,south,east,north]}}]}))
 await page.goto('/?age=123000&lat='+((south+north)/2)+'&lon='+((west+east)/2)+'&zoom=4')
 await page.getByRole('button',{name:'回到地图'}).click();await page.getByRole('button',{name:'海平面与海岸线',exact:true}).click();await page.getByRole('checkbox',{name:'古海岸图层'}).check()
 await expect(page.locator('.sensitivity-canvas')).toHaveAttribute('data-mask-status','ready')
 await page.getByRole('button',{name:'关闭海平面'}).click()
 const results=[]
 for(const projection of ['equal-earth','mercator']){
  if(projection==='mercator'){await page.getByRole('button',{name:'地图设置',exact:true}).click();await page.getByRole('combobox',{name:'地图投影'}).selectOption('mercator');await page.getByRole('button',{name:'地图设置',exact:true}).click()}
  const result=await page.evaluate(async({mask,projection,grid,west,south,east,north})=>{
   const moduleUrl='/shared/map.ts',module=await import(moduleUrl),bytes=Uint8Array.from(atob(mask),c=>c.charCodeAt(0)),map=document.querySelector('.map-canvas') as HTMLCanvasElement,canvas=document.querySelector('.sensitivity-canvas') as HTMLCanvasElement
   return await new Promise<{checked:number;wet:number;dry:number;mismatches:number;bad:object[]}>(resolve=>{
    map.dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowRight',bubbles:true,cancelable:true}))
    requestAnimationFrame(()=>{
     const gl=canvas.getContext('webgl2')!,pixels=new Uint8Array(canvas.width*canvas.height*4);gl.readPixels(0,0,canvas.width,canvas.height,gl.RGBA,gl.UNSIGNED_BYTE,pixels)
     const size={width:map.clientWidth,height:map.clientHeight},ratioX=canvas.width/size.width,ratioY=canvas.height/size.height,view={center:map.dataset.center!.split(',').map(Number),zoom:Number(map.dataset.zoom)},p=module.createProjection(projection,view,size)
     let checked=0,wet=0,dry=0,mismatches=0;const bad:object[]=[]
     for(let lat=south+.3;lat<north-.3;lat+=.7)for(let lon=west+.3;lon<east-.3;lon+=.7){
      const point=p([lon,lat]);if(!point)continue;const px=Math.floor(point[0]*ratioX),py=canvas.height-1-Math.floor(point[1]*ratioY)
      if(px<0||py<0||px>=canvas.width||py>=canvas.height)continue
      const geo=p.invert([(px+.5)/ratioX,(canvas.height-py-.5)/ratioY]);if(!geo)continue
      let longitude=geo[0];longitude+=360*Math.round(((west+east)/2-longitude)/360);const fx=(longitude-(grid.originX-grid.step/2))/grid.step,fy=(geo[1]-(grid.originY-grid.step/2))/grid.step,x=Math.floor(fx),y=Math.floor(fy)
      if(x<0||x>=grid.width||y<0||y>=grid.height||fx-x<.1||fx-x>.9||fy-y<.1||fy-y>.9)continue
      const i=y*grid.width+x,expected=(bytes[i>>3]&(128>>(i&7)))!==0,actual=pixels[(py*canvas.width+px)*4+3]>0
      checked++;if(expected)wet++;else dry++;if(expected!==actual){mismatches++;if(bad.length<10){bad.push({px,py,geo,fx,fy,expected,actual})}}
     }
     resolve({checked,wet,dry,mismatches,bad})
    })
   })
  },{mask,projection,grid,west,south,east,north})
  await info.attach('pixels-'+projection,{body:JSON.stringify(result),contentType:'application/json'})
  writeFileSync(info.outputPath('pixels-'+projection+'.json'),JSON.stringify(result))
  expect(result.checked).toBeGreaterThan(100);expect(result.wet).toBeGreaterThan(0);expect(result.dry).toBeGreaterThan(0);expect(result.mismatches).toBe(0);results.push({projection,...result})
 }
 await info.attach('geographic-pixel-equivalence',{body:JSON.stringify(results),contentType:'application/json'})
})

}
