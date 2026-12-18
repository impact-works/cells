import {readFileSync as read,writeFileSync} from 'node:fs'
const page=read('worker/page.html','utf8')
  .replace('<!-- STORIES -->',()=>read('worker/stories.html','utf8'))
  .replace('/* STYLES */',()=>read('worker/site.css','utf8')+'\n'+read('worker/examples.css','utf8')+'\n'+read('worker/stories.css','utf8'))
  .replace('/* SCRIPT */',()=>read('worker/main.js','utf8'))
const types={'tour.svg':'image/svg+xml','cast.webp':'image/webp','characters.webp':'image/webp','friends.webp':'image/webp','cells.webp':'image/webp','dm-400.woff':'font/woff','dm-700.woff':'font/woff','icon.svg':'image/svg+xml','OFL.txt':'text/plain'}
const assets=Object.fromEntries(Object.entries(types).map(([name,type])=>['/'+name,[type,read('worker/'+name,'base64')]]))
writeFileSync('worker/index.js',read('worker/backend.js','utf8')+'\nconst page='+JSON.stringify(page)+';\nconst assets='+JSON.stringify(assets)+';\n')
