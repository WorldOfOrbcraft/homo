import{useCallback,useLayoutEffect,useRef}from'react'
/** Stable UI callback with the latest committed state; avoids propagating age ticks. */
export function useEvent<Args extends unknown[],Result>(callback:(...args:Args)=>Result){
 const latest=useRef(callback);useLayoutEffect(()=>{latest.current=callback})
 return useCallback((...args:Args)=>latest.current(...args),[])
}
