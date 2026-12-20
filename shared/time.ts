import {panWindow,timeToUnit,unitToTime,zoomWindow} from '@dajiaohuang/orbcraft/content'

/** Years before 1950 (BP). Geological ages are approximate, not calibrated dates. */
export const MAX_AGE = 7_000_000
export const MIN_AGE = -10_000
const KNEE = 1_000
export type TimeScale='log'|'linear'
export interface TimeWindow {older:number;younger:number}
export const CIVILIZATION_WINDOW: Readonly<TimeWindow> = {older:12_000,younger:-100}
export const FULL_WINDOW: Readonly<TimeWindow> = {older:MAX_AGE,younger:MIN_AGE}

// The page's two scales as one axis value that grows with age: the age itself, or a logarithm that runs symmetrically
// through 0 BP (the calendar years after 1950 are negative ages) with 1,000 years as its knee. Orbcraft's own log
// mapping (./content `TimeAxisMapping`) measures from the window's younger edge instead, so the page maps ages to this axis
// value and hands Orbcraft's linear `timeToUnit`, `unitToTime`, `zoomWindow` and `panWindow` the mapped window.
/** An age (BP) on the axis of a scale. */
export const axisValue=(age:number,scale:TimeScale)=>scale==='log'?Math.sign(age)*Math.log1p(Math.abs(age)/KNEE):age
/** The age (BP) at an axis value of a scale. */
export const axisAge=(value:number,scale:TimeScale)=>scale==='log'?Math.sign(value)*KNEE*Math.expm1(Math.abs(value)):value
/** A window of ages as a window of axis values. */
export const axisWindow=(window:TimeWindow,scale:TimeScale):TimeWindow=>({older:axisValue(window.older,scale),younger:axisValue(window.younger,scale)})

/** Position of an age across a window, 0 at its older edge and 1 at its younger one (outside the window: below 0 or above 1). */
export function timePosition(age:number,scale:TimeScale,window:TimeWindow):number{
  return timeToUnit(axisValue(age,scale),axisWindow(window,scale))
}
/** The age at a position across a window (clamped to the window); its edges give the window's own ages exactly. */
export function timeAt(position:number,scale:TimeScale,window:TimeWindow):number{
  const p=Math.max(0,Math.min(1,position))
  if(p===0)return window.older
  if(p===1)return window.younger
  return axisAge(unitToTime(p,axisWindow(window,scale)),scale)
}

// The narrowest window, as a share of the whole axis (about 500 years on the linear axis).
const MIN_SPAN=1e-4
/** A window of axis values back to ages; the edges of the whole time line come back as MAX_AGE and MIN_AGE exactly. */
function toAges(window:TimeWindow,scale:TimeScale):TimeWindow{
  const full=axisWindow(FULL_WINDOW,scale)
  return {older:window.older>=full.older?MAX_AGE:axisAge(window.older,scale),younger:window.younger<=full.younger?MIN_AGE:axisAge(window.younger,scale)}
}
/** A window of axis values kept inside the whole time line by moving it (its span kept), no wider than the line nor narrower than MIN_SPAN. */
function fitted(window:TimeWindow,scale:TimeScale,anchor:number):TimeWindow{
  const full=axisWindow(FULL_WINDOW,scale),total=full.older-full.younger
  let {older,younger}=window
  if(older-younger>=total)return full
  const least=total*MIN_SPAN
  if(older-younger<least){
    // Too narrow: widened around the anchor, which keeps its position across the window.
    const share=(older-anchor)/(older-younger)
    older=anchor+least*share;younger=older-least
  }
  return panWindow({older,younger},0,{},full)
}
/**
 * The window scaled by `factor` about an age (0.5 halves its span, 2 doubles it): the age keeps its position across the
 * window (an age outside it ends at the window's nearest edge), and the result is moved, not cut, to stay on the line.
 * Orbcraft's `zoomWindow` on the scale's axis.
 */
export function zoomTimeWindow(window:TimeWindow,scale:TimeScale,age:number,factor:number):TimeWindow{
  const axis=axisWindow(window,scale),anchor=axisValue(age,scale),span=axis.older-axis.younger
  // An age outside the window: the window is first moved so that the age is on its nearer edge.
  const around=anchor>axis.older?{older:anchor,younger:anchor-span}:anchor<axis.younger?{older:anchor+span,younger:anchor}:axis
  return toAges(fitted(zoomWindow(around,anchor,1/factor),scale,anchor),scale)
}
/** The window moved by a share of its width (positive toward the present), stopping at the ends of the time line. Orbcraft's `panWindow`. */
export function panTimeWindow(window:TimeWindow,scale:TimeScale,fraction:number):TimeWindow{
  const axis=axisWindow(window,scale)
  return toAges(fitted(panWindow(axis,fraction),scale,axis.older),scale)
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
