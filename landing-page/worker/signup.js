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
const join=form.querySelector('button'),feedback=$('feedback')
const requestId=crypto.randomUUID()
async function save(url,data){
 const res=await post(url,{requestId,...data})
 if(!res.ok||!(await res.json()).ok)throw Error()
}
form.addEventListener('input',()=>track('start'))
form.addEventListener('submit',async e=>{
 e.preventDefault()
 if(join.disabled)return
 if(preview)return followUp('Preview only. Your email was not submitted.')
 join.disabled=true;join.textContent='Saving…';feedback.textContent=''
 try{
  await save('/api/interest',{email:$('email').value.trim(),ctaFrom})
  form.reset()
  followUp('You’re on the list. Thanks for joining!')
  feedback.focus()
 }catch{
  join.disabled=false;join.textContent='Sign me up'
  feedback.textContent='We couldn’t save your email. Please check it and try again.'
 }
})
$('sendDetails').onclick=async()=>{
 const send=$('sendDetails')
 if(preview)return mark('opStatus','Preview only. Nothing was sent.')
 const details={
  role:form.querySelector('input[name=role]:checked')?.value||null,
  workflow:$('workflow').value.trim(),
  others:[...form.querySelectorAll('input[name=others]:checked')].map(el=>el.value),
  call:$('call').checked
 }
 if(!details.role&&!details.workflow&&!details.others.length&&!details.call){
  mark('opStatus','Choose or type something first, or skip this. Your email is already saved.');return
 }
 send.disabled=true;mark('opStatus','Sending…')
 try{
  await save('/api/details',details)
  $('follow').querySelectorAll('input').forEach(el=>el.disabled=true)
  mark('opStatus',details.call?'Thank you. We’ll email you to find a time.':'Thank you. That really helps.')
 }catch{
  send.disabled=false
  mark('opStatus','Your email is saved. You can try sending this again.')
 }
}
