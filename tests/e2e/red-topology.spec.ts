import{test,expect}from'@playwright/test'
import{readFileSync,writeFileSync}from'node:fs'
import{gunzipSync}from'node:zlib'
test('Red Sea categories and sensitivity retain distinct geographic pixels',async({page},info)=>{
 const categories=gunzipSync(readFileSync('public/geography/estimates/red-sea/ambiguity/26000-global-low.category.bin.gz')).toString('base64')
 const mask=gunzipSync(readFileSync('public/geography/estimates/red-sea/26000-global-prior.band.bin.gz')).toString('base64')
 await page.route('**/api/map-layers',r=>r.fulfill({json:[{id:'test-sunda',name:'Sunda candidate',summary:'Actual candidate geometry',data:{type:'paleo-coastlines',older_bp:130000,younger_bp:0,epoch_scheme:'regional-coast-v1',topology_schema:'red-sea-topology-v1',band_grid:{width:1320,height:1140,originX:34+1/480,originY:8+1/480,step:1/60},coastlineBaseUrl:'/geography/estimates/red-sea',bbox:[34,8,56,27]}}]}))
 await page.goto('/?age=26000&lat=20&lon=40&zoom=5')
 await page.getByRole('button',{name:'回到地图'}).click();await page.getByRole('button',{name:'海平面与海岸线',exact:true}).click();await page.getByRole('checkbox',{name:'古海岸图层'}).check()
 await page.getByRole('combobox',{name:'26 ka 模型',exact:true}).selectOption('global');await page.getByRole('combobox',{name:'拓扑水位情景',exact:true}).selectOption('low')
 await expect(page.locator('.sensitivity-canvas')).toHaveAttribute('data-mask-status','ready')
 await page.getByRole('button',{name:'关闭海平面'}).click()
 const results=[]
 for(const projection of ['equal-earth','mercator']){
  if(projection==='mercator'){await page.getByRole('button',{name:'地图设置',exact:true}).click();await page.getByRole('combobox',{name:'地图投影'}).selectOption('mercator');await page.getByRole('button',{name:'地图设置',exact:true}).click()}
  const result=await page.evaluate(async({mask,projection,categories})=>{
   const moduleUrl='/shared/map.ts',module=await import(moduleUrl),bytes=Uint8Array.from(atob(mask),c=>c.charCodeAt(0)),category=Uint8Array.from(atob(categories),c=>c.charCodeAt(0)),map=document.querySelector('.map-canvas') as HTMLCanvasElement,canvas=document.querySelector('.sensitivity-canvas') as HTMLCanvasElement
   return await new Promise<{checked:number;wet:number;dry:number;mismatches:number;bad:object[]}>(resolve=>{
    map.dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowRight',bubbles:true,cancelable:true}))
    requestAnimationFrame(()=>{
     const gl=canvas.getContext('webgl2')!,pixels=new Uint8Array(canvas.width*canvas.height*4);gl.readPixels(0,0,canvas.width,canvas.height,gl.RGBA,gl.UNSIGNED_BYTE,pixels)
     const size={width:map.clientWidth,height:map.clientHeight},ratioX=canvas.width/size.width,ratioY=canvas.height/size.height,view={center:map.dataset.center!.split(',').map(Number),zoom:Number(map.dataset.zoom)},p=module.createProjection(projection,view,size)
     let checked=0,wet=0,dry=0,mismatches=0;const bad:object[]=[]
     for(let lat=9;lat<=26;lat+=.23)for(let lon=35;lon<=55;lon+=.23){
      const point=p([lon,lat]);if(!point)continue;const px=Math.floor(point[0]*ratioX),py=canvas.height-1-Math.floor(point[1]*ratioY)
      if(px<0||py<0||px>=canvas.width||py>=canvas.height)continue
      const geo=p.invert([(px+.5)/ratioX,(canvas.height-py-.5)/ratioY]);if(!geo)continue
      const fx=(geo[0]-(34+1/480-1/120))*60,fy=(geo[1]-(8+1/480-1/120))*60,x=Math.floor(fx),y=Math.floor(fy)
      if(x<0||x>=1320||y<0||y>=1140||fx-x<.1||fx-x>.9||fy-y<.1||fy-y>.9)continue
      const i=y*1320+x,c=category[i],band=(bytes[i>>3]&(128>>(i&7)))!==0,expected=c===2?(band?[.92,.36,.55,.65]:[.7,.35,.9,.65]):c===3?(band?[.48,.68,.45,.65]:[.2,.6,1,.65]):band?[1,.706,.329,.4]:[0,0,0,0],actual=Array.from(pixels.slice((py*canvas.width+px)*4,(py*canvas.width+px)*4+4)),different=expected.some((v,k)=>Math.abs(Math.round(v*255)-actual[k])>1)
      checked++;if(c===2)wet++;else dry++;if(different){mismatches++;if(bad.length<10)bad.push({geo,c,band,expected,actual})}
     }
     resolve({checked,wet,dry,mismatches,bad})
    })
   })
  },{mask,projection,categories})
  await info.attach('pixels-'+projection,{body:JSON.stringify(result),contentType:'application/json'})
  writeFileSync(info.outputPath('pixels-'+projection+'.json'),JSON.stringify(result))
  expect(result.checked).toBeGreaterThan(100);expect(result.wet).toBeGreaterThan(0);expect(result.dry).toBeGreaterThan(0);expect(result.mismatches).toBe(0);results.push({projection,...result})
 }
 await info.attach('geographic-pixel-equivalence',{body:JSON.stringify(results),contentType:'application/json'})
})
