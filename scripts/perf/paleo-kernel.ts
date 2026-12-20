// First paleo-terrain paint of a fresh realm, with and without warming Orbcraft's epoch kernel first, as the paleo-terrain
// worker (src/workers/paleoTerrain.worker.ts) does since the 0.47 adoption:
//   bun scripts/perf/paleo-kernel.ts [--runs 7]
// Each run is a new Bun process. "cold" paints at once: the first large paint starts loading the kernel chunk and paints with
// the TypeScript reference (Orbcraft 0.42). "warm" awaits loadEpochKernel({compile: true}) first (Orbcraft 0.45; 0.47 adds a
// small optimising run), which the worker overlaps with the grid downloads. The grids are synthetic (smooth relief with an
// ice cap) at the two sizes the page requests; every run's pixels must give the same checksum.
import {spawnSync} from 'node:child_process'
import {loadEpochKernel} from '@dajiaohuang/orbcraft/terrain/epochs'
import {terrainPixels} from '../../shared/paleoTerrain'

const sizes=[[361,181],[1441,721]] as const
function grid(width:number,height:number,shift:number){
  const values=new Float32Array(width*height*2)
  for(let y=0;y<height;y++)for(let x=0;x<width;x++){
    const lon=x/(width-1)*2*Math.PI,lat=(.5-y/(height-1))*Math.PI,i=y*width+x
    values[i]=2600*Math.sin(3*lon+shift)*Math.cos(2*lat)+1400*Math.sin(7*lon)*Math.sin(5*lat)-900
    values[width*height+i]=lat>1.1?2000*(lat-1.1):0
  }
  return values
}
function checksum(bytes:Uint8Array){let h=2166136261;for(let i=0;i<bytes.length;i++){h^=bytes[i];h=Math.imul(h,16777619)}return (h>>>0).toString(16)}

const mode=process.argv[2]
if(mode==='cold'||mode==='warm'){
  const [width,height]=sizes[Number(process.argv[3])]
  const a=grid(width,height,0),b=grid(width,height,.3)
  let warmMs=0
  if(mode==='warm'){const t=performance.now();await loadEpochKernel({compile:true});warmMs=performance.now()-t}
  const t=performance.now(),result=terrainPixels(a,b,.4,width,height,-60),paintMs=performance.now()-t
  const second=performance.now();terrainPixels(a,b,.6,width,height,-60);const nextMs=performance.now()-second
  console.log(JSON.stringify({mode,width,height,warmMs,paintMs,nextMs,checksum:checksum(result.pixels)}))
}else{
  const runs=Number(process.argv[process.argv.indexOf('--runs')+1])||7
  const median=(values:number[])=>{const s=[...values].sort((p,q)=>p-q);return s[s.length>>1]}
  for(const [index,[width,height]] of sizes.entries()){
    const rows:Record<string,{warmMs:number;paintMs:number;nextMs:number;checksum:string}[]>={cold:[],warm:[]}
    for(let run=0;run<runs;run++)for(const m of ['cold','warm']){
      const child=spawnSync(process.execPath,[import.meta.path,m,String(index)],{encoding:'utf8',timeout:120_000})
      if(child.status!==0)throw Error(child.stderr)
      rows[m].push(JSON.parse(child.stdout.trim().split('\n').at(-1)!))
    }
    const sums=new Set([...rows.cold,...rows.warm].map(row=>row.checksum))
    if(sums.size!==1)throw Error(`checksums differ at ${width} × ${height}: ${[...sums].join(', ')}`)
    console.log(`${width} × ${height} (${runs} runs, checksum ${[...sums][0]}): cold first paint ${median(rows.cold.map(r=>r.paintMs)).toFixed(1)} ms, `+
      `second ${median(rows.cold.map(r=>r.nextMs)).toFixed(1)} ms; warm-up ${median(rows.warm.map(r=>r.warmMs)).toFixed(1)} ms, `+
      `then first paint ${median(rows.warm.map(r=>r.paintMs)).toFixed(1)} ms, second ${median(rows.warm.map(r=>r.nextMs)).toFixed(1)} ms`)
  }
}
