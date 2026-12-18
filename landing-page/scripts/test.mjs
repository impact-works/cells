import {DatabaseSync} from 'node:sqlite'
import {readFileSync,readdirSync} from 'node:fs'
import {strict as assert} from 'node:assert'
import {runInNewContext} from 'node:vm'
import api from '../worker/index.js'
const db=new DatabaseSync(':memory:')
for(const migration of readdirSync('drizzle').sort())db.exec(readFileSync('drizzle/'+migration,'utf8'))
const DB={prepare:q=>({bind:(...args)=>({run:()=>db.prepare(q).run(...args)})}),batch:async qs=>qs.map(q=>q.run())}
const post=(route,data,origin='https://cells.test')=>api.fetch(new Request('https://cells.test/api/'+route,{method:'POST',headers:{origin,'content-type':'application/json'},body:JSON.stringify(data)}),{DB})
const visitor=(group='direct')=>({id:crypto.randomUUID(),group,source:'newsletter',requestId:crypto.randomUUID()})
const tally=group=>db.prepare('SELECT * FROM interest_totals WHERE arm=?').get(group)
const signup=v=>db.prepare('SELECT * FROM interest WHERE visitor=?').get(v.id)
const send=async(route,data)=>{
 const res=await post(route,data)
 assert.equal(res.status,200,route)
 assert.deepEqual(await res.json(),{ok:true})
}

// An email alone is sufficient. Repeated visits and retries count only once.
const direct=visitor()
await send('interest',{...direct,email:'  Example@Example.ORG  '})
assert.equal(signup(direct).email,'example@example.org')
assert.equal(signup(direct).switching_from,null)
assert.equal(tally('direct').signups,1)
const social=visitor('social')
for(let i=0;i<2;i++){
 for(const event of ['view','tour','delivery','example','budget','ski','research','remix','scenario','linked','report','answer','start','cta','story_apps','story_delivery','story_budget','story_ski','story_research']){
  await send('event',{...social,event})
 }
 await send('interest',{...social,email:'test@example.org'})
}
assert.deepEqual({...tally('social')},{arm:'social',visitors:1,explored:1,remixed:1,live_remix:1,cta_clicks:1,signups:1,considering_switch:0,curious:0})

// Neither duplicate email submissions nor a guessed visitor ID may change the first person's answers.
assert.equal(db.prepare('SELECT story_apps+story_delivery+story_budget+story_ski+story_research n FROM interest_visitors WHERE id=?').get(social.id).n,5)
const duplicate=visitor('general')
await send('interest',{...duplicate,email:'Test@EXAMPLE.org'})
assert.equal(signup(duplicate),undefined)
assert.equal(tally('general').signups,0)
for(const fields of [duplicate,{...social,requestId:duplicate.requestId},{...social,id:direct.id},{...social,group:'general'}]){
 await send('switching',{...fields,tool:'Excel'})
}
assert.equal(signup(social).switching_from,null)
await send('switching',{...social,tool:'Airtable'})
await send('switching',{...social,tool:'Just curious'})
assert.equal(signup(social).switching_from,'Airtable')
assert.equal(tally('social').considering_switch,1)
assert.equal(tally('social').curious,0)
const general=visitor('general')
await send('interest',{...general,email:'another@example.org'})
await send('switching',{...general,tool:'Just curious'})
assert.deepEqual({...tally('general')},{arm:'general',visitors:2,explored:0,remixed:0,live_remix:0,cta_clicks:0,signups:1,considering_switch:0,curious:1})
assert.equal(db.prepare('SELECT COUNT(*) n FROM interest').get().n,3)
const sample={...visitor(),email:'user@example.org'}
for(const data of [{email:'x'},{email:null},{email:'x'.repeat(255)+'@example.org'},{group:'invalid'},{id:'script'},{requestId:'bad'},{source:'@user'}]){
 assert.equal((await post('interest',{...sample,...data})).status,400)
}
assert.equal((await post('switching',{...sample,tool:'Unrecognised'})).status,400)
assert.equal((await post('event',{...sample,event:'wrong'})).status,400)
assert.equal((await post('interest',sample,'https://elsewhere.test')).status,403)
for(const path of ['interest','switching','event','interest_totals']){
 assert.equal((await api.fetch(new Request('https://cells.test/api/'+path),{DB})).status,404)
}
assert.equal(signup(sample),undefined)
console.log('Email signup, duplicate protection, optional answers, cohort counts and privacy passed')
const html=await (await api.fetch(new Request('https://cells.test/'),{DB})).text()
assert(html.includes('/api/interest')&&html.includes('/api/switching')&&html.includes('/api/event')&&html.trim().endsWith('</html>')&&!html.includes('<iframe'))
for(const match of html.matchAll(/<script>([\s\S]*?)<\/script>/g))new Function(match[1])
for(const img of ['cast.webp','tour.svg','icon.svg','characters.webp','friends.webp','dm-700.woff','dm-400.woff']){
 const res=await api.fetch(new Request('https://cells.test/'+img),{DB})
 assert(Buffer.from(await res.arrayBuffer()).equals(readFileSync('worker/'+img)))
}
const pages=html.match(/<script>([\s\S]*?)<\/script>/)[1]
const storage=new Map(), assignment=(search,rnd)=>{
 const ctx={location:{search},crypto:{randomUUID:()=>crypto.randomUUID(),getRandomValues:()=>[rnd]},URLSearchParams,document:{documentElement:{dataset:{}}},window:{},localStorage:{getItem:k=>storage.get(k)||null,setItem:(k,v)=>storage.set(k,v)}}
 runInNewContext(pages,ctx);return ctx.window.exposure
}
const regular=assignment('',137),first=assignment('?test=switch&utm_source=partners',13)
assert.equal(regular.group,'direct')
assert.equal(first.group,'social')
assert.notEqual(first.id,regular.id)
const repeat=assignment('?test=switch&utm_source=other',203)
assert.equal(repeat.id,first.id)
assert.equal(repeat.group,'social')
assert.equal(repeat.source,'partners')
storage.clear()
assert.equal(assignment('?test=switch',203).group,'general')
assert.equal(assignment('?preview=social',1).preview,'social')
console.log('Page assembly, assets, campaign randomisation and repeat visits passed')

const stories=html.split('<div id="demo">')[1].split('<section class="wrap split faq"')[0]
assert(!/<(?:select|button|input|form|table)\b/.test(stories))
const storyIds = [...stories.matchAll(/<section [^>]*\bid="([^"]+)"/g)].map(match => match[1])
assert.deepEqual(storyIds, ['apps', 'budget', 'ski', 'research'])
for(const marker of ['Google Sheets','Google Calendar','Daybreak','Wildflower','606 Arts Space','Shared readings'])assert(stories.includes(marker),marker)
const dateSync=new Function('document','shows',html.slice(html.indexOf('function reflectDates()'),html.indexOf("if(location.hash==="))+';reflectDates()')
const nodes=[{},{},{}]
dateSync({querySelectorAll:name=>name==='[data-nelson]'?nodes:[]},[['Nelson',17],['Calgary',23]])
assert(nodes.every(node=>node.textContent==='Jul 17'))
console.log('Illustrated stories, art assets and shared hero date updates passed')

const ownership=html.split('id="ownership"')[1].split('<section class="access"')[0]
for(const text of ['No vendor lock-in','open-source software','open protocols','self-host','your own server running Cells','until the cutoff'])assert(ownership.includes(text),text)
for(const anchor of html.matchAll(/<a [^>]*href="#([^"]+)"/g))assert(html.includes('id="'+anchor[1]+'"'),anchor[1])
console.log('Ownership promise and in-page links passed')

// Campaign analysis. Emails can outnumber visitors. Count browser IDs once per arm.
const cohort=db.prepare(readFileSync('scripts/cohort.sql','utf8'))
const windowUTC={since:'2000-01-01 00:00:00',until:'2100-01-01 00:00:00',source:'newsletter'}
const aggregate=()=>cohort.all(windowUTC).map(row=>({...row}))
const expected=[
  {arm:'general',visitors:2,signed_up:1,named_tool:0,curious_only:1,unanswered:0,signup_pct:50,named_tool_pct:0},
  {arm:'social',visitors:1,signed_up:1,named_tool:1,curious_only:0,unanswered:0,signup_pct:100,named_tool_pct:100}
]
assert.deepEqual(aggregate(),expected)
const sameVisitor={...social,requestId:crypto.randomUUID()}
await send('interest',{...sameVisitor,email:'second@example.org'})
await send('switching',{...sameVisitor,tool:'Just curious'})
assert.deepEqual(aggregate(),expected)
assert.equal(cohort.all({...windowUTC,source:'unknown'}).length,0)
assert.equal(cohort.all({...windowUTC,until:'2001-01-01 00:00:00'}).length,0)
console.log('Visitor conversion query, duplicate visitors and campaign filters passed.')
