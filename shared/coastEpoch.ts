import{nearestIndexLinear}from'@dajiaohuang/orbcraft/data/shards'
import type{GeographySource}from'./geography'
export function coastEpoch(source:GeographySource|undefined,age:number){
 const d=source?.data,oldest=Number(d?.older_bp),youngest=Number(d?.younger_bp)
 if(!d||!Number.isFinite(age)||!Number.isFinite(oldest)||!Number.isFinite(youngest)||age>oldest||age<youngest)return null
 if((d.epoch_scheme==='sunda-expanded-v1'||d.epoch_scheme==='regional-coast-v1')){
  // A hard model switch at 26 ka: never blend independent models.
  return age<=26000?Math.max(0,Math.min(26000,Math.round(age/500)*500)):Math.max(27000,Math.min(Math.floor(oldest/1000)*1000,Math.round(age/1000)*1000))
 }
 if(Array.isArray(d.epochs_bp)){
  const epochs=d.epochs_bp.filter((v):v is number=>typeof v==='number'&&Number.isFinite(v)&&v<=oldest&&v>=youngest)
  return epochs.length?epochs[nearestIndexLinear(epochs,age)]:null
 }
 const step=Number(d.time_step_bp)
 if(!Number.isFinite(step)||step<=0)return null
 const bp=Math.round(age/step)*step;return bp<=oldest&&bp>=youngest?bp:null
}
