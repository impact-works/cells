import {test} from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,rmSync,cpSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {openSpace} from './space.js'
import {spawnSync,spawn} from 'node:child_process'
import {once} from 'node:events'

function fixture(t){
  const dir=mkdtempSync(join(tmpdir(),'cells-'))
  t.after(()=>rmSync(dir,{recursive:true,force:true}))
  return {db:openSpace(dir),dir}
}
test('model edits and allocations rebuild from records in a new directory',t=>{
 const {db,dir}=fixture(t)
 db.execute({revision:1,kind:'FieldAdded',field:'accessNotes'},'Grid')
 db.execute({revision:2,kind:'RoomEdited',room:'304',field:'accessNotes',value:'Door B'},'Grid')
 const s=db.execute({revision:3,kind:'ShareSet',room:'304',organisation:'Clay Club',percent:25},'MCP')
 assert.equal(s.modelVersion,2)
 assert.equal(s.rooms.find(r=>r.id==='304').accessNotes,'Door B')
 const target=fixture(t).dir
 cpSync(dir,target,{recursive:true})
 assert.deepEqual(openSpace(target).read(),s)
})
test('rejects over-allocation and allows release and reassignment',t=>{
 const {db}=fixture(t)
 const cmd={kind:'ShareSet',revision:1,room:'304',organisation:'Clay Club',percent:26}
 assert.throws(()=>db.execute(cmd,'MCP'),/101%/)
 db.execute({...cmd,organisation:'Print Studio',percent:0},'Grid')
 assert.equal(db.execute({...cmd,revision:2},'Grid').revision,3)
})
test('two processes competing for the same revision can only append once',async t=>{
 const {dir,db}=fixture(t)
 const codes=await Promise.all(['Clay Club','Paper Collective'].map(async organisation=>{
 const cmd={kind:'ShareSet',revision:1,room:'304',organisation,percent:25}
 const child=spawn(process.execPath,['--input-type=module','-e',`import {openSpace} from './space.js';openSpace().execute(${JSON.stringify(cmd)},'Grid')`],{env:{...process.env,CELLS_DIR:dir},stdio:'ignore'})
 return (await once(child,'exit'))[0]
 }))
 assert.deepEqual(codes.sort(),[0,1]);assert.equal(db.read().revision,2)
})
test('stdio MCP and grid share the model',t=>{
 const {dir,db}=fixture(t)
 const input=['initialize','tools/list','tools/call','tools/call'].map((method,id)=>JSON.stringify({jsonrpc:'2.0',method,id,params:id===2?{name:'add_field',arguments:{field:'notes',revision:1}}:{name:'query'}})).join('\n')+'\n'
 const r=spawnSync(process.execPath,['mcp.js'],{env:{...process.env,CELLS_DIR:dir},input,encoding:'utf8'})
 const replies=r.stdout.trim().split('\n').map(x=>JSON.parse(x).result)
 assert.equal(replies[1].tools.length,7)
 assert.deepEqual(JSON.parse(replies[3].content[0].text),db.read())
 assert.ok(db.read().fields.includes('notes'))
})
test('examples and live decisions share one rule; renaming preserves stable records',t=>{
 const {db,dir}=fixture(t)
 const model=db.read().model
 assert.ok(db.preview().every(x=>x.pass))
 model.rule.limit=90
 assert.equal(db.preview(model)[0].pass,false)
 assert.throws(()=>db.execute({kind:'ModelChanged',model,revision:1},'MCP'),/failing/)
 model.examples[0].then='Rejected'
 model.command.name='Assign studio'
 model.event.name='Studio assigned'
 for(const def of [model.command,model.event])def.properties.push({id:'note',name:'Note',type:'Text',description:'Reason'})
 db.execute({kind:'ModelChanged',model,revision:1},'Grid')
 const cmd={revision:2,kind:'ShareSet',room:'304',organisation:'Clay Club',percent:25}
 assert.throws(()=>db.execute(cmd,'Grid'),/90%/)
 const result=db.execute({...cmd,percent:15,extra:{note:'Trial'}},'MCP')
 assert.equal(result.history.at(-1).payload.extra.note,'Trial')
 assert.equal(result.history.at(-1).kind,'ShareSet')
 assert.deepEqual(openSpace(dir).read(),result)
 assert.equal(result.rooms.find(r=>r.id==='308').shares['Clay Club'],100)
 model.command.properties[1].id='renamed'
 assert.throws(()=>db.preview(model),/permanent/)
})
