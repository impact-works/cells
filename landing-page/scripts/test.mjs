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
assert.equal(signup(direct).role,null)
assert.equal(signup(direct).cta_from,null)
const social=visitor('social')
const flags=['tour','delivery','example','budget','ski','research','remix','scenario','linked','report','answer','start','cta','story_apps','story_delivery','story_budget','story_ski','story_research','cta_ski','cta_apps','cta_budget','cta_research']
for(let i=0;i<2;i++){
 for(const event of ['view',...flags])await send('event',{...social,event})
 await send('interest',{...social,email:'test@example.org',ctaFrom:'ski'})
}
const row=db.prepare('SELECT * FROM interest_visitors WHERE id=?').get(social.id)
assert(flags.every(flag=>row[flag]===1))
assert.equal(db.prepare('SELECT COUNT(*) n FROM interest_visitors WHERE id=?').get(social.id).n,1)
assert.equal(signup(social).cta_from,'ski')

// Neither duplicate email submissions nor a guessed visitor ID may change the first person's answers.
const duplicate=visitor('delegate')
await send('interest',{...duplicate,email:'Test@EXAMPLE.org',ctaFrom:'hero'})
assert.equal(signup(duplicate),undefined)
const answers={role:'built',workflow:'  A job tracker our vendors email us updates for  ',others:['Suppliers or clients','Other organisations','Colleagues'],call:true}
for(const fields of [duplicate,{...social,requestId:duplicate.requestId},{...social,id:direct.id},{...social,group:'delegate'}]){
 await send('details',{...fields,...answers,role:'inherited'})
}
assert.equal(signup(social).role,null)
await send('details',{...social,...answers})
await send('details',{...social,role:'curious'})
const saved=signup(social)
assert.deepEqual([saved.role,saved.workflow,saved.others,saved.call_ok],['built','A job tracker our vendors email us updates for','Colleagues, Suppliers or clients, Other organisations',1])
assert(saved.details_at)
const delegate=visitor('delegate')
await send('interest',{...delegate,email:'another@example.org'})
await send('details',{...delegate,role:'curious'})
assert.deepEqual([signup(delegate).role,signup(delegate).call_ok,signup(delegate).workflow],['curious',0,null])
assert.equal(db.prepare('SELECT COUNT(*) n FROM interest').get().n,3)
const sample={...visitor(),email:'user@example.org'}
for(const data of [{email:'x'},{email:null},{email:'x'.repeat(255)+'@example.org'},{group:'invalid'},{group:'general'},{id:'script'},{requestId:'bad'},{source:'@user'},{ctaFrom:'footer'}]){
 assert.equal((await post('interest',{...sample,...data})).status,400)
}
for(const data of [{},{role:'boss'},{others:['Strangers']},{others:'Colleagues'},{workflow:'x'.repeat(201)},{workflow:7},{call:'yes'},{role:null,workflow:'   '}]){
 assert.equal((await post('details',{...sample,...data})).status,400,JSON.stringify(data))
}
assert.equal((await post('event',{...sample,event:'wrong'})).status,400)
assert.equal((await post('event',{...sample,event:'cta_footer'})).status,400)
assert.equal((await post('interest',sample,'https://elsewhere.test')).status,403)
for(const path of ['interest','details','switching','event','interest_totals']){
 assert.equal((await api.fetch(new Request('https://cells.test/api/'+path),{DB})).status,404)
}
assert.equal((await post('switching',{...sample,tool:'Excel'})).status,404)
assert.equal(signup(sample),undefined)
console.log('Email signup, duplicate protection, follow-up answers, CTA attribution and privacy passed')
const html=await (await api.fetch(new Request('https://cells.test/'),{DB})).text()
assert(html.includes('/api/interest')&&html.includes('/api/details')&&html.includes('/api/event')&&html.trim().endsWith('</html>')&&!html.includes('<iframe'))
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
storage.set('cells_interest_v5_trial',JSON.stringify({id:crypto.randomUUID(),group:'delegate',source:'old'}))
const regular=assignment('',137),first=assignment('?test=switch&utm_source=partners',13)
assert.equal(regular.group,'direct')
assert.equal(first.group,'social')
assert.notEqual(first.id,regular.id)
const repeat=assignment('?test=switch&utm_source=other',203)
assert.equal(repeat.id,first.id)
assert.equal(repeat.group,'social')
assert.equal(repeat.source,'partners')
storage.clear()
assert.equal(assignment('?test=switch',203).group,'delegate')
assert([...storage.keys()].every(key=>key.startsWith('cells_interest_v6_')))
assert.equal(assignment('?preview=social',1).preview,'social')
console.log('Page assembly, assets, campaign randomisation and repeat visits passed')

const intro=html.split('<div id="demo">')[0]
const benefits=intro.split('<section id="benefits"')[1]
assert(benefits,'Show benefits above the examples')
assert(intro.includes('href="#benefits" class="watch"'))
assert(intro.includes('href="#demo" class="examplesLink"'))
assert.deepEqual([...benefits.matchAll(/<h2>(.*?)<\/h2>/g)].map(m=>m[1]),[
 'Keep everyone up to date with one edit.',
 'Let people update their own details.',
 'Let others build on your work.'
])
assert.equal((benefits.match(/class="benefitArt"[^>]+aria-label="[^"]+"/g)||[]).length,3)
const stories=html.split('<div id="demo">')[1].split('<section class="wrap rate"')[0]
assert(!/<(?:select|button|input|form|table)\b/.test(stories))
const storyIds = [...stories.matchAll(/<section [^>]*\bid="([^"]+)"/g)].map(match => match[1])
assert.deepEqual(storyIds, ['ski', 'directory', 'apps', 'research'])
// Keep CTA wording constant. Position can still affect the results.
const storyCtas=[...stories.matchAll(/<a href="#access" class="storyCta" data-from="([^"]+)">([^<]+)<\/a>/g)]
assert.deepEqual(storyCtas.map(m=>m[1]),storyIds)
assert.equal(new Set(storyCtas.map(m=>m[2])).size,1)
assert(!/AI-native|AI assistant|One shared memory|606 Arts|Google Calendar|No vendor lock-in|#budget/.test(html))
const hero=html.split('<section class="hero')[1].split('<div class="actions">')[0]
assert(hero.includes('class="social"')&&hero.includes('class="delegate"')&&!hero.includes('class="general"'))
assert(html.split('<nav ')[1].split('</nav>')[0].includes('<span>Social data</span>'))
assert(!/class="audience"|<p>/.test(hero))
const headlines=[...hero.matchAll(/<h1>(.*?)<\/h1>/g)].map(m=>m[1].replace(/<[^>]+>/g,''))
assert.deepEqual(headlines,['Spreadsheets with a social life.','Share the job, not the whole sheet.'])
const copy=html.split('<body')[1].split('<script>')[0].replace(/<[^>]+>/g,'')
for(const marker of ['Cells is in development.','open-source Airtable alternative on AT Protocol','Booking agent','Fees stay private','Other organisations'])assert(copy.includes(marker),marker)
assert(stories.trimStart().startsWith('<section id="ski"'))
assert(copy.includes('The stories use sample data.'))
for(const marker of ['Daybreak','Wildflower','Returning volunteer','Lantern Yard Arts','Lease notes','Neighbourhood directory','Westward Gig Guide','Readings ↔ Sites'])assert(stories.includes(marker),marker)
const dateSync=new Function('document','shows',html.slice(html.indexOf('function reflectDates()'),html.indexOf("if(location.hash==="))+';reflectDates()')
const nodes=[{},{},{}]
dateSync({querySelectorAll:name=>name==='[data-nelson]'?nodes:[]},[['Nelson',17],['Calgary',23]])
assert(nodes.every(node=>node.textContent==='Jul 17'))
const listing=new Function('$','mark','calendarView',html.slice(html.indexOf('function showListing'),html.indexOf('function reflectDates'))+';return showListing')
const labels={}
const update=listing(()=>({classList:{toggle(){}}}),(id,value)=>labels[id]=value,false)
update(['Nelson',17,'Booked'])
assert.equal(labels.guideText,'Daybreak · Nelson · Jul 17')
update(['Calgary',23,'On hold'])
assert.equal(labels.guideText,'No public listing')
assert.equal(labels.hint,'Holds stay private')
console.log('Illustrated stories, art assets and shared hero date updates passed')

const pricePage=await api.fetch(new Request('https://cells.test/pricing.html'),{DB})
assert.equal(pricePage.status,200)
const pricing=await pricePage.text()
assert(html.includes('href="pricing.html"')&&html.includes('id="pricing"'))
assert(pricing.includes('<title>Pricing')&&pricing.includes('href="./#demo"'))
assert(!pricing.includes('id="shows"'))
for(const page of [html,pricing]){
 assert(!/First gig free|extra GB|id="storage"/.test(page))
 assert(page.includes('1,000 private records')&&page.includes('id="signup"'))
 for(const match of page.matchAll(/<script>([\s\S]*?)<\/script>/g))new Function(match[1])
 for(const anchor of page.matchAll(/<a [^>]*href="#([^"]+)"/g))assert(page.includes('id="'+anchor[1]+'"'),anchor[1])
}
const tiers=[...pricing.matchAll(/<tr data-limit="(\d+)"><th scope="row">Up to ([0-9,]+)<\/th><td>(\$\d+)<\/td><\/tr>/g)]
assert.deepEqual(tiers.map(([,limit,label,price])=>[Number(limit),label,price]),[
 [1000,'1,000','$0'],[25000,'25,000','$15'],[250000,'250,000','$35'],[1000000,'1,000,000','$79']
])
const rows=tiers.map(([,limit,,price])=>({dataset:{limit},cells:[{}, {textContent:price}],toggleAttribute(_,active){this.active=active}}))
const count={value:'5000',select(){},setAttribute(key,v){this[key]=v},getAttribute(key){return this[key]},addEventListener(event,fn){this[event]=fn}}
assert(pricing.includes('id="recordSlider" type="range"'))
const slider={...count,style:{setProperty(){}}}
const ticks=rows.map(()=>({style:{}}))
const bill={records:count,recordSlider:slider,recordTicks:{children:ticks},total:{},rates:{rows},countHelp:{}}
runInNewContext(readFileSync('worker/pricing.js','utf8'),{$:id=>bill[id],mark:(id,t)=>bill[id].textContent=t})
assert.equal(bill.total.textContent,'$15')
count.blur()
assert.equal(count.value,'5,000')
count.focus()
assert.equal(count.value,'5000')
const positions=new Map()
let previous=-1
for(let i=0;i<=slider.max;i++){
 slider.value=i
 slider.input()
 const n=Number(count.value.replaceAll(',',''))
 assert(n>previous)
 previous=n
 positions.set(n,i)
 assert.equal(bill.total.textContent,tiers.find(([,limit])=>n<=Number(limit))[3])
 assert(slider['aria-valuetext'].includes(count.value))
}
assert(positions.has(0)&&positions.has(5000))
for(const [,limit] of tiers)assert(positions.has(Number(limit)),limit)
assert.equal(previous,1000000)
for(const [n,index] of [['0',0],['1000',0],['1001',1],['10935',1],['25,000',1],['25001',2],['250000',2],['250001',3],['1000000',3],['1000001',-1],['',-1],['-5',-1],['10.5',-1],['2,5',-1]]){
 count.value=n
 count.input()
 assert.deepEqual(rows.filter(row=>row.active),index<0?[]:[rows[index]],n)
 assert.equal(bill.total.textContent,index>=0?tiers[index][3]:n==='1000001'?'Let’s talk':'—',n)
 assert.equal(count.value,n)
 const number=Number(n.replaceAll(',',''))
 if(index>=0)assert.equal(Number(slider.value),[...positions.keys()].findIndex(n=>n>=number))
}
slider.value=positions.get(1000)
slider.input()
assert.equal(count.value,'1,000')
assert.equal(count['aria-invalid'],'false')
assert.equal(bill.total.textContent,'$0')
const priceVisitor={...visitor(),source:'pricing'}
await send('interest',{...priceVisitor,email:'pricing@example.org',ctaFrom:'pricing'})
assert.equal(signup(priceVisitor).cta_from,'pricing')
console.log('Pricing page, private record thresholds, invalid counts and signup attribution passed')

const ownership=html.split('id="ownership"')[1].split('<section class="access"')[0]
for(const text of ['Built to be portable','MIT License','self-hosting','Anyone can copy public records','no integration yet'])assert(ownership.includes(text),text)
const faqs=[...ownership.matchAll(/<details( open)?(?: id="[^"]+")?><summary>([^<]+)<\/summary>/g)]
assert.equal(faqs[0][2],'What does Cells cost?')
assert.equal(faqs[0][1],' open')
assert.equal(faqs.filter(m=>m[1]).length,1)
console.log('Ownership promise and in-page links passed')

// Campaign analysis. Emails can outnumber visitors. Count browser IDs once per arm.
const cohort=db.prepare(readFileSync('scripts/cohort.sql','utf8'))
const windowUTC={since:'2000-01-01 00:00:00',until:'2100-01-01 00:00:00',source:'newsletter'}
const aggregate=()=>cohort.all(windowUTC).map(row=>({...row}))
const expected=[
  {arm:'delegate',visitors:2,signed_up:1,has_system:0,offered_call:0,curious_only:1,no_answers:0,signup_pct:50,has_system_pct:0,call_pct:0},
  {arm:'social',visitors:1,signed_up:1,has_system:1,offered_call:1,curious_only:0,no_answers:0,signup_pct:100,has_system_pct:100,call_pct:100}
]
assert.deepEqual(aggregate(),expected)
const sameVisitor={...social,requestId:crypto.randomUUID()}
await send('interest',{...sameVisitor,email:'second@example.org'})
await send('details',{...sameVisitor,role:'curious'})
assert.deepEqual(aggregate(),expected)
assert.equal(cohort.all({...windowUTC,source:'unknown'}).length,0)
assert.equal(cohort.all({...windowUTC,until:'2001-01-01 00:00:00'}).length,0)
// Answers given after the window closes don't count.
db.prepare("UPDATE interest SET details_at='2200-01-01 00:00:00' WHERE visitor=?").run(social.id)
assert.deepEqual(aggregate()[1],{...expected[1],has_system:0,offered_call:0,no_answers:1,has_system_pct:0,call_pct:0})
console.log('Visitor conversion query, follow-up answers, duplicate visitors and campaign filters passed.')

// Only visible section exposures at or above the threshold count.
const viewed=[]
let receive
const doc={hidden:false,addEventListener(){},querySelectorAll:()=>[]}
class Observer{
 constructor(callback,{threshold}){receive=callback;assert.equal(threshold,.32)}
 disconnect(){}
 unobserve(){}
}
const monitor=html.slice(html.indexOf("if('IntersectionObserver'"),html.indexOf("const form=$('signup')"))
runInNewContext(monitor,{window:{IntersectionObserver:Observer},IntersectionObserver:Observer,document:doc,track:name=>viewed.push(name)})
const observe=intersectionRatio=>receive([{target:{id:'directory',classList:{add(){}}},isIntersecting:true,intersectionRatio}])
observe(.2)
doc.hidden=true
observe(.6)
assert.deepEqual(viewed,[])
doc.hidden=false
observe(.32)
assert.deepEqual(viewed,['story_directory'])

// The visitor who saw the old budget story does not count as a directory viewer.
const directoryVisitor=visitor('delegate')
for(const event of ['story_directory','cta_directory'])await send('event',{...directoryVisitor,event})
await send('interest',{...directoryVisitor,email:'directory@example.org',ctaFrom:'directory'})
assert.equal(signup(directoryVisitor).cta_from,'directory')
assert.equal(db.prepare('SELECT story_budget FROM interest_visitors WHERE id=?').get(directoryVisitor.id).story_budget,0)
await send('event',{...direct,event:'story_directory'})
await send('event',{...delegate,event:'cta_directory'}) // No observed impression
const storyQuery=db.prepare(readFileSync('scripts/stories.sql','utf8'))
assert.deepEqual(storyQuery.all(windowUTC).map(row=>({...row})),[
  {story:'ski',seen:1,clicked:1,signed_up:1,click_pct_of_seen:100},
  {story:'directory',seen:1,clicked:2,signed_up:1,click_pct_of_seen:100},
  {story:'apps',seen:1,clicked:1,signed_up:0,click_pct_of_seen:100},
  {story:'research',seen:1,clicked:1,signed_up:0,click_pct_of_seen:100}
])
console.log('Per-story query passed.')
