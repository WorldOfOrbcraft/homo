import {useRef} from 'react'
import type {PointerEvent} from 'react'

/**
 * The grab bar of a panel on a narrow screen (CSS shows it below 700 px only). Dragging it down moves the panel with
 * the finger and a pull of 80 px or more, or a quick flick, closes it; a shorter pull lets it spring back. The panel is moved
 * by its own transform (not through state), so the drag costs no render of the panel's content.
 */
export function SheetHandle({onClose}:{onClose:()=>void}){
  const drag=useRef<{id:number;startY:number;lastY:number;lastT:number;velocity:number;panel:HTMLElement}|null>(null)
  const down=(event:PointerEvent<HTMLButtonElement>)=>{
    const panel=event.currentTarget.closest<HTMLElement>('.floating-panel')
    if(!panel)return
    event.currentTarget.setPointerCapture(event.pointerId)
    drag.current={id:event.pointerId,startY:event.clientY,lastY:event.clientY,lastT:event.timeStamp,velocity:0,panel}
    panel.style.transition='none'
  }
  const move=(event:PointerEvent<HTMLButtonElement>)=>{
    const state=drag.current
    if(!state||state.id!==event.pointerId)return
    const dy=Math.max(0,event.clientY-state.startY)
    const dt=event.timeStamp-state.lastT
    if(dt>0)state.velocity=(event.clientY-state.lastY)/dt
    state.lastY=event.clientY;state.lastT=event.timeStamp
    state.panel.style.transform=`translateY(${dy}px)`
  }
  const end=(event:PointerEvent<HTMLButtonElement>,cancelled:boolean)=>{
    const state=drag.current
    if(!state||state.id!==event.pointerId)return
    drag.current=null
    const dy=Math.max(0,event.clientY-state.startY)
    state.panel.style.transition='transform .18s ease'
    if(!cancelled&&(dy>=80||(dy>20&&state.velocity>.6))){state.panel.style.transform='translateY(100%)';window.setTimeout(()=>{state.panel.style.transition='';state.panel.style.transform='';onClose()},160)}
    else{state.panel.style.transform='';window.setTimeout(()=>{state.panel.style.transition=''},200)}
  }
  return <button type="button" className="sheet-handle" aria-label="向下拖动关闭面板，或按回车关闭" onPointerDown={down} onPointerMove={move} onPointerUp={event=>end(event,false)} onPointerCancel={event=>end(event,true)} onClick={event=>{if(event.detail===0)onClose()}}><span aria-hidden="true"/></button>
}
