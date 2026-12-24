const fail = (status = 400) => Response.json({ok:false}, {status})
const uuid = value => typeof value === 'string' && /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(value)
const stories = ['ski','directory','apps','research']
// Only whitelisted flags may appear as SQL column names. Keep older clients working.
const events = [
  'view','tour','cta','start', ...stories.flatMap(s => ['story_' + s, 'cta_' + s]),
  'example','delivery','budget','ski','research','remix','scenario','linked','report','answer','story_delivery','story_budget','cta_budget'
]
const ctaSources = ['nav','hero','faq','pricing','budget', ...stories]
const roles = ['built','contributor','inherited','curious']
const others = ['Colleagues','Volunteers or members','Suppliers or clients','Other organisations','The public','Nobody yet']

function serve(path) {
  if (path === '/' || path === '/pricing.html') {
    return new Response(path === '/' ? page : pricing, {headers:{
      'content-type':'text/html;charset=utf-8', 'referrer-policy':'no-referrer',
      'x-content-type-options':'nosniff', 'cache-control':'no-cache'
    }})
  }
  if (!Object.hasOwn(assets, path)) return fail(404)
  const [type, data] = assets[path]
  return new Response(Uint8Array.from(atob(data), c => c.charCodeAt(0)), {headers:{
    'content-type':type, 'cache-control':'public,max-age=3600', 'x-content-type-options':'nosniff'
  }})
}

export default {async fetch(req, env) {
  const {origin, pathname:path} = new URL(req.url)
  if (req.method === 'GET') return serve(path)
  if (req.method !== 'POST' || !['/api/event','/api/interest','/api/details'].includes(path)) return fail(404)
  if (req.headers.get('origin') !== origin || !req.headers.get('content-type')?.startsWith('application/json')) return fail(403)
  if (Number(req.headers.get('content-length')) > 8192) return fail(413)

  const body = await req.json().catch(() => null)
  if (!body || typeof body !== 'object') return fail()
  const {id, group, source, requestId} = body
  if (!uuid(id) || !['direct','social','delegate'].includes(group)) return fail()
  if (typeof source !== 'string' || !/^[a-z0-9_-]{1,50}$/i.test(source)) return fail()
  if (path !== '/api/event' && !uuid(requestId)) return fail()

  const query = (sql, ...args) => env.DB.prepare(sql).bind(...args)
  const ops = [query('INSERT OR IGNORE INTO interest_visitors(id,arm,source) VALUES(?,?,?)', id, group, source)]
  if (path === '/api/event') {
    const {event} = body
    if (!events.includes(event)) return fail()
    if (event !== 'view') ops.push(query(`UPDATE interest_visitors SET ${event}=1 WHERE id=? AND arm=?`, id, group))
  } else if (path === '/api/interest') {
    const {email, ctaFrom = null} = body
    if (typeof email !== 'string' || email.length > 254 || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email.trim())) return fail()
    if (ctaFrom !== null && !ctaSources.includes(ctaFrom)) return fail()
    ops.push(query(`INSERT OR IGNORE INTO interest(email,request_id,visitor,arm,source,cta_from)
      SELECT ?,?,id,arm,source,? FROM interest_visitors WHERE id=? AND arm=?`,
      email.trim().toLowerCase(), requestId, ctaFrom, id, group))
  } else {
    const {role = null, workflow = '', others:who = [], call = false} = body
    if (role !== null && !roles.includes(role)) return fail()
    if (typeof workflow !== 'string' || workflow.trim().length > 200 || typeof call !== 'boolean') return fail()
    if (!Array.isArray(who) || who.length > others.length || !who.every(o => others.includes(o))) return fail()
    const text = workflow.trim() || null
    const chosen = others.filter(o => who.includes(o)).join(', ') || null
    if (!role && !text && !chosen && !call) return fail()
    ops.push(query(`UPDATE interest SET role=?,workflow=?,others=?,call_ok=?,details_at=CURRENT_TIMESTAMP
      WHERE request_id=? AND visitor=? AND arm=? AND details_at IS NULL`,
      role, text, chosen, Number(call), requestId, id, group))
  }
  try {
    await env.DB.batch(ops)
    return Response.json({ok:true})
  } catch {
    return fail(503)
  }
}}
