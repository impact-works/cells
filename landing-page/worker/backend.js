const fail=(status=400)=>Response.json({ok:false},{status})
const events=['view','tour','example','delivery','budget','ski','research','remix','scenario','linked','report','answer','cta','start','story_apps','story_delivery','story_budget','story_ski','story_research']
const tools=['Google Sheets','Excel','Airtable','Notion','Another tool','Just curious']
const summary=`INSERT OR REPLACE INTO interest_totals(arm,visitors,explored,remixed,live_remix,cta_clicks,signups,considering_switch,curious)
SELECT ?,COUNT(*),COALESCE(SUM(tour OR delivery OR budget OR ski OR research OR answer),0),
 COALESCE(SUM(remix),0),COALESCE(SUM(linked),0),COALESCE(SUM(cta),0),
 (SELECT COUNT(DISTINCT visitor) FROM interest WHERE arm=?),
 (SELECT COUNT(DISTINCT visitor) FROM interest WHERE arm=? AND switching_from IS NOT NULL AND switching_from!='Just curious'),
 (SELECT COUNT(DISTINCT visitor) FROM interest WHERE arm=? AND switching_from='Just curious')
FROM interest_visitors WHERE arm=?`
const uuid=v=>typeof v==='string'&&/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(v)
export default {async fetch(req,env){
 const url=new URL(req.url), path=url.pathname
 if(req.method==='GET' && path==='/')return new Response(page,{headers:{'content-type':'text/html;charset=utf-8','referrer-policy':'no-referrer','x-content-type-options':'nosniff','cache-control':'no-cache'}})
 if(req.method==='GET'&&Object.hasOwn(assets,path)){
  const [type,data]=assets[path]
  return new Response(Uint8Array.from(atob(data),c=>c.charCodeAt(0)),{headers:{'content-type':type,'cache-control':'public,max-age=3600','x-content-type-options':'nosniff'}})
 }
 if(req.method!=='POST'||!['/api/event','/api/interest','/api/switching'].includes(path))return fail(404)
 if(req.headers.get('origin')!==url.origin||!req.headers.get('content-type')?.startsWith('application/json'))return fail(403)
 if(Number(req.headers.get('content-length'))>8192)return fail(413)
 const b=await req.json().catch(()=>null)
 if(!b||typeof b!=='object')return fail()
 const {id,group,source}=b
 if(!uuid(id)||!['direct','social','general'].includes(group)||typeof source!=='string'||!/^[a-z0-9_-]{1,50}$/i.test(source))return fail()
 const q=(sql,...args)=>env.DB.prepare(sql).bind(...args)
 const ops=[q("INSERT OR IGNORE INTO interest_visitors(id,arm,source) VALUES(?,?,?)",id,group,source)]
 if(path==='/api/event'){
  if(!events.includes(b.event))return fail()
  if(b.event!=='view')ops.push(q('UPDATE interest_visitors SET '+b.event+'=1 WHERE id=? AND arm=?',id,group))
 }else if(path==='/api/interest'){
  const {email,requestId}=b
  if(!uuid(requestId)||typeof email!=='string'||!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email.trim())||email.length>254)return fail()
  ops.push(q(`INSERT OR IGNORE INTO interest(email,request_id,visitor,arm,source)
   SELECT ?,?,id,arm,source FROM interest_visitors WHERE id=? AND arm=?`,
   email.trim().toLowerCase(),requestId,id,group))
 }else{
  if(!tools.includes(b.tool)||!uuid(b.requestId))return fail()
  ops.push(q('UPDATE interest SET switching_from=? WHERE request_id=? AND visitor=? AND arm=? AND switching_from IS NULL',b.tool,b.requestId,id,group))
 }
 ops.push(q(summary,group,group,group,group,group))
 try{
  await env.DB.batch(ops)
  return Response.json({ok:true})
 }catch{return fail(503)}
}}
