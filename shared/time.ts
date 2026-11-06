/** Years before 1950 (BP). Geological ages are approximate, not calibrated dates. */
export const MAX_AGE = 7_000_000
export const KNEE = 1_000
export type TimeScale='log'|'linear'
export interface TimeWindow {older:number;younger:number}
export function timePosition(age:number,scale:TimeScale,window:TimeWindow):number{
  const transform=(value:number)=>scale==='log'?Math.log1p(Math.max(0,value)/KNEE):value
  return (transform(window.older)-transform(age))/(transform(window.older)-transform(window.younger))
}
export function timeAt(position:number,scale:TimeScale,window:TimeWindow):number{
  const p=Math.max(0,Math.min(1,position))
  if(scale==='linear')return window.older+(window.younger-window.older)*p
  return KNEE*Math.expm1(Math.log1p(window.older/KNEE)*(1-p)+Math.log1p(window.younger/KNEE)*p)
}
export function zoomTimeWindow(window:TimeWindow,scale:TimeScale,age:number,factor:number):TimeWindow{
  const center=Math.max(0,Math.min(1,timePosition(age,scale,window)))
  const globalOlder=ageToPosition(window.older),globalYounger=ageToPosition(window.younger)
  if(scale==='log'){
    const span=Math.max(.0001,Math.min(1,(globalYounger-globalOlder)*factor)),anchor=ageToPosition(age)
    const left=Math.max(0,Math.min(1-span,anchor-span*center))
    return {older:positionToAge(left),younger:positionToAge(left+span)}
  }
  const span=Math.max(100,Math.min(MAX_AGE,(window.older-window.younger)*factor)),older=Math.min(MAX_AGE,Math.max(span,age+span*center))
  return {older,younger:older-span}
}
export function ageToPosition(age: number, maxAge = MAX_AGE): number {
  return 1 - Math.log1p(Math.max(0, Math.min(maxAge, age)) / KNEE) / Math.log1p(maxAge / KNEE)
}
export function positionToAge(position: number, maxAge = MAX_AGE): number {
  return KNEE * Math.expm1((1 - Math.max(0, Math.min(1, position))) * Math.log1p(maxAge / KNEE))
}
export function containsAge(interval:{older:number|null;younger:number|null},age:number):boolean{return(interval.older===null||interval.older>=age)&&(interval.younger===null||interval.younger<=age)}
export function formatAge(age: number|null): string {
  if(age===null)return '未限定'
  if (age === 0) return '0 BP · 1950'
  if (age >= 1_000_000) return `${Number((age / 1_000_000).toFixed(2))} Ma`
  if (age >= 1_000) return `${Number((age / 1_000).toFixed(1))} ka`
  return `${Math.round(age)} BP`
}
