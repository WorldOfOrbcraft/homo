import{useEffect,useMemo,useState}from'react'
import{LatestRequest}from'@dajiaohuang/orbcraft'
import{fetchJson}from'@dajiaohuang/orbcraft/data/verified'
import{useDebouncedCallback}from'@dajiaohuang/orbcraft/react/hooks'
import type{Feature,LineString,MultiLineString,Polygon,MultiPolygon}from'geojson'
import type{Camera,ProjectionId,Viewport}from'../shared/map'
import{visibleBounds}from'../shared/geography'
import{GLOBAL_BOUNDS}from'../shared/earth'
import{forD3}from'../shared/politicalGeometry'
import{validateSpatialGeometry,type IceScenario}from'../shared/spatialGeometry.mjs'
export type SpatialFeature=Feature<LineString|MultiLineString|Polygon|MultiPolygon,{entityId:string;name:string;kind:string;role:string;description:string;iceScenario?:IceScenario|null}>
export const iceStyles={
 optimal:{label:'最佳重建（OPTIMAL）',color:'#b4e6ff',fill:'#b4e6ff48',colorName:'浅蓝'},
 min:{label:'最小范围（MIN）',color:'#7be2d2',fill:'#7be2d248',colorName:'青绿'},
 max:{label:'最大范围（MAX）',color:'#cdb5ff',fill:'#cdb5ff48',colorName:'浅紫'},
} satisfies Record<IceScenario,{label:string;color:string;fill:string;colorName:string}>
const noFeatures:SpatialFeature[]=[]
export function useSpatialScene(age:number,view:Camera,projection:ProjectionId,size:Viewport,revision:string|number|undefined,ids:string[],iceScenario:IceScenario){
 const year=Math.round(age)
 // The request is the year, the queried box and the data revision: views that share them share one response.
 const bbox=useMemo(()=>{const bounds=visibleBounds(view,projection,size);return bounds[0]<-180||bounds[2]>180?GLOBAL_BOUNDS:bounds},[view,projection,size])
 // The effect depends on primitives only, so it reruns (and refetches) exactly when the request changes.
 const box=bbox.join(','),key=JSON.stringify([year,bbox,revision,iceScenario]),[request]=useState(()=>new LatestRequest<SpatialFeature[]>()),[state,setState]=useState<{key:string;features:SpatialFeature[];status:string}>({key:'',features:noFeatures,status:'正在读取时空图层…'})
 // Requests start 180 ms after the last change; only the newest one is shown.
 const load=useDebouncedCallback((key:string,year:number,box:string,scenario:IceScenario)=>{request.run(async signal=>{
  // At most 100 features of at most 100 kB each.
  const data=await fetchJson<{features:SpatialFeature[]}>('/api/spatial-geometry?bp='+year+'&bbox='+box+'&iceScenario='+scenario,{signal,init:{cache:'no-store'},maximumBytes:12_000_000,
   validate:value=>{const v=value as {type?:unknown;features?:unknown};if(v?.type!=='FeatureCollection'||!Array.isArray(v.features)||v.features.length>100)throw Error('空间图层格式不可用')},
   createError:failure=>Error(failure.kind==='status'?'空间图层暂不可用；可放大视野后重试':'空间图层格式不可用')})
  const features:SpatialFeature[]=data.features.map((f:SpatialFeature)=>{if(!f.properties?.entityId||!['LineString','MultiLineString','Polygon','MultiPolygon'].includes(f.geometry?.type))throw Error('空间几何格式不可用');validateSpatialGeometry(f.geometry);return f.geometry.type==='Polygon'||f.geometry.type==='MultiPolygon'?{...f,geometry:forD3(f.geometry)}:f})
  return features
 },features=>setState({key,features,status:features.length?'路线与分布：有资料覆盖，范围不代表确定边界':'当前年代与视野暂无可用路线／分布几何'}))
 .catch(e=>setState({key,features:[],status:e instanceof Error?e.message:'空间图层不可用'}))},180)
 useEffect(()=>{load(key,year,box,iceScenario);return()=>{load.cancel();request.cancel()}},[load,request,key,year,box,iceScenario])
 const allowed=useMemo(()=>new Set(ids),[ids])
 const features=useMemo(()=>{
  if(state.key!==key||!state.features.length)return noFeatures
  const visible=state.features.filter(f=>allowed.has(f.properties.entityId))
  return visible.length===state.features.length?state.features:visible.length?visible:noFeatures
 },[state,key,allowed])
 const ice=features.some(feature=>feature.properties.role==='ice-extent-area')
 const model=features.some(feature=>feature.properties.role==='model-activity-area')
 const other=features.some(feature=>!['ice-extent-area','model-activity-area'].includes(feature.properties.role))
 const style=iceStyles[iceScenario]
 const legends=[ice&&`${style.colorName}：NADI-1 ${style.label} · 最近作者时片`,model&&'橙色：模拟全期累计高活动区',other&&'路线与分布：范围不代表确定边界'].filter(Boolean)
 const status=legends.length?legends.join(' · '):state.features.length?'当前筛选无可见时空图层':state.status
 return{features,status:state.key===key?status:'正在读取时空图层…'}
}
