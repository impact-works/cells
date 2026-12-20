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
// Anchor the booking agent to the selected cell, even as rows resize or hide.
const cursor=document.querySelector('.collab')
document.querySelector('.cell-date.active').append(cursor)
document.querySelectorAll('.cell-date select').forEach((select,i)=>{
 select.addEventListener('change',()=>{
  document.querySelector('.cell-date.active').classList.remove('active')
  select.parentNode.classList.add('active')
  select.parentNode.append(cursor)
  select.previousElementSibling.textContent=select.value
  shows[i][1]=Number(select.value.slice(4))
  tourView();reflectDates()
  showListing(shows[i])
  if(shows[i][2]!=='On hold'&&!motion.matches&&select.animate){
    const from=select.getBoundingClientRect(),to=$('guideNote').getBoundingClientRect(),box=stage.getBoundingClientRect()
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
    fly.onfinish=()=>{pulse.remove();flash($('guideNote'))}
  }
  track('tour')
 })
})
let calendarView=false,filterShows=false
function tourView(){
 $('tourGrid').hidden=calendarView;$('month').hidden=!calendarView
 $('database').classList.toggle('calendarOn',calendarView)
 $('showGrid').setAttribute('aria-pressed',String(!calendarView))
 $('showPlan').setAttribute('aria-pressed',String(calendarView))
 $('hideHold').setAttribute('aria-pressed',String(filterShows))
 $('hideHold').querySelector('span').textContent=filterShows?'Holds hidden':'Filter'
 $('hideHold').setAttribute('aria-label',filterShows?'Show all tour dates':'Filter out dates on hold')
 document.querySelectorAll('#shows tr').forEach((tr,i)=>tr.hidden=filterShows&&shows[i][2]==='On hold')
 const labels=['Su','Mo','Tu','We','Th','Fr','Sa']
 $('month').innerHTML='<strong>July 2027</strong><div>'+labels.map(t=>'<b>'+t+'</b>').join('')+
 Array.from({length:35},(_,i)=>{
 const day=i-3,show=shows.find(s=>s[1]===day&&(!filterShows||s[2]!=='On hold'))
 return show?'<button data-city="'+shows.indexOf(show)+'" aria-label="'+show[0]+', July '+day+'">'+day+'<span>'+show[0]+'</span></button>':'<span>'+(day>0?day:'')+'</span>'
 }).join('')+'</div>'
 mark('hint',calendarView?'Choose a show':'Try changing a show date')
}
for(const id of ['showGrid','showPlan','hideHold'])$(id).onclick=()=>{
 if(id==='hideHold')filterShows=!filterShows
 else calendarView=id==='showPlan'
 tourView();track('tour')
}
$('month').onclick=e=>{
 const btn=e.target.closest('button[data-city]')
 if(!btn)return
 showListing(shows[Number(btn.dataset.city)])
 flash($('guideNote'));track('tour')
}

function showListing([city,day,status]){
 const held=status==='On hold'
 $('guideNote').classList.toggle('held',held)
 mark('guideText',held?'No public listing':'Daybreak · '+city+' · Jul '+day)
 mark('hint',held?'Holds stay private':calendarView?'Published date':'Gig guide updated')
}

function reflectDates(){
 for(const [city,day] of shows){
  document.querySelectorAll('[data-'+city.toLowerCase()+']').forEach(node=>node.textContent='Jul '+day)
 }
}
