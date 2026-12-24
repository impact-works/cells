import http from 'node:http'
import { watch } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { buffer } from 'node:stream/consumers'
import { DB } from './database.mjs'

let api, version = 0, timer
async function bundle() {
  execFileSync(process.execPath, ['scripts/bundle.mjs'])
  api = (await import('../worker/index.js?' + ++version)).default
}

await bundle()
watch('worker', (_, name) => {
  if (name === 'index.js') return
  clearTimeout(timer)
  timer = setTimeout(() => bundle().catch(console.error), 120)
})

const param = (key, fallback) => process.argv.includes(key) ? process.argv[process.argv.indexOf(key)+1] : fallback
const port = Number(param('--port', process.env.PORT || 5173))
http.createServer(async (req, res) => {
  try {
    const data = await buffer(req)
    const url = new URL(req.url, 'http://' + req.headers.host)
    const headers = new Headers(req.headers)
    if (headers.get('origin') && headers.get('sec-fetch-site') === 'same-origin') headers.set('origin', url.origin)
    const request = new Request(url, {headers, method:req.method, body:data.length ? data : undefined})
    const response = await api.fetch(request, {DB})
    res.writeHead(response.status, Object.fromEntries(response.headers))
    res.end(Buffer.from(await response.arrayBuffer()))
  } catch (err) {
    console.error(err)
    res.writeHead(500)
    res.end('Preview error')
  }
}).listen(port, param('--host', '127.0.0.1'), () => console.log('Preview port', port))
