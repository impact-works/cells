const $=id=>document.getElementById(id)
const mark=(id,t)=>{if($(id).textContent!==t)$(id).textContent=t}
const form=$('signup')
function followUp(message){
 $('fields').hidden=true
 mark('feedback',message)
 $('follow').hidden=false
}
$('workflow').addEventListener('keydown',e=>{if(e.key==='Enter')e.preventDefault()})
/* SIGNUP */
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
 const threshold=.32
 const read=new IntersectionObserver(entries=>{
  for(const entry of entries){
   if(!entry.isIntersecting||entry.intersectionRatio<threshold||document.hidden)continue
   const item=entry.target
   item.classList.add('inView')
   track('story_'+item.id)
   read.unobserve(item)
  }
 },{threshold})
 function observeStories(){
  read.disconnect()
  if(!document.hidden)for(const story of document.querySelectorAll('#demo section[id]:not(.inView)'))read.observe(story)
 }
 document.addEventListener('visibilitychange',observeStories)
 observeStories()
}
