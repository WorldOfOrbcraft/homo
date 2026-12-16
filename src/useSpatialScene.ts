import{useEffect,useMemo,useState}from'react'
import{LatestRequest}from'@dajiaohuang/orbcraft'
import{geometryAt}from'./reading'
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
export function useSpatialScene(age:number,view:Camera,projection:ProjectionId,size:Viewport,revision:string|number|undefined,ids:string[],iceScenario:IceScenario){
 const year=Math.round(age),bucket=spatialWindow(year)
 // The request is the time bucket, the queried box and the data revision: views that share them share one response,
 // and moving the year inside a bucket only refilters it.
 const bbox=useMemo(()=>{const bounds=visibleBounds(view,projection,size);return bounds[0]<-180||bounds[2]>180?GLOBAL_BOUNDS:bounds},[view,projection,size])
 const[request]=useState(()=>new LatestRequest<SpatialFeature[]>()),[state,setState]=useState<{key:string;features:SpatialFeature[];status:string;ok:boolean}>({key:'',features:noFeatures,status:'正在读取时空图层…',ok:false})
 const box=bbox.join(',')
 const key=JSON.stringify([bucket.younger,box,revision,iceScenario])
 const load=useDebouncedCallback((key:string,year:number,box:string,scenario:IceScenario)=>{request.run(async signal=>{
  const time=spatialWindow(year)
  const [west,south,east,north]=box.split(',').map(Number)
  const rows=await geometryAt<SpatialFeature>('spatial',time.younger,time.older,signal)
  const features=rows.filter(({feature,bbox})=>
    (!feature.properties.iceScenario||feature.properties.iceScenario===scenario)&&
    (!bbox||(bbox[0]<=east&&bbox[2]>=west&&bbox[1]<=north&&bbox[3]>=south))
  ).map(({feature:f})=>{validateSpatialGeometry(f.geometry);return f.geometry.type==='Polygon'||f.geometry.type==='MultiPolygon'?{...f,geometry:forD3(f.geometry)}:f})
  return features
 },features=>setState({key,features,ok:true,status:''}))
 .catch(()=>setState({key,features:[],ok:false,status:'静态空间图层暂不可用'}))},180)
 useEffect(()=>{load(key,bucket.younger,box,iceScenario);return()=>{load.cancel();request.cancel()}},[load,request,key,bucket.younger,box,iceScenario])
 const allowed=useMemo(()=>new Set(ids),[ids])
 const current=state.key===key
 // Features valid in the displayed year (a bucket answer holds the whole bucket), in release order.
 const inYear=useMemo(()=>!current?noFeatures:state.features.filter(f=>validAt(f.properties.older,f.properties.younger,year)),[current,state,year])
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
