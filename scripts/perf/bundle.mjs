// Build output sizes: every file raw / gzip / brotli, what the first screen requests, totals and the 20 largest files.
//   node scripts/perf/bundle.mjs [dist dir] [--json out.json]
// "First screen" is index.html plus the scripts, stylesheets and modulepreloads it names, and the chunks those
// entry modules import statically (followed through `import` statements in the built files).
import{readFileSync,readdirSync,statSync,writeFileSync}from'node:fs'
import{join,relative,dirname}from'node:path'
import{gzipSync,brotliCompressSync,constants}from'node:zlib'
const args=process.argv.slice(2),jsonAt=args.indexOf('--json'),out=jsonAt>=0?args[jsonAt+1]:null
const dist=args.find((a,i)=>!a.startsWith('--')&&(jsonAt<0||i!==jsonAt+1))??'dist'
const walk=dir=>readdirSync(dir).flatMap(name=>{const path=join(dir,name);return statSync(path).isDirectory()?walk(path):[path]})
const files=walk(dist).map(path=>{const bytes=readFileSync(path);return{file:relative(dist,path).replaceAll('\\','/'),raw:bytes.length,gzip:gzipSync(bytes,{level:9}).length,brotli:brotliCompressSync(bytes,{params:{[constants.BROTLI_PARAM_QUALITY]:11}}).length}})
const byName=new Map(files.map(f=>[f.file,f]))
const html=readFileSync(join(dist,'index.html'),'utf8')
const first=new Set(['index.html'])
const queue=[...html.matchAll(/(?:src|href)="\/?([^"]+\.(?:js|css))"/g)].map(m=>m[1])
while(queue.length){const file=queue.shift();if(first.has(file)||!byName.has(file))continue;first.add(file)
 if(file.endsWith('.js'))for(const m of readFileSync(join(dist,file),'utf8').matchAll(/(?:^|[;}\n])\s*import\s*(?:[^'"()]*?from\s*)?["']\.\/([^"']+)["']/g))queue.push(join(dirname(file),m[1]).replaceAll('\\','/'))}
const sum=(list,key)=>list.reduce((s,f)=>s+f[key],0)
const firstFiles=files.filter(f=>first.has(f.file))
const report={dist,files:files.length,total:{raw:sum(files,'raw'),gzip:sum(files,'gzip'),brotli:sum(files,'brotli')},
 firstScreen:{requests:firstFiles.length,raw:sum(firstFiles,'raw'),gzip:sum(firstFiles,'gzip'),brotli:sum(firstFiles,'brotli'),files:firstFiles.map(f=>f.file)},
 entries:files.filter(f=>/\.(js|css|html)$/.test(f.file)).sort((a,b)=>b.raw-a.raw),largest:[...files].sort((a,b)=>b.raw-a.raw).slice(0,20)}
if(out)writeFileSync(out,JSON.stringify(report,null,1)+'\n')
const kb=n=>(n/1024).toFixed(1)
console.log(`${report.files} files · total ${kb(report.total.raw)} KB raw / ${kb(report.total.gzip)} KB gzip / ${kb(report.total.brotli)} KB br`)
console.log(`first screen: ${report.firstScreen.requests} requests · ${kb(report.firstScreen.raw)} KB raw / ${kb(report.firstScreen.gzip)} KB gzip / ${kb(report.firstScreen.brotli)} KB br`)
console.log('| 文件 | 原始 KB | gzip KB | brotli KB |\n| --- | ---: | ---: | ---: |')
for(const f of report.entries)console.log(`| ${f.file}${first.has(f.file)?' ★':''} | ${kb(f.raw)} | ${kb(f.gzip)} | ${kb(f.brotli)} |`)
