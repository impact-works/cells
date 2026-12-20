// Use the published table as the calculator's source of truth.
const count=$('records')
const slider=$('recordSlider')
const rates=Array.from($('rates').rows)
// A linear scale would squeeze the entire free tier into less than one pixel.
const stops=[0]
const steps=[50,1000,10000,25000]
const boundaries=rates.map((row,i)=>{
 const limit=Number(row.dataset.limit),step=steps[i]
 const first=(Math.floor(stops.at(-1)/step)+1)*step
 for(let n=first;n<limit;n+=step)stops.push(n)
 return stops.push(limit)-1
})
slider.max=stops.length-1
boundaries.forEach((position,i)=>{
 $('recordTicks').children[i].style.left=100*position/slider.max+'%'
})
function updatePrice(){
 const value=count.value.trim()
 const valid=/^(?:\d+|\d{1,3}(?:,\d{3})+)$/.test(value)
 const records=Number(value.replaceAll(',',''))
 const rate=valid && rates.find(row=>records<=Number(row.dataset.limit))
 for(const row of rates)row.toggleAttribute('data-selected',row===rate)
 mark('total',rate?rate.cells[1].textContent:valid?'Let’s talk':'—')
 mark('countHelp',!valid?'Enter a whole number of records, like 5,000.':
  rate?'':'Over a million? Tell us about your group below.')
 count.setAttribute('aria-invalid',String(!valid))
 if(valid){
  // Keep typed counts exact, even between stops or beyond the published tiers.
  slider.value=rate?stops.findIndex(n=>n>=records):slider.max
  slider.style.setProperty('--fill',100*slider.value/slider.max+'%')
  slider.setAttribute('aria-valuetext',records.toLocaleString('en-US')+' private records')
 }
}
slider.addEventListener('input',()=>{
 count.value=stops[slider.value].toLocaleString('en-US')
 updatePrice()
})
// Edit plain digits so deleting a digit never leaves a misplaced comma.
count.addEventListener('focus',()=>{
 if(count.getAttribute('aria-invalid')==='false')count.value=count.value.replaceAll(',','')
 count.select()
})
count.addEventListener('blur',()=>{
 const n=Number(count.value.replaceAll(',',''))
 if(count.getAttribute('aria-invalid')==='false'&&Number.isSafeInteger(n))count.value=n.toLocaleString('en-US')
})
count.addEventListener('input',updatePrice)
updatePrice()
