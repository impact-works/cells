import {createInterface} from 'node:readline'
import {openSpace} from './space.js'
const db=openSpace()
const text={type:'string'},rev={type:'integer',minimum:1}
const tool=(name,description,properties={})=>({name,description,inputSchema:{type:'object',properties,required:Object.keys(properties),additionalProperties:false}})
const model={type:'object',description:'Copy the model from describe_model, preserving all stable IDs and paired property types.'}
const tools=[
  tool('apply_model','Version the model after testing examples. Supply the complete proposed model.',{revision:rev,model}),
  {...tool('run_examples','Dry-run Given/When/Then scenarios for the current or proposed model'),inputSchema:{type:'object',properties:{model},additionalProperties:false}},
  tool('describe_model','List room fields, available organisations, rules and current revision'),
  tool('query','Read all rooms, allocations, model and event history'),
  tool('add_field','Add an optional text column using a unique camelCase name',{revision:rev,field:text}),
  tool('edit_room','Set a room field. Use a positive integer for areaSqFt and strings for other fields',{revision:rev,room:text,field:text,value:{type:['integer','string']}}),
  {...tool('set_share','Set the absolute percentage for this organisation. Zero ends its allocation',{revision:rev,room:text,organisation:text,percent:{type:'integer',minimum:0,maximum:100},extra:{type:'object'}}),inputSchema:{type:'object',properties:{revision:rev,room:text,organisation:text,percent:{type:'integer',minimum:0,maximum:100},extra:{type:'object'}},required:['revision','room','organisation','percent'],additionalProperties:false}}
]
function call(name,args){
  const s=db.read()
  if(name==='run_examples')return db.preview(args?.model)
  if(name==='describe_model')return {model:s.model,revision:s.revision,modelVersion:s.modelVersion,fields:s.fields.map(name=>({name,type:name==='areaSqFt'?'integer':'string',required:['name','areaSqFt'].includes(name)})),organisations:s.organisations,rules:[s.model.rule.name+' <= '+s.model.rule.limit+'%','Supply the current revision on each command']}
  if(name==='query')return s
  const kind={apply_model:'ModelChanged',add_field:'FieldAdded',edit_room:'RoomEdited',set_share:'ShareSet'}[name]
  if(typeof kind!=='string')throw Error('Unknown tool')
  const result=db.execute({...args,kind},'MCP')
  return {revision:result.revision,event:result.history.at(-1)}
}
function send(msg){console.log(JSON.stringify({jsonrpc:'2.0',...msg}))}
for await(const line of createInterface({input:process.stdin})){
  let req
  try{req=JSON.parse(line)}catch{send({id:null,error:{code:-32700,message:'Invalid JSON'}});continue}
  if(req?.id===undefined)continue
  const {method,id,params={}}=req
  let result
  if(method==='initialize') result={protocolVersion:'2025-06-18',capabilities:{tools:{}},serverInfo:{name:'cells',version:'0.1.0'}}
  else if(method==='ping') result={}
  else if(method==='tools/list') result={tools}
  else if(method==='tools/call'){
    try{result={content:[{type:'text',text:JSON.stringify(call(params.name,params.arguments))}]}}
    catch(e){result={isError:true,content:[{type:'text',text:e.message}]}}
  }else {send({id,error:{code:-32601,message:'Method not found'}});continue}
  send({id,result})
}
