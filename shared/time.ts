/** Years before 1950 (BP). Geological ages are approximate, not calibrated dates. */
export const MAX_AGE = 7_000_000
export const MIN_AGE = -10_000
export const KNEE = 1_000
export type TimeScale='log'|'linear'
export interface TimeWindow {older:number;younger:number}
export const CIVILIZATION_WINDOW: Readonly<TimeWindow> = {older:12_000,younger:-100}
export function timePosition(age:number,scale:TimeScale,window:TimeWindow):number{
  const transform=(value:number)=>scale==='log'?Math.sign(value)*Math.log1p(Math.abs(value)/KNEE):value
  return (transform(window.older)-transform(age))/(transform(window.older)-transform(window.younger))
}
export function timeAt(position:number,scale:TimeScale,window:TimeWindow):number{
  const p=Math.max(0,Math.min(1,position))
  if(p===0)return window.older
  if(p===1)return window.younger
  if(scale==='linear')return window.older+(window.younger-window.older)*p
  const transform=(v:number)=>Math.sign(v)*Math.log1p(Math.abs(v)/KNEE)
  const value=transform(window.older)*(1-p)+transform(window.younger)*p
  return Math.sign(value)*KNEE*Math.expm1(Math.abs(value))
}
export function zoomTimeWindow(window:TimeWindow,scale:TimeScale,age:number,factor:number):TimeWindow{
  const center=Math.max(0,Math.min(1,timePosition(age,scale,window)))
  const global={older:MAX_AGE,younger:MIN_AGE}
  const left=timePosition(window.older,scale,global),right=timePosition(window.younger,scale,global)
  const span=Math.max(.0001,Math.min(1,(right-left)*factor)),anchor=timePosition(age,scale,global)
  const start=Math.max(0,Math.min(1-span,anchor-span*center))
  return {older:timeAt(start,scale,global),younger:timeAt(start+span,scale,global)}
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
  if (age < 0) return `${Math.round(age)} BP · ${1950-Math.round(age)} CE`
  if (age >= 1_000_000) return `${Number((age / 1_000_000).toFixed(2))} Ma`
  if (age >= 1_000) return `${Number((age / 1_000).toFixed(1))} ka`
  return `${Math.round(age)} BP`
}
