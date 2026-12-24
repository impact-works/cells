import './preview.mjs'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {runInNewContext} from 'node:vm'

const html=readFileSync('preview.html','utf8')
const price=readFileSync('pricing.html','utf8')
for (const page of [html,price]) {
  const scripts=[...page.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(match=>match[1])
  assert.equal(scripts.length,2)
  for(const source of scripts)new Function(source)
  for(const [search,arm] of [['','social'],['?test=switch','social'],['?preview=delegate','delegate'],['?preview=general','social']]){
    const document={documentElement:{dataset:{}}}
    runInNewContext(scripts[0],{location:{search},document,URLSearchParams})
    assert.equal(document.documentElement.dataset.arm,arm)
  }
  assert(page.includes("connect-src 'none'; form-action 'none'"))
  assert(page.includes('Offline preview. Signups are disabled.'))
  assert(!/localStorage|\/api\/|\bfetch\(/.test(page))
  assert(page.includes('id="follow"')&&page.includes("$('follow').hidden=false"))
}
for(const path of ['dm-400.woff','dm-700.woff','characters.webp','friends.webp','cast.webp','tour.svg','icon.svg']){
  assert(html.includes(readFileSync('worker/'+path,'base64')),path)
}
assert(html.includes("function reflectDates()"))
assert(html.includes('id="guideNote"')&&html.includes('id="directory"'))
assert(html.includes('href="pricing.html"')&&price.includes('href="preview.html#top"'))
assert(price.includes('id="records"')&&price.includes('id="recordSlider"')&&price.includes('function updatePrice()'))
assert(html.includes('function drawScroll()')&&html.includes('prefers-reduced-motion'))
assert(html.includes('Cells is in development.')&&html.includes('id="pricing"'))
assert.equal(new Set([...readFileSync('worker/icon.svg','utf8').matchAll(/fill="(#[0-9a-f]{6})"/ig)].map(m=>m[1])).size,4)
console.log('Standalone assets, four-colour symbol, offline isolation and both introductions passed.')
