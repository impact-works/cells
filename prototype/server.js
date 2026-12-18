import {createServer} from 'node:http'
import {readFileSync} from 'node:fs'
import {openSpace} from './space.js'
const space=openSpace(),port=Number(process.env.PORT||6060)
createServer(async(req,res)=>{
  res.setHeader('Cache-Control','no-store')
  res.setHeader('Content-Type','application/json')
  const reply=data=>res.end(JSON.stringify(data))
  try{
    if(!['localhost:'+port,'127.0.0.1:'+port].includes(req.headers.host)) throw Error('Local requests only')
    if(req.method==='GET'&&req.url==='/'){
      res.setHeader('Content-Type','text/html; charset=utf-8')
      return res.end(readFileSync(new URL('./index.html',import.meta.url)))
    }
    if(req.url==='/state'&&req.method==='GET')return reply(space.read())
    if(['/commands','/examples'].includes(req.url)&&req.method==='POST'&&req.headers['content-type']==='application/json'&&
       (!req.headers.origin||req.headers.origin==='http://'+req.headers.host)){
      let body=''
      for await(const chunk of req.setEncoding('utf8')){body+=chunk;if(body.length>65536) throw Error('Request too large')}
      if(req.url==='/examples')return reply(space.preview(JSON.parse(body).model))
      return reply(space.execute(JSON.parse(body),'Grid'))
    }
    res.statusCode=404;reply({error:'Unknown request'})
  }catch(e){res.statusCode=400;reply({error:e.message})}
}).listen(port,'127.0.0.1',()=>console.log('Cells • http://127.0.0.1:'+port))
