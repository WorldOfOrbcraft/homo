import {useEffect,useState} from 'react'
import {bpToCalendar,calendarToBP} from '../shared/calendar'
import {MIN_AGE} from '../shared/time'
import {useDebouncedCallback} from '@dajiaohuang/orbcraft/react/hooks'

export function PoliticalControls({age,onAgeChange}:{age:number;onAgeChange:(bp:number)=>void}){
 const [playing,setPlaying]=useState(false)
 const calendar=bpToCalendar(age)
 // Playback advances one year a second after each year is shown, and stops at the youngest year.
 const running=playing&&age>MIN_AGE
 const step=useDebouncedCallback(()=>{const next=Math.round(age)-1;onAgeChange(next);if(next<=MIN_AGE)setPlaying(false)},1000)
 useEffect(()=>{if(running)step();else step.cancel()},[running,age,step])
 return <section className="political-controls floating-panel" aria-label="年度政权地图">
  <strong>年度政权地图</strong>
  <label>年份 <input aria-label="公历年份" type="number" min="1" max="7000000" value={calendar.year} onChange={e=>{const year=Number(e.target.value);if(Number.isSafeInteger(year)&&year>=1&&year<=7000000){setPlaying(false);onAgeChange(calendarToBP(year,calendar.era))}}}/></label>
  <select aria-label="纪元" value={calendar.era} onChange={e=>{setPlaying(false);onAgeChange(calendarToBP(calendar.year,e.target.value as 'BCE'|'CE'))}}><option value="BCE">BCE</option><option value="CE">CE</option></select>
  <button onClick={()=>{setPlaying(false);onAgeChange(Math.round(age)+1)}} aria-label="前一年">−1 年</button>
  <button onClick={()=>setPlaying(!running&&age>MIN_AGE)} aria-label={running?'暂停年度播放':'播放年度'}>{running?'暂停':'播放'}</button>
  <button onClick={()=>{setPlaying(false);onAgeChange(Math.round(age)-1)}} aria-label="后一年">+1 年</button>
 </section>
}
