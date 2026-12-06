import{nearestIndex}from'@dajiaohuang/orbcraft/data/shards'
// Samples are descending in BP; a tie goes to the older sample. Never extrapolate beyond the published series.
export function seaLevelSample(points:[number,number][],age:number){
 if(!points.length||!Number.isFinite(age)||age>points[0][0]||age<points.at(-1)![0])return null
 return points[nearestIndex(points.map(point=>point[0]),age,{descending:true})]
}
