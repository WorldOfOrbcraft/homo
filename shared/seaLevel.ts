// Samples are descending in BP. Never extrapolate beyond the published series.
export function seaLevelSample(points:[number,number][],age:number){
 if(!points.length||!Number.isFinite(age)||age>points[0][0]||age<points.at(-1)![0])return null
 let lo=0,hi=points.length-1
 while(lo<hi){const mid=(lo+hi)>>1;if(points[mid][0]>age)lo=mid+1;else hi=mid}
 const previous=Math.max(0,lo-1)
 return Math.abs(points[previous][0]-age)<=Math.abs(points[lo][0]-age)?points[previous]:points[lo]
}
