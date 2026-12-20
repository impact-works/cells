// Render the real landing page locally. Strip the experiment and submission
// code entirely so this review copy works offline even on a file:// URL.
import './bundle.mjs'
import {writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'

const {default:worker}=await import('../worker/index.js')
const get=async path=>{
  const res=await worker.fetch(new Request('https://cells.test'+path),{})
  assert.equal(res.status,200,path)
  return res
}

await exportPage('/','preview.html')
await exportPage('/pricing.html','pricing.html')

async function exportPage(route,file){
  const source=await (await get(route)).text()
  const policy="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:; font-src data:; connect-src 'none'; form-action 'none'; base-uri 'none'"
  let html=source
    .replaceAll('href="./#','href="preview.html#')
    .replace('<meta charset="utf-8">', '<meta charset="utf-8">\n<meta http-equiv="Content-Security-Policy" content="'+policy+'">')
    .replace(/<meta property="og:image"[^>]+>\n|<link rel="preload"[^>]+>\n/g,'')
    .replace(/<script>[\s\S]*?<\/script>/,
      '<script>document.documentElement.dataset.arm = new URLSearchParams(location.search).get("preview")==="delegate" ? "delegate" : "social"</script>')
    .replace(/const \{preview,\.\.\.exposure\}[\s\S]*?(?=\$\('privacy'\)\.onclick)/,
      'function track() {}\n')
    .replace(/const form=\$\('signup'\)[\s\S]*?(?=<\/script>)/,
      "$('signup').addEventListener('submit', e=>{e.preventDefault();$('fields').hidden=true;mark('feedback','Offline preview. No email was sent or saved.');$('follow').hidden=false})\n"+
      "$('workflow').addEventListener('keydown', e=>{if(e.key==='Enter')e.preventDefault()})\n"+
      "$('sendDetails').onclick=()=>mark('opStatus','Offline preview. Nothing was sent.')\n")
    .replace(' method="post" action="/api/interest"',' autocomplete="off"')
    .replace('name="email" type="email" autocomplete="email"','type="email" autocomplete="off"')
    .replace('We’ll only email you about Cells and early access.', 'Offline preview. Signups are disabled.')
    .replace(/<div id="collection">[\s\S]*?(?=<form method="dialog">)/,
      '<p>This offline copy has no tracking. Nothing you enter is sent to Cells.</p>')

  // Replace only URL references. Fragment links to SVG symbols and page sections stay intact.
  const urlPattern=/(?:href="|src="|url\()(\/[^"\s)]+)/g
  const assets=new Set(Array.from(html.matchAll(urlPattern),match=>match[1]))
  for (const path of assets) {
    const res=await get(path)
    const data='data:'+res.headers.get('content-type')+';base64,'+Buffer.from(await res.arrayBuffer()).toString('base64')
    html=html.replaceAll(path,()=>data)
  }
  assert(!/localStorage|\/api\/|\bfetch\(|crypto\.randomUUID\(/.test(html),'Check for new tracking or signup code before exporting')
  assert(!/(?:href="|src="|url\()(?!(?:data:|#|pricing\.html"|preview\.html#))/.test(html),'Check for external assets before exporting')
  writeFileSync(file,html)
  console.log('Saved '+file+' with '+assets.size+' local assets.')
}
