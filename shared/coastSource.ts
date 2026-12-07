import type{GeographySource}from'./geography'
import{coastEpoch}from'./coastEpoch'
import{nearestLongitude}from'@dajiaohuang/orbcraft'
export function coastSource(choices:GeographySource[],id:string,age:number,center:[number,number],zoom=4,previousId=''){
 const selected=choices.find(s=>s.id===id);if(selected)return selected
 const global=choices.find(s=>s.id==='geography-paleo-coasts-de-groeve-2022')
 // A regional crop must never replace the whole-world layer at overview scale.
 // Keep an unavailable global source explicit when its age coverage is absent.
 const threshold=previousId===global?.id?3.3:previousId?2.7:3
 if(zoom<threshold&&global&&coastEpoch(global,age)!==null)return global
 const local=choices.find(s=>{const b=s.data.bbox;if(!Array.isArray(b)||b.length!==4||coastEpoch(s,age)===null||!['regional-coast-v1','sunda-expanded-v1'].includes(String(s.data.epoch_scheme)))return false;const lon=nearestLongitude(center[1],(Number(b[0])+Number(b[2]))/2);return lon>=b[0]&&lon<=b[2]&&center[0]>=b[1]&&center[0]<=b[3]})
 return local??global??choices.find(s=>coastEpoch(s,age)!==null)??choices[0]
}
