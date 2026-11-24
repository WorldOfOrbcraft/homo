/** Astronomical year 0 corresponds to 1 BCE; BP is relative to 1950 CE. */
export function calendarToBP(year:number,era:'BCE'|'CE'):number {
  if(!Number.isSafeInteger(year)||year<1) throw new Error('Calendar year must be a positive integer')
  return 1950-(era==='BCE'?1-year:year)
}
export function bpToCalendar(bp:number):{year:number;era:'BCE'|'CE'} {
  const astronomical=1950-Math.round(bp)
  return astronomical<=0?{year:1-astronomical,era:'BCE'}:{year:astronomical,era:'CE'}
}
