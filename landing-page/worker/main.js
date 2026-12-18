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
// Remember which call to action brought someone to the form. Story CTAs also set a per-story flag.
let ctaFrom=null
document.querySelectorAll('a[href="#access"]').forEach(a=>a.addEventListener('click',()=>{
 track('cta')
 if(a.dataset.from)ctaFrom=a.dataset.from
 if(a.classList.contains('storyCta'))track('cta_'+a.dataset.from)
}))
$('privacy').onclick=()=>$('notice').showModal()
const motion=matchMedia('(prefers-reduced-motion: reduce)')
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
motion.addEventListener('change',()=>target(0,0))
function flash(el){
 if(!motion.matches&&el.animate)el.animate([{backgroundColor:'#baffde'},{backgroundColor:'#fff'}],{duration:900})
}
const shows=[['Vancouver',11,'Confirmed',''],['Nelson',16,'Booked','print'],['Calgary',21,'On hold','hold'],['Edmonton',26,'Confirmed','']]
function gigOptions(center){
 return [center-2,center-1,center,center+1,center+2].map(day=>'<option '+(day===center?'selected':'')+'>Jul '+day+'</option>').join('')
}
$('shows').innerHTML=shows.map(([city,day,status,color],i)=>
 '<tr><td>'+city+'</td><td class="cell-date'+(i===1?' active':'')+'"><span class="miniDate" aria-hidden="true">Jul '+day+'</span><select aria-label="'+city+' show date">'+gigOptions(day)+'</select><svg class="ic" aria-hidden="true"><use href="#down"/></svg></td><td><span class="status '+color+'">'+status+'</span></td></tr>'
).join('')
document.querySelectorAll('.cell-date select').forEach((select,i)=>{
 select.addEventListener('change',()=>{
  document.querySelector('.cell-date.active').classList.remove('active')
  select.parentNode.classList.add('active')
  select.previousElementSibling.textContent=select.value
  shows[i][1]=Number(select.value.slice(4))
  tourView();reflectDates()
  $('calendarText').textContent=shows[i][0]+' soundcheck · '+select.value
  $('hint').textContent='Crew calendar updated'
  if(!motion.matches&&select.animate){
    const from=select.getBoundingClientRect(),to=$('crewNote').getBoundingClientRect(),box=stage.getBoundingClientRect()
    const pulse=document.createElement('i')
    pulse.className='signal'
    stage.append(pulse)
    const x=from.left+from.width*.5-box.left,y=from.top+from.height*.5-box.top
    const dx=to.left+to.width*.18-box.left,dy=to.top+to.height*.4-box.top
    const fly=pulse.animate([
      {transform:'translate('+x+'px,'+y+'px) scale(.35)',opacity:0},
      {transform:'translate('+(x+18)+'px,'+(y+16)+'px) scale(1)',opacity:1,offset:.22},
      {transform:'translate('+dx+'px,'+dy+'px) scale(1.35)',opacity:.15}
    ],{duration:420,easing:'ease-in-out'})
    fly.onfinish=()=>{pulse.remove();flash($('crewNote'))}
  }
  track('tour')
 })
})
const mark=(id,t)=>{if($(id).textContent!==t)$(id).textContent=t}
let calendarView=false,filterShows=false
function tourView(){
 $('tourGrid').hidden=calendarView;$('month').hidden=!calendarView
 $('database').classList.toggle('calendarOn',calendarView)
 $('showGrid').setAttribute('aria-pressed',String(!calendarView))
 $('showPlan').setAttribute('aria-pressed',String(calendarView))
 $('hideHold').setAttribute('aria-pressed',String(filterShows))
 $('hideHold').querySelector('span').textContent=filterShows?'Holds hidden':'Filter'
 $('hideHold').setAttribute('aria-label',filterShows?'Show all tour dates':'Filter out dates on hold')
 document.querySelectorAll('#shows tr').forEach((tr,i)=>tr.hidden=filterShows&&i===2)
 const idx=Array.from($('shows').children).findIndex(r=>r.querySelector('.active'))
 document.querySelector('.collab').hidden=calendarView||(filterShows&&idx===2)
 const chosen=document.querySelector('.cell-date.active')
 if(chosen&&!calendarView&&chosen.offsetHeight){
  document.querySelector('.collab').style.top=(chosen.closest('tr').offsetTop+chosen.closest('table').offsetTop+chosen.offsetHeight*.4)+'px'
 }
 const labels=['Su','Mo','Tu','We','Th','Fr','Sa']
 $('month').innerHTML='<strong>July 2027</strong><div>'+labels.map(t=>'<b>'+t+'</b>').join('')+
 Array.from({length:35},(_,i)=>{
 const day=i-3,show=shows.find(s=>s[1]===day&&(!filterShows||s[2]!=='On hold'))
 return show?'<button data-city="'+shows.indexOf(show)+'" aria-label="'+show[0]+', July '+day+'">'+day+'<span>'+show[0]+'</span></button>':'<span>'+(day>0?day:'')+'</span>'
 }).join('')+'</div>'
 mark('hint',calendarView?'Select a show to see its soundcheck':'Try changing a show date')
}
for(const id of ['showGrid','showPlan','hideHold'])$(id).onclick=()=>{
 if(id==='hideHold')filterShows=!filterShows
 else calendarView=id==='showPlan'
 tourView();track('tour')
}
$('month').onclick=e=>{
 const btn=e.target.closest('button[data-city]')
 if(!btn)return
 const s=shows[Number(btn.dataset.city)]
 mark('calendarText',s[0]+' soundcheck · Jul '+s[1]);flash($('crewNote'));track('tour')
}

function reflectDates(){
 for(const [city,day] of shows){
  document.querySelectorAll('[data-'+city.toLowerCase()+']').forEach(node=>node.textContent='Jul '+day)
 }
}
if(location.hash==='#pilot')$('access').scrollIntoView()
const artPanels=document.querySelectorAll('.art')
for(const panel of artPanels){
 panel.addEventListener('pointermove',e=>{
  if(e.pointerType==='touch'||motion.matches)return
  const area=panel.getBoundingClientRect()
  panel.style.setProperty('--px',clamp((e.clientX-area.x)/area.width*2-1))
  panel.style.setProperty('--py',clamp((e.clientY-area.y)/area.height*2-1))
 },{passive:true})
 panel.addEventListener('pointerleave',()=>{
  panel.style.setProperty('--px',0)
  panel.style.setProperty('--py',0)
 })
}
if('IntersectionObserver' in window){
 const read=new IntersectionObserver(entries=>{
  for(const entry of entries){
   if(!entry.isIntersecting)continue
   const item=entry.target
   item.classList.add('inView')
   if(!document.hidden)track('story_'+item.id)
   read.unobserve(item)
  }
 },{threshold:.32})
 for(const story of document.querySelectorAll('#demo section[id]'))read.observe(story)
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
 if(!details.role&&!details.workflow&&!details.others.length&&!details.call){
  mark('opStatus','Choose or type something first, or skip this. Your email is already saved.');return
 }
 if(preview){mark('opStatus','Preview only. Nothing was sent.');return}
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
