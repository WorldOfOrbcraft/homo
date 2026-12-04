import{useEffect,useMemo,useRef,useState}from'react'
import type{Feature,LineString,MultiLineString,Polygon,MultiPolygon}from'geojson'
import type{Camera,ProjectionId,Viewport}from'../shared/map'
import{visibleBounds}from'../shared/geography'
import{GLOBAL_BOUNDS}from'../shared/earth'
import{forD3}from'../shared/politicalGeometry'
import{validateSpatialGeometry}from'../shared/spatialGeometry.mjs'
export type SpatialFeature=Feature<LineString|MultiLineString|Polygon|MultiPolygon,{entityId:string;name:string;kind:string;role:string;description:string}>
const noFeatures:SpatialFeature[]=[]
export function useSpatialScene(age:number,view:Camera,projection:ProjectionId,size:Viewport,revision:string|number|undefined,ids:string[]){
 const year=Math.round(age)
 // The request is the year, the queried box and the data revision: views that share them share one response.
 const bbox=useMemo(()=>{const bounds=visibleBounds(view,projection,size);return bounds[0]<-180||bounds[2]>180?GLOBAL_BOUNDS:bounds},[view,projection,size])
 const key=JSON.stringify([year,bbox,revision]),loaded=useRef(''),[state,setState]=useState<{key:string;features:SpatialFeature[];status:string}>({key:'',features:noFeatures,status:'正在读取时空图层…'})
 useEffect(()=>{if(loaded.current===key)return;const controller=new AbortController(),timer=setTimeout(async()=>{try{
  const r=await fetch('/api/spatial-geometry?bp='+year+'&bbox='+bbox.join(','),{signal:controller.signal,cache:'no-store'});if(!r.ok)throw Error('空间图层暂不可用；可放大视野后重试')
  const data=await r.json();if(data.type!=='FeatureCollection'||!Array.isArray(data.features)||data.features.length>100)throw Error('空间图层格式不可用')
  const features:SpatialFeature[]=data.features.map((f:SpatialFeature)=>{if(!f.properties?.entityId||!['LineString','MultiLineString','Polygon','MultiPolygon'].includes(f.geometry?.type))throw Error('空间几何格式不可用');validateSpatialGeometry(f.geometry);return f.geometry.type==='Polygon'||f.geometry.type==='MultiPolygon'?{...f,geometry:forD3(f.geometry)}:f})
  if(!controller.signal.aborted){loaded.current=key;setState({key,features,status:features.length?'路线与分布：有资料覆盖，范围不代表确定边界':'当前年代与视野暂无可用路线／分布几何'})}
 }catch(e){if(!controller.signal.aborted){loaded.current='';setState({key,features:[],status:e instanceof Error?e.message:'空间图层不可用'})}}},180)
 return()=>{clearTimeout(timer);controller.abort()}
 },[key,year,bbox])
 const allowed=useMemo(()=>new Set(ids),[ids])
 const features=useMemo(()=>{
  if(state.key!==key||!state.features.length)return noFeatures
  const visible=state.features.filter(f=>allowed.has(f.properties.entityId))
  return visible.length===state.features.length?state.features:visible.length?visible:noFeatures
 },[state,key,allowed])
 return{features,status:state.key===key?state.status:'正在读取时空图层…'}
}
