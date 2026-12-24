const shows = [
  {city:'Vancouver', day:11, status:'Confirmed'},
  {city:'Nelson', day:16, status:'Booked', color:'print'},
  {city:'Calgary', day:21, status:'On hold', color:'hold'},
  {city:'Edmonton', day:26, status:'Confirmed'}
]
let calendarView = false, hideHolds = false
const hidden = show => hideHolds && show.status === 'On hold'
const guide = $('guideNote')
const cursor = document.querySelector('.collab')

function gigOptions(center) {
  return [-2,-1,0,1,2].map(offset =>
    `<option ${offset === 0 ? 'selected' : ''}>Jul ${center + offset}</option>`
  ).join('')
}
$('shows').innerHTML = shows.map(({city, day, status, color = ''}, i) =>
  `<tr><td>${city}</td><td class="cell-date${i === 1 ? ' active' : ''}"><span class="miniDate" aria-hidden="true">Jul ${day}</span><select aria-label="${city} show date">${gigOptions(day)}</select><svg class="ic" aria-hidden="true"><use href="#down"/></svg></td><td><span class="status ${color}">${status}</span></td></tr>`
).join('')

// Keep the booking agent with the selected cell as rows resize or hide.
document.querySelector('.cell-date.active').append(cursor)
document.querySelectorAll('.cell-date select').forEach((select, i) => {
  select.addEventListener('change', () => {
    document.querySelector('.cell-date.active').classList.remove('active')
    select.parentNode.classList.add('active')
    select.parentNode.append(cursor)
    select.previousElementSibling.textContent = select.value
    const show = shows[i]
    show.day = Number(select.value.slice(4))
    tourView()
    reflectDates()
    showListing(show)
    if (show.status !== 'On hold' && !motion.matches && select.animate) signal(select)
    track('tour')
  })
})

function calendarDay(day) {
  const i = shows.findIndex(show => show.day === day && !hidden(show))
  if (i < 0) return `<span>${day > 0 ? day : ''}</span>`
  const {city} = shows[i]
  return `<button data-city="${i}" aria-label="${city}, July ${day}">${day}<span>${city}</span></button>`
}

function tourView() {
  $('tourGrid').hidden = calendarView
  $('month').hidden = !calendarView
  $('database').classList.toggle('calendarOn', calendarView)
  $('showGrid').setAttribute('aria-pressed', !calendarView)
  $('showPlan').setAttribute('aria-pressed', calendarView)
  const filter = $('hideHold')
  filter.setAttribute('aria-pressed', hideHolds)
  filter.querySelector('span').textContent = hideHolds ? 'Holds hidden' : 'Filter'
  filter.setAttribute('aria-label', hideHolds ? 'Show all tour dates' : 'Filter out dates on hold')
  document.querySelectorAll('#shows tr').forEach((tr, i) => tr.hidden = hidden(shows[i]))
  const labels = ['Su','Mo','Tu','We','Th','Fr','Sa'].map(t => `<b>${t}</b>`).join('')
  const days = Array.from({length:35}, (_, i) => calendarDay(i - 3)).join('')
  $('month').innerHTML = `<strong>July 2027</strong><div>${labels}${days}</div>`
  mark('hint', calendarView ? 'Choose a show' : 'Try changing a show date')
}

for (const id of ['showGrid','showPlan','hideHold']) $(id).onclick = () => {
  if (id === 'hideHold') hideHolds = !hideHolds
  else calendarView = id === 'showPlan'
  tourView()
  track('tour')
}
$('month').onclick = e => {
  const btn = e.target.closest('button[data-city]')
  if (!btn) return
  showListing(shows[btn.dataset.city])
  flash()
  track('tour')
}

function showListing({city, day, status}) {
  const held = status === 'On hold'
  guide.classList.toggle('held', held)
  mark('guideText', held ? 'No public listing' : `Daybreak · ${city} · Jul ${day}`)
  mark('hint', held ? 'Holds stay private' : calendarView ? 'Published date' : 'Gig guide updated')
}

function reflectDates() {
  for (const {city, day} of shows) {
    document.querySelectorAll(`[data-${city.toLowerCase()}]`).forEach(node => node.textContent = `Jul ${day}`)
  }
}

function flash() {
  if (!motion.matches) guide.animate?.([{backgroundColor:'#baffde'}, {backgroundColor:'#fff'}], {duration:900})
}
function signal(select) {
  const from = select.getBoundingClientRect(), to = guide.getBoundingClientRect(), box = stage.getBoundingClientRect()
  const pulse = document.createElement('i')
  pulse.className = 'signal'
  stage.append(pulse)
  const x = from.left + from.width * .5 - box.left, y = from.top + from.height * .5 - box.top
  const dx = to.left + to.width * .18 - box.left, dy = to.top + to.height * .4 - box.top
  const fly = pulse.animate([
    {transform:`translate(${x}px,${y}px) scale(.35)`, opacity:0},
    {transform:`translate(${x+18}px,${y+16}px) scale(1)`, opacity:1, offset:.22},
    {transform:`translate(${dx}px,${dy}px) scale(1.35)`, opacity:.15}
  ], {duration:420, easing:'ease-in-out'})
  fly.onfinish = () => {pulse.remove(); flash()}
}
