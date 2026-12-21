import {readFileSync as read,writeFileSync} from 'node:fs'
const source=file=>read('worker/'+file,'utf8')
function render({title,description,content,styles,script,home='',current=''}){
 return source('page.html')
  .replaceAll('{{title}}',title).replaceAll('{{description}}',description)
  .replaceAll('{{home}}',home).replace('{{pricing}}',current?'#top':'pricing.html').replace('{{current}}',current)
  .replace('<!-- CONTENT -->',()=>content)
  .replace('/* STYLES */',()=>['site.css','examples.css'].concat(styles).map(source).join('\n'))
  .replace('/* SCRIPT */',()=>source('main.js').replace('/* INTERACTION */',()=>source(script)))
}
const page=render({
 title:'Cells — Social data',
 description:'Cells is an open-source Airtable alternative in development for community groups and public research teams. Share selected fields over AT Protocol so other people can follow your updates in their own tools.',
 content:source('home.html').replace('<!-- BENEFITS -->',()=>source('benefits.html')).replace('<!-- STORIES -->',()=>source('stories.html')),
 styles:['benefits.css','stories.css'],script:'demo.js'
})
const pricing=render({
 title:'Pricing — Cells',
 description:'Public records and collaborators are free. Estimate the monthly cost of hosting private records for your group with Cells.',
 content:source('pricing.html'),styles:'pricing.css',script:'pricing.js',
 home:'./',current:' aria-current="page"'
})
const types={'tour.svg':'image/svg+xml','cast.webp':'image/webp','characters.webp':'image/webp','friends.webp':'image/webp','cells.webp':'image/webp','dm-400.woff':'font/woff','dm-700.woff':'font/woff','icon.svg':'image/svg+xml','OFL.txt':'text/plain'}
const assets=Object.fromEntries(Object.entries(types).map(([name,type])=>['/'+name,[type,read('worker/'+name,'base64')]]))
writeFileSync('worker/index.js',read('worker/backend.js','utf8')+'\nconst page='+JSON.stringify(page)+';\nconst pricing='+JSON.stringify(pricing)+';\nconst assets='+JSON.stringify(assets)+';\n')
