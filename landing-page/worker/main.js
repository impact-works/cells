const $=id=>document.getElementById(id)
const {preview,...exposure}=window.exposure
function post(url,data) {
 return fetch(url,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...exposure,...data}),keepalive:true})
}
const seen=new Set()
function track(event){
 if(preview||seen.has(event))return
 seen.add(event)
 post('/api/event',{event}).then(res=>{if(!res.ok)seen.delete(event)}).catch(()=>seen.delete(event))
}
if(document.visibilityState==='visible')track('view')
else document.addEventListener('visibilitychange',()=>{if(!document.hidden)track('view')})
if(preview){
 $('emailNote').textContent='Preview only. Signups are disabled.'
 $('collection').textContent='This preview has no tracking. Nothing you enter is sent to Cells.'
}
// Record the last CTA and a separate click flag for each story.
let ctaFrom=null
document.querySelectorAll('a[href="#access"]').forEach(a=>a.addEventListener('click',()=>{
 track('cta')
 if(a.dataset.from)ctaFrom=a.dataset.from
 if(a.classList.contains('storyCta'))track('cta_'+a.dataset.from)
}))
$('privacy').onclick=()=>$('notice').showModal()
// Keep preview mode and campaign assignment when following links between pages.
for(const link of document.querySelectorAll('a:not([href^="#"])')){
 if(link.origin===location.origin)link.search=location.search
}
const motion=matchMedia('(prefers-reduced-motion: reduce)')
const scrollMotion=matchMedia('(max-width: 820px), (pointer: coarse)')
const stage=$('scene')
let tx=0,ty=0,x=0,y=0,raf
function move() {
 if(motion.matches){x=y=tx=ty=0}
 x+=(tx-x)*.115;y+=(ty-y)*.115
 stage.style.setProperty('--x',x.toFixed(4))
 stage.style.setProperty('--y',y.toFixed(4))
 raf=Math.abs(x-tx)+Math.abs(y-ty)>.002?requestAnimationFrame(move):0
}
function target(a,b){
 if(scrollMotion.matches||motion.matches)return
 tx=a;ty=b
 if(!raf)raf=requestAnimationFrame(move)
}
const clamp=n=>Math.max(-1,Math.min(n,1))
document.addEventListener('pointermove',e=>{
 if(e.pointerType==='touch'||motion.matches)return
 const rect=stage.getBoundingClientRect()
 if(rect.bottom<0||e.clientY>rect.bottom+90){target(0,0);return}
 target(clamp((e.clientX-rect.x)/rect.width*1.6-.62),clamp((e.clientY-rect.y)/rect.height*2-1))
},{passive:true})
document.documentElement.addEventListener('pointerleave',()=>target(0,0))
window.addEventListener('blur',()=>target(0,0))
const mark=(id,t)=>{if($(id).textContent!==t)$(id).textContent=t}
/* INTERACTION */
if(location.hash==='#pilot')$('access').scrollIntoView()
const artPanels=document.querySelectorAll('.art, .benefitArt')
for(const panel of artPanels){
 panel.addEventListener('pointermove',e=>{
  if(e.pointerType==='touch'||motion.matches||scrollMotion.matches)return
  const area=panel.getBoundingClientRect()
  panel.style.setProperty('--px',clamp((e.clientX-area.x)/area.width*2-1))
  panel.style.setProperty('--py',clamp((e.clientY-area.y)/area.height*2-1))
 },{passive:true})
 panel.addEventListener('pointerleave',()=>{
  if(scrollMotion.matches)return
  panel.style.setProperty('--px',0)
  panel.style.setProperty('--py',0)
 })
}

// Drive the same layers as the pointer, centred when each illustration is mid-screen.
const scenes=[stage,...artPanels]
let scrollFrame
function drawScroll(){
 scrollFrame=0
 const height=window.innerHeight
 const bounds=scenes.map(scene=>scene.getBoundingClientRect())
 bounds.forEach(({top,bottom},i)=>{
  if(bottom<0||top>height)return
  const progress=clamp((height-top-bottom)/height)
  const style=scenes[i].style
  if(i===0){
   style.setProperty('--x',progress*.8)
   style.setProperty('--y',progress)
  }else{
   style.setProperty('--px',i%2?progress:-progress)
   style.setProperty('--py',progress*1.8)
  }
 })
}
function scheduleScroll(){
 if(!scrollFrame)scrollFrame=requestAnimationFrame(drawScroll)
}
function syncMotion(){
 cancelAnimationFrame(raf)
 cancelAnimationFrame(scrollFrame)
 raf=scrollFrame=tx=ty=x=y=0
 stage.style.removeProperty('--x')
 stage.style.removeProperty('--y')
 for(const panel of artPanels){
  panel.style.removeProperty('--px')
  panel.style.removeProperty('--py')
 }
 window.removeEventListener('scroll',scheduleScroll)
 window.removeEventListener('resize',scheduleScroll)
 if(scrollMotion.matches&&!motion.matches){
  window.addEventListener('scroll',scheduleScroll,{passive:true})
  window.addEventListener('resize',scheduleScroll)
  scheduleScroll()
 }
}
scrollMotion.addEventListener('change',syncMotion)
motion.addEventListener('change',syncMotion)
syncMotion()

if('IntersectionObserver' in window){
 const read=new IntersectionObserver(entries=>{
  for(const entry of entries){
   if(!entry.isIntersecting||entry.intersectionRatio<.32||document.hidden)continue
   const item=entry.target
   item.classList.add('inView')
   track('story_'+item.id)
   read.unobserve(item)
  }
 },{threshold:.32})
 function observeStories(){
  read.disconnect()
  if(!document.hidden)for(const story of document.querySelectorAll('#demo section[id]:not(.inView)'))read.observe(story)
 }
 document.addEventListener('visibilitychange',observeStories)
 observeStories()
}
const form=$('signup'),join=form.querySelector('button'),feedback=$('feedback')
const requestId=crypto.randomUUID()
form.addEventListener('input',()=>track('start'))
form.addEventListener('submit',async e=>{
 e.preventDefault()
 if(join.disabled)return
 if(preview){$('fields').hidden=true;feedback.textContent='Preview only. Your email was not submitted.';$('follow').hidden=false;return}
 join.disabled=true;join.textContent='Saving…';feedback.textContent=''
 try{
  const res=await post('/api/interest',{email:$('email').value.trim(),requestId,ctaFrom})
  if(!res.ok||!(await res.json()).ok)throw Error()
  form.reset();$('fields').hidden=true
  feedback.textContent='You’re on the list. Thanks for joining!'
  $('follow').hidden=false
  feedback.focus()
 }catch{
  join.disabled=false;join.textContent='Sign me up'
  feedback.textContent='We couldn’t save your email. Please check it and try again.'
 }
})
$('workflow').addEventListener('keydown',e=>{if(e.key==='Enter')e.preventDefault()})
$('sendDetails').onclick=async()=>{
 const send=$('sendDetails')
 const details={
  role:form.querySelector('input[name=role]:checked')?.value||null,
  workflow:$('workflow').value.trim(),
  others:[...form.querySelectorAll('input[name=others]:checked')].map(el=>el.value),
  call:$('call').checked
 }
 if(preview){mark('opStatus','Preview only. Nothing was sent.');return}
 if(!details.role&&!details.workflow&&!details.others.length&&!details.call){
  mark('opStatus','Choose or type something first, or skip this. Your email is already saved.');return
 }
 send.disabled=true;mark('opStatus','Sending…')
 try{
  const res=await post('/api/details',{requestId,...details})
  if(!res.ok||!(await res.json()).ok)throw Error()
  $('follow').querySelectorAll('input').forEach(el=>el.disabled=true)
  mark('opStatus',details.call?'Thank you. We’ll email you to find a time.':'Thank you. That really helps.')
 }catch{
  send.disabled=false
  mark('opStatus','Your email is saved. You can try sending this again.')
 }
}
