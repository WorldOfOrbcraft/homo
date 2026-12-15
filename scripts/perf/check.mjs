// Size and load measurements of the current dist/ and the idle-tab model, printed as a report (no limits);
// then the API cache and shared-index checks, which do fail.
//   node scripts/perf/check.mjs        (run after a build)
import{execFileSync}from'node:child_process'
import{readFileSync}from'node:fs'
import{fileURLToPath}from'node:url'
const root=fileURLToPath(new URL('../../',import.meta.url))
const run=(...args)=>execFileSync(process.execPath,args,{cwd:root,encoding:'utf8'})
const out=new URL('../../node_modules/.tmp/bundle.json',import.meta.url)
run('scripts/perf/bundle.mjs','dist','--json',fileURLToPath(out))
const bundle=JSON.parse(readFileSync(out,'utf8'))
const load=JSON.parse(run('scripts/perf/neon-load.mjs','--json'))
const entry=bundle.entries.find(f=>/^assets\/index-.*\.js$/.test(f.file))
const lazy=bundle.entries.filter(f=>f.file.endsWith('.js')&&!bundle.firstScreen.files.includes(f.file))
const basemap=bundle.entries.find(f=>/^assets\/basemap-.*\.js$/.test(f.file))
const idle=load.find(r=>r.scenario.startsWith('one idle tab')).after
const measures=[
 ['首屏传输（brotli）',bundle.firstScreen.brotli,'B'],
 ['首屏请求数（HTML、脚本、样式）',bundle.firstScreen.requests,''],
 ['应用入口脚本（原始）',entry?.raw,'B'],
 ['单个懒加载脚本（原始）',Math.max(...lazy.map(f=>f.raw)),'B'],
 ['底图懒加载块（原始）',basemap?.raw,'B'],
 ['产物总量（原始）',bundle.total.raw,'B'],
 ['空闲标签页 24 小时的库查询（模型）',idle.queries,''],
 ['空闲标签页 24 小时的计算唤醒小时（模型）',idle.awakeHours,'h'],
]
for(const[name,value,unit]of measures){const show=v=>v==null?'—':unit==='B'?(v/1024).toFixed(1)+' KB':v+unit;console.log(`· ${name}: ${show(value)}`)}
run('scripts/check-api.mjs')
console.log('✓ 接口缓存与停库兜底检查')
run('scripts/check-shared.mjs')
console.log('✓ 搜索与时间桶检查')
