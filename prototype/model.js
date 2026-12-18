// Stable keys carry meaning. A display name can change without rewriting events.
const properties=[
  {id:'room',name:'Room',type:'Room',description:'The room being shared.'},
  {id:'organisation',name:'Organisation',type:'Organisation',description:'The group using this room.'},
  {id:'percent',name:'Share (%)',type:'Integer',description:'Set a whole percentage. Zero releases the share.'}
]
export const initialModel={
  command:{id:'setShare',name:'Set share',description:'Set an organisation’s share of a room.',properties},
  event:{id:'ShareSet',name:'Share set',description:'A room allocation changed.',properties:structuredClone(properties)},
  rule:{id:'allocationLimit',name:'Room capacity',limit:100,description:'The combined shares may not exceed the limit.'},
  examples:[
    {id:'full',given:75,when:25,then:'ShareSet'},
    {id:'tooMuch',given:75,when:26,then:'Rejected'},
    {id:'small',given:50,when:20,then:'ShareSet'}
  ]
}
const check=(condition,message)=>{if(!condition)throw Error(message)}
const string=(x,max)=>typeof x==='string'&&x.length<=max
const label=x=>string(x,60)&&x.trim()
const percentage=x=>Number.isInteger(x)&&x>=0&&x<=100
function metadata(d){
  check(label(d.name)&&string(d.description,250),'Names need 1–60 characters and descriptions up to 250.')
  return {id:d.id,name:d.name,description:d.description}
}
export function validateModel(m,old){
  const model={}
  for(const section of ['command','event']){
    const def=m[section],prior=old[section]
    check(def.id===prior.id,'Command and event identifiers are permanent.')
    check(Array.isArray(def.properties)&&def.properties.length>=prior.properties.length&&def.properties.length<=12,'Keep all existing properties. Maximum 12 properties.')
    const seen=new Set()
    model[section]={...metadata(def),properties:def.properties.map((p,i)=>{
      const prev=prior.properties[i]
      check(typeof p.id==='string'&&/^[a-z][a-zA-Z0-9]{0,30}$/.test(p.id)&&!seen.has(p.id)&&!(p.id in {})&&!['revision','kind','extra','commandId','eventName'].includes(p.id),'Use unique camelCase identifiers up to 31 characters.')
      seen.add(p.id)
      check(prev?p.id===prev.id&&p.type===prev.type:['Text','Integer'].includes(p.type),'Existing property IDs, types and order are permanent.')
      return {...metadata(p),type:p.type}
    })}
  }
  check(model.command.properties.length===model.event.properties.length&&model.command.properties.every((p,i)=>p.id===model.event.properties[i].id&&p.type===model.event.properties[i].type),'Match event properties to command properties by ID and type.')
  check(m.rule.id===old.rule.id&&percentage(m.rule.limit)&&m.rule.limit>0,'Use a room cap from 1 to 100%.')
  model.rule={...metadata(m.rule),limit:m.rule.limit}
  check(Array.isArray(m.examples)&&m.examples.length>=1&&m.examples.length<=30,'Use 1 to 30 examples.')
  const ids=new Set()
  model.examples=m.examples.map(({id,given,when,then})=>{
    check(typeof id==='string'&&/^[a-zA-Z0-9-]{1,50}$/.test(id)&&!ids.has(id)&&percentage(given)&&percentage(when)&&['ShareSet','Rejected'].includes(then),'Give each example a unique key, two percentages and an expected outcome.')
    ids.add(id)
    return {id,given,when,then}
  })
  return model
}
export function allocate(model,r,c){
  const {organisation,percent}=c
  check(percentage(percent),'Use a whole percentage from 0 to 100')
  const extra={}
  for(const {id,type,name} of model.command.properties.slice(3)){
    const v=c.extra?.[id]
    if(v===undefined||v==='')continue
    check(type==='Text'?string(v,200):Number.isSafeInteger(v),'Check '+name+' ('+type+').')
    extra[id]=v
  }
  const total=Object.values({...r.shares,[organisation]:percent}).reduce((a,b)=>a+b,0)
  // Existing shares can be reduced even after a lower cap is adopted.
  if(total>model.rule.limit&&percent>=(r.shares[organisation]||0)&&percent>0){
    const error=Error(model.rule.name+': Room '+r.id+' would be '+total+'% allocated. Limit: '+model.rule.limit+'%.')
    error.rule=model.rule.id
    throw error
  }
  return {room:r.id,organisation,percent,extra,commandId:model.command.id,eventName:model.event.name}
}
export function runExamples(model){
  return model.examples.map(({id,given,when,then})=>{
    let actual=model.event.id,reason=''
    try{allocate(model,{id:'demo',shares:{existing:given}},{organisation:'new',percent:when})}
    catch(e){if(e.rule!==model.rule.id)throw e;actual='Rejected';reason=e.message}
    return {id,actual,pass:then===actual,reason}
  })
}
