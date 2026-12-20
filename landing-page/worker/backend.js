const fail=(status=400)=>Response.json({ok:false},{status})
const stories=['ski','directory','apps','research']
// Each event names a flag column in interest_visitors. Several older flags are dormant.
const events=['view','tour','example','delivery','budget','ski','research','remix','scenario','linked','report','answer','cta','start','story_delivery','story_budget','cta_budget',...stories.flatMap(s=>['story_'+s,'cta_'+s])]
const ctaSources=['nav','hero','faq','pricing','budget',...stories]
const roles=['built','contributor','inherited','curious']
const others=['Colleagues','Volunteers or members','Suppliers or clients','Other organisations','The public','Nobody yet']
const uuid=v=>typeof v==='string'&&/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(v)
export default {async fetch(req,env){
 const url=new URL(req.url), path=url.pathname
 if(req.method==='GET' && (path==='/'||path==='/pricing.html'))return new Response(path==='/'?page:pricing,{headers:{'content-type':'text/html;charset=utf-8','referrer-policy':'no-referrer','x-content-type-options':'nosniff','cache-control':'no-cache'}})
 if(req.method==='GET'&&Object.hasOwn(assets,path)){
  const [type,data]=assets[path]
  return new Response(Uint8Array.from(atob(data),c=>c.charCodeAt(0)),{headers:{'content-type':type,'cache-control':'public,max-age=3600','x-content-type-options':'nosniff'}})
 }
 if(req.method!=='POST'||!['/api/event','/api/interest','/api/details'].includes(path))return fail(404)
 if(req.headers.get('origin')!==url.origin||!req.headers.get('content-type')?.startsWith('application/json'))return fail(403)
 if(Number(req.headers.get('content-length'))>8192)return fail(413)
 const b=await req.json().catch(()=>null)
 if(!b||typeof b!=='object')return fail()
 const {id,group,source}=b
 if(!uuid(id)||!['direct','social','delegate'].includes(group)||typeof source!=='string'||!/^[a-z0-9_-]{1,50}$/i.test(source))return fail()
 const q=(sql,...args)=>env.DB.prepare(sql).bind(...args)
 const ops=[q("INSERT OR IGNORE INTO interest_visitors(id,arm,source) VALUES(?,?,?)",id,group,source)]
 if(path==='/api/event'){
  if(!events.includes(b.event))return fail()
  if(b.event!=='view')ops.push(q('UPDATE interest_visitors SET '+b.event+'=1 WHERE id=? AND arm=?',id,group))
 }else if(path==='/api/interest'){
  const {email,requestId,ctaFrom=null}=b
  if(!uuid(requestId)||typeof email!=='string'||!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email.trim())||email.length>254)return fail()
  if(ctaFrom!==null&&!ctaSources.includes(ctaFrom))return fail()
  ops.push(q(`INSERT OR IGNORE INTO interest(email,request_id,visitor,arm,source,cta_from)
   SELECT ?,?,id,arm,source,? FROM interest_visitors WHERE id=? AND arm=?`,
   email.trim().toLowerCase(),requestId,ctaFrom,id,group))
 }else{
  // Optional answers after signup. The first set of answers for a signup is kept.
  const {requestId,role=null,workflow='',others:who=[],call=false}=b
  if(!uuid(requestId)||(role!==null&&!roles.includes(role))||typeof workflow!=='string'||workflow.trim().length>200||
   !Array.isArray(who)||who.length>others.length||!who.every(o=>others.includes(o))||typeof call!=='boolean')return fail()
  const text=workflow.trim()||null, chosen=others.filter(o=>who.includes(o)).join(', ')||null
  if(!role&&!text&&!chosen&&!call)return fail()
  ops.push(q(`UPDATE interest SET role=?,workflow=?,others=?,call_ok=?,details_at=CURRENT_TIMESTAMP
   WHERE request_id=? AND visitor=? AND arm=? AND details_at IS NULL`,role,text,chosen,call?1:0,requestId,id,group))
 }
 try{
  await env.DB.batch(ops)
  return Response.json({ok:true})
 }catch{return fail(503)}
}}
