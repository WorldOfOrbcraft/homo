import{forwardRef,useEffect,useImperativeHandle,useRef,useState}from'react'
import type{Bounds}from'../../shared/geography'
import{TerrainRenderer,type TerrainRenderFrame}from'./TerrainRenderer'
export interface SensitivityRaster{pixels:Uint8Array;width:number;height:number;bounds:Bounds;mode?:'red-topology'}
export interface SensitivityHandle{draw:(frame:TerrainRenderFrame)=>void}
export const SensitivityLayer=forwardRef<SensitivityHandle,{raster:SensitivityRaster|undefined}>(function SensitivityLayer({raster},ref){
 const canvas=useRef<HTMLCanvasElement>(null),renderer=useRef<TerrainRenderer|null>(null),state=useRef<TerrainRenderFrame|null>(null)
 const[error,setError]=useState(false)
 useImperativeHandle(ref,()=>({draw:frame=>{state.current=frame;renderer.current?.draw(frame)}}),[])
 useEffect(()=>{setError(false);const frame=state.current
  if(!raster){renderer.current?.clearDetail();if(frame)renderer.current?.draw(frame);canvas.current!.dataset.maskStatus='idle';return}
  try{renderer.current??=new TerrainRenderer(canvas.current!);renderer.current.setMask(raster.pixels,raster.width,raster.height,raster.bounds,raster.mode);if(frame)renderer.current.draw(frame);canvas.current!.dataset.maskStatus='ready'}catch{renderer.current?.clearDetail();if(frame)renderer.current?.draw(frame);canvas.current!.dataset.maskStatus='unavailable';setError(true)}
 },[raster])
 useEffect(()=>()=>{renderer.current?.dispose();renderer.current=null},[])
 return <><canvas ref={canvas} className="terrain-canvas sensitivity-canvas" data-mask-status="idle" aria-hidden="true"/>{error&&<p role="status" className="sensitivity-error">此设备无法显示水位敏感性范围；金色中心岸线仍为模型估算，未显示范围不表示没有不确定性。</p>}</>
})
