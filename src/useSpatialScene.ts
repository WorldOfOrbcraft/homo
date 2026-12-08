import{useEffect,useMemo,useState}from'react'
import{LatestRequest}from'@dajiaohuang/orbcraft'
import{fetchJson}from'@dajiaohuang/orbcraft/data/verified'
import{useDebouncedCallback}from'@dajiaohuang/orbcraft/react/hooks'
import type{Feature,LineString,MultiLineString,Polygon,MultiPolygon}from'geojson'
import type{Camera,ProjectionId,Viewport}from'../shared/map'
import{visibleBounds}from'../shared/geography'
import{GLOBAL_BOUNDS}from'../shared/earth'
import{forD3}from'../shared/politicalGeometry'
import{spatialWindow,validAt,validateSpatialGeometry,type IceScenario}from'../shared/spatialGeometry.mjs'
export type SpatialFeature=Feature<LineString|MultiLineString|Polygon|MultiPolygon,{entityId:string;name:string;kind:string;role:string;description:string;iceScenario?:IceScenario|null;older?:number|null;younger?:number|null}>
export const iceStyles={
 optimal:{label:'最佳重建（OPTIMAL）',color:'#b4e6ff',fill:'#b4e6ff48',colorName:'浅蓝'},
 min:{label:'最小范围（MIN）',color:'#7be2d2',fill:'#7be2d248',colorName:'青绿'},
 max:{label:'最大范围（MAX）',color:'#cdb5ff',fill:'#cdb5ff48',colorName:'浅紫'},
} satisfies Record<IceScenario,{label:string;color:string;fill:string;colorName:string}>
const noFeatures:SpatialFeature[]=[]
// Widen a west,south,east,north box outward to multiples of 10°, inside the globe.
export function snapBox(box:string,step=10){
 const[w,s,e,n]=box.split(',').map(Number)
 const snapped=[Math.max(-180,Math.floor(w/step)*step),Math.max(-90,Math.floor(s/step)*step),Math.min(180,Math.ceil(e/step)*step),Math.min(90,Math.ceil(n/step)*step)].join(',')
 return snapped
}
type Span='bucket'|'year'
export function useSpatialScene(age:number,view:Camera,projection:ProjectionId,size:Viewport,revision:string|number|undefined,ids:string[],iceScenario:IceScenario){
 const year=Math.round(age),bucket=spatialWindow(year)
 // The request is the time bucket, the queried box and the data revision: views that share them share one response,
 // and moving the year inside a bucket only refilters it.
 const bbox=useMemo(()=>{const bounds=visibleBounds(view,projection,size);return bounds[0]<-180||bounds[2]>180?GLOBAL_BOUNDS:bounds},[view,projection,size])
 const[request]=useState(()=>new LatestRequest<{features:SpatialFeature[];span:Span}>()),[state,setState]=useState<{key:string;features:SpatialFeature[];status:string;span:Span;ok:boolean}>({key:'',features:noFeatures,status:'正在读取时空图层…',span:'bucket',ok:false})
 // The effect depends on primitives only, so it reruns (and refetches) exactly when the request changes. A bucket too
 // large for one answer falls back to the single year, and then each year is its own request.
 const box=bbox.join(','),bucketKey=JSON.stringify([bucket.younger,bbox,revision,iceScenario])
 const yearBound=state.span==='year'&&state.key.startsWith(bucketKey+'|')
 const key=yearBound?bucketKey+'|'+year:bucketKey
 // Requests start 180 ms after the last change; only the newest one is shown.
 const load=useDebouncedCallback((bucketKey:string,year:number,box:string,scenario:IceScenario,yearBound:boolean)=>{request.run(async signal=>{
  const time=spatialWindow(year)
  const url=(bbox:string,span:Span)=>'/api/spatial-geometry?bp='+(span==='bucket'?time.younger+'&older='+time.older:year)+'&bbox='+bbox+'&iceScenario='+scenario+(revision===undefined?'':'&rev='+encodeURIComponent(String(revision)))
  // At most 100 features of at most 100 kB each.
  const options={signal,maximumBytes:12_000_000,
   validate:(value:unknown)=>{const v=value as {type?:unknown;features?:unknown};if(v?.type!=='FeatureCollection'||!Array.isArray(v.features)||v.features.length>100)throw Error('空间图层格式不可用')},
   createError:(failure:{kind:string;status?:number})=>Object.assign(Error(failure.kind==='status'?'空间图层暂不可用；可放大视野后重试':'空间图层格式不可用'),{status:failure.status})}
  // The box is first widened to a 10° grid so nearby views share one CDN-cached answer; features outside the view are
  // clipped by the projection. Over the 100-feature limit (413) the request narrows: exact box, then the single year.
  const snapped=snapBox(box)
  const attempts:[string,Span][]=yearBound?[[box,'year']]:[...snapped===box?[]:[[snapped,'bucket'] as [string,Span]],[box,'bucket'],[box,'year']]
  let data:{features:SpatialFeature[]}|undefined,span:Span='year'
  for(const[index,[bbox,attemptSpan]]of attempts.entries()){
   try{data=await fetchJson<{features:SpatialFeature[]}>(url(bbox,attemptSpan),options);span=attemptSpan;break}
   catch(error){if((error as {status?:number}).status!==413||index===attempts.length-1)throw error}
  }
  const features:SpatialFeature[]=data!.features.map((f:SpatialFeature)=>{if(!f.properties?.entityId||!['LineString','MultiLineString','Polygon','MultiPolygon'].includes(f.geometry?.type))throw Error('空间几何格式不可用');validateSpatialGeometry(f.geometry);return f.geometry.type==='Polygon'||f.geometry.type==='MultiPolygon'?{...f,geometry:forD3(f.geometry)}:f})
  return{features,span}
 },({features,span})=>setState({key:span==='year'?bucketKey+'|'+year:bucketKey,features,span,ok:true,status:''}))
 .catch(e=>setState({key:yearBound?bucketKey+'|'+year:bucketKey,features:[],span:yearBound?'year':'bucket',ok:false,status:e instanceof Error?e.message:'空间图层不可用'}))},180)
 useEffect(()=>{load(bucketKey,year,box,iceScenario,yearBound);return()=>{load.cancel();request.cancel()}},[load,request,key,bucketKey,year,box,iceScenario,yearBound])
 const allowed=useMemo(()=>new Set(ids),[ids])
 const current=state.key===key
 // Features valid in the displayed year (a bucket answer holds the whole bucket), in server order.
 const inYear=useMemo(()=>!current?noFeatures:state.span==='year'?state.features:state.features.filter(f=>validAt(f.properties.older,f.properties.younger,year)),[current,state,year])
 const features=useMemo(()=>{
  if(!inYear.length)return noFeatures
  const visible=inYear.filter(f=>allowed.has(f.properties.entityId))
  return visible.length===inYear.length?inYear:visible.length?visible:noFeatures
 },[inYear,allowed])
 const ice=features.some(feature=>feature.properties.role==='ice-extent-area')
 const model=features.some(feature=>feature.properties.role==='model-activity-area')
 const other=features.some(feature=>!['ice-extent-area','model-activity-area'].includes(feature.properties.role))
 const style=iceStyles[iceScenario]
 const legends=[ice&&`${style.colorName}：NADI-1 ${style.label} · 最近作者时片`,model&&'橙色：模拟全期累计高活动区',other&&'路线与分布：范围不代表确定边界'].filter(Boolean)
 const status=legends.length?legends.join(' · '):inYear.length?'当前筛选无可见时空图层':state.ok?'当前年代与视野暂无可用路线／分布几何':state.status
 return{features,status:current?status:'正在读取时空图层…'}
}
