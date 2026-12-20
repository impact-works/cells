// Use the published table as the calculator's source of truth.
const count=$('records')
const rates=Array.from($('rates').rows)
function updatePrice(){
 const value=count.value.trim()
 const valid=/^(?:\d+|\d{1,3}(?:,\d{3})+)$/.test(value)
 const records=Number(value.replaceAll(',',''))
 const rate=valid && rates.find(row=>records<=Number(row.dataset.limit))
 for(const row of rates)row.toggleAttribute('data-selected',row===rate)
 mark('total',rate?rate.cells[1].textContent:valid?'Let’s talk':'—')
 mark('countHelp',!valid?'Enter a whole number of records, like 5,000.':
  rate?'Enter your group’s private record count.':'Over a million? Tell us about your group below.')
 count.setAttribute('aria-invalid',String(!valid))
}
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
