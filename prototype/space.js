import {initialModel,validateModel,runExamples,allocate} from './model.js'
import {mkdirSync,readFileSync,readdirSync,writeFileSync,linkSync,unlinkSync} from 'node:fs'
import {join} from 'node:path'
import {fileURLToPath} from 'node:url'
import {randomUUID} from 'node:crypto'

const authority='did:web:606.example.org'
const collection='org.example.cells.event'
const key=n=>String(n).padStart(12,'0')
const fail=message=>{throw Error(message)}
const demo={
  model:initialModel,
  fields:['name','areaSqFt'],
  organisations:['Paper Collective','Clay Club','Print Studio','Textile Guild'],
  rooms:[
    ['106','Workshop',320,{}],['107','North studio',290,{'Paper Collective':75}],
    ['110','Small studio',160,{}],['114','Project room',450,{}],
    ['300','Assembly hall',950,{}],['304','Shared studio',480,{'Print Studio':50,'Textile Guild':25}],
    ['308','Ceramics',720,{'Clay Club':100}],['311','Classroom',650,{}]
  ].map(([id,name,areaSqFt,shares])=>({id,name,areaSqFt,shares}))
}

export function replay(records){
  let state={model:structuredClone(initialModel),revision:0,modelVersion:0,history:[]}
  for(const {repo,rkey,value:e} of records){
    if(repo!==authority || e.$type!==collection || rkey!==key(state.revision+1) || e.seq!==state.revision+1)
      fail('Invalid authority or event order')
    const v=state.modelVersion + Number(['Opened','FieldAdded','ModelChanged'].includes(e.kind))
    if(e.modelVersion!==v) fail('Unexpected model version')
    const p=e.payload
    if(e.kind==='Opened' && !state.revision) Object.assign(state,structuredClone(p))
    else if(e.kind==='ModelChanged') state.model=structuredClone(p.model)
    else if(e.kind==='FieldAdded') state.fields.push(p.field)
    else {
      const room=state.rooms.find(r=>r.id===p.room)
      if(e.kind==='RoomEdited') room[p.field]=p.value
      else if(e.kind==='ShareSet'){
        if(p.percent) room.shares[p.organisation]=p.percent
        else delete room.shares[p.organisation]
      }else fail('Unrecognised event')
    }
    state.revision=e.seq
    state.modelVersion=v
    state.history.push(e)
  }
  return state
}

function decide(s,c){
  if(!s.revision && c.kind==='Opened') return demo
  if(c.kind==='ModelChanged'){
    const model=validateModel(c.model,s.model)
    if(runExamples(model).some(x=>!x.pass)) fail('Review failing examples before applying changes.')
    return {model}
  }
  if(c.kind==='FieldAdded'){
    if(typeof c.field!=='string'|| !/^[a-z][a-zA-Z0-9]{0,30}$/.test(c.field)||
      s.fields.includes(c.field)||c.field in s.rooms[0]) fail('Use a new camelCase field name, up to 31 characters')
    return {field:c.field}
  }
  const r=s.rooms.find(r=>r.id===c.room)
  if(!r) fail('Unknown room')
  if(c.kind==='RoomEdited'){
    const {field,value}=c
    if(!s.fields.includes(field)) fail('Unknown field')
    if(field==='areaSqFt'){
      if(!Number.isSafeInteger(value)||value<=0) fail('Area must be a positive whole number')
    }else if(typeof value!=='string'||value.length>200||(field==='name'&&!value.trim())) fail('Enter valid text up to 200 characters')
    return {room:r.id,field,value}
  }
  if(c.kind!=='ShareSet') fail('Unknown command')
  const {organisation,percent}=c
  if(!s.organisations.includes(organisation)) fail('Unknown organisation')
  return allocate(s.model,r,c)

}

// Offline, single-filesystem adapter. Each complete envelope becomes visible atomically.
export function openSpace(dir=process.env.CELLS_DIR||fileURLToPath(new URL('./space/',import.meta.url))){
  mkdirSync(dir,{recursive:true})
  function read(){
    return replay(readdirSync(dir).filter(f=>/^\d{12}\.json$/.test(f)).sort()
      .map(f=>JSON.parse(readFileSync(join(dir,f),'utf8'))))
  }
  function execute(c,actor){
    const s=read()
    if(c.revision!==s.revision) fail('Data changed. Refresh and retry.')
    const payload=decide(s,c)
    const seq=s.revision+1, rkey=key(seq)
    const value={$type:collection,seq,kind:c.kind,actor,createdAt:new Date().toISOString(),
      modelVersion:s.modelVersion+Number(['Opened','FieldAdded','ModelChanged'].includes(c.kind)),payload}
    const tmp=join(dir,randomUUID()+'.tmp')
    writeFileSync(tmp,JSON.stringify({repo:authority,rkey,value},null,2),{flag:'wx'})
    try{linkSync(tmp,join(dir,rkey+'.json'))}
    catch(e){if(e.code==='EEXIST') fail('Data changed. Refresh and retry.'); throw e}
    finally{unlinkSync(tmp)}
    return read()
  }
  if(!read().revision){
    try{execute({revision:0,kind:'Opened'},'Demo')}
    catch(e){if(!read().revision) throw e}
  }
  function preview(model){const s=read();return runExamples(model===undefined?s.model:validateModel(model,s.model))}
  return {read,execute,preview}
}
