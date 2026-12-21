import{chromium}from'playwright-core'
import{existsSync,mkdirSync}from'node:fs'

export async function openBrowserCheck() {
  const argument=(name,fallback)=>{const i=process.argv.indexOf('--'+name);return i>0?process.argv[i+1]:fallback}
  const base=argument('url','http://127.0.0.1:4319'),shots=argument('shots')
  const chrome=argument('chrome',['C:/Program Files/Google/Chrome/Application/chrome.exe','/usr/bin/google-chrome','/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].find(existsSync))
  if(shots)mkdirSync(shots,{recursive:true})
  const browser=await chromium.launch({executablePath:chrome,headless:true})
  return { base, shots, browser }
}
