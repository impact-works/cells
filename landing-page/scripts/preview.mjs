import { writeFileSync } from 'node:fs'
import assert from 'node:assert/strict'
import { assets, pages } from './bundle.mjs'

const { page, pricing } = pages({
  assignment: 'document.documentElement.dataset.arm = new URLSearchParams(location.search).get("preview")==="delegate" ? "delegate" : "social"',
  signup: `function track() {}
form.addEventListener('submit', e=>{
  e.preventDefault()
  followUp('Offline preview. No email was sent or saved.')
})
$('sendDetails').onclick=()=>mark('opStatus','Offline preview. Nothing was sent.')`
})

exportPage(page, 'preview.html')
exportPage(pricing, 'pricing.html')

function exportPage(source, file) {
  const policy = "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:; font-src data:; connect-src 'none'; form-action 'none'; base-uri 'none'"
  const embedded = new Set()
  const html = source
    .replaceAll('href="./#', 'href="preview.html#')
    .replace('<meta charset="utf-8">', `<meta charset="utf-8">\n<meta http-equiv="Content-Security-Policy" content="${policy}">`)
    .replace(/<meta property="og:image"[^>]+>\n|<link rel="preload"[^>]+>\n/g, '')
    .replace(' method="post" action="/api/interest"', ' autocomplete="off"')
    .replace('name="email" type="email" autocomplete="email"', 'type="email" autocomplete="off"')
    .replace('We’ll only email you about Cells and early access.', 'Offline preview. Signups are disabled.')
    .replace(/<div id="collection">[\s\S]*?<\/div>/, '<p>This offline copy has no tracking. Nothing you enter is sent to Cells.</p>')
    .replace(/(href="|src="|url\()(\/[^"\s)]+)/g, (_, prefix, url) => {
      const path = url.split('?')[0]
      const [type, data] = assets[path]
      embedded.add(path)
      return `${prefix}data:${type};base64,${data}`
    })

  assert(!/localStorage|\/api\/|\bfetch\(|crypto\.randomUUID\(/.test(html), 'Check for new tracking or signup code before exporting')
  assert(!/(?:href="|src="|url\()(?!(?:data:|#|pricing\.html"|preview\.html#))/.test(html), 'Check for external assets before exporting')
  writeFileSync(file, html)
  console.log(`Saved ${file} with ${embedded.size} local assets.`)
}
