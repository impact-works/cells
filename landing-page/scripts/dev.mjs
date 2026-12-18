import http from 'node:http'
import {DatabaseSync} from 'node:sqlite'
import {readFileSync,readdirSync,watch} from 'node:fs'
import {execFileSync} from 'node:child_process'
const db=new DatabaseSync(':memory:')
for(const f of readdirSync('drizzle').sort())db.exec(readFileSync('drizzle/'+f,'utf8'))
const DB={prepare(q){const stmt=db.prepare(q);return{bind:(...args)=>({run:()=>stmt.run(...args)})}},batch:async stmts=>stmts.map(s=>s.run())}
let api,version=0
async function bundle(){
 execFileSync('node',['scripts/bundle.mjs'])
 api=(await import('../worker/index.js?'+(++version))).default
}
await bundle()
let timer
watch('worker',(_,name)=>{if(name!=='index.js'){clearTimeout(timer);timer=setTimeout(()=>bundle().catch(console.error),120)}})
const param=(key,fallback)=>process.argv.includes(key)?process.argv[process.argv.indexOf(key)+1]:fallback
const port=Number(param('--port',process.env.PORT||5173))
http.createServer(async(req,res)=>{
 try{
 const data=[]
 for await (const b of req)data.push(b)
 const url=new URL(req.url,'http://'+req.headers.host)
 const headers=new Headers(req.headers)
 if(headers.get('origin')&&headers.get('sec-fetch-site')==='same-origin')headers.set('origin',url.origin)
 const response=await api.fetch(new Request(url,{headers,method:req.method,body:data.length?Buffer.concat(data):undefined}),{DB})
 res.writeHead(response.status,Object.fromEntries(response.headers))
 res.end(Buffer.from(await response.arrayBuffer()))
 }catch(err){console.error(err);res.writeHead(500);res.end('Preview error')}
}).listen(port,param('--host','127.0.0.1'),()=>console.log('Preview port',port))
