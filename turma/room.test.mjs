import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const id='10000000-0000-4000-8000-000000000001',code='turma-abc1234',KEY='prisma_turma_cloud_';
function fixture(fetcher,saved=true){
  const values=new Map();if(saved){values.set(KEY+code,JSON.stringify({provider:'supabase',code,name:'Ana',identity:{id}}));values.set(KEY+'last',code);}
  const localStorage={getItem:k=>values.get(k)??null,setItem:(k,v)=>values.set(k,String(v)),removeItem:k=>values.delete(k)};
  const events={states:[],errors:[],channels:[],sessions:[]};
  const client={channel(){const channel={on(t,f,cb){this.receive=cb;return this;},subscribe(cb){this.status=cb;events.channels.push(this);return this;}};return channel;},removeChannel:async()=>{}};
  const context={getPrismaSupabase:async()=>client,getPrismaSession:async()=>({user:{id},access_token:'token'}),SUPABASE_CONFIG:{url:'http://mock.local',publishableKey:'public'},withConnectionFeedback:o=>({...o,disposeFeedback(){}}),localStorage,crypto,structuredClone,AbortController,fetch:fetcher,document:{hidden:false},setTimeout,clearTimeout,setInterval:()=>1,clearInterval};
  const source=fs.readFileSync(new URL('./room.mjs',import.meta.url),'utf8').replace(/^import .*;\r?\n/gm,'').replace(/^export /gm,'');vm.runInNewContext(source+'\nglobalThis.api={connectParty,readPartySession};',context);
  const room=context.api.connectParty({roomCode:code,saved:saved?JSON.parse(values.get(KEY+code)):null,name:'Ana',onState:v=>events.states.push(v),onError:(message,details)=>events.errors.push({message,details}),onSession:v=>events.sessions.push(v)});
  return {room,events,context};
}
const packet=()=>({code,version:1,view:{code,game:'turma',phase:'lobby',leaderId:id,players:[{id,name:'Ana',online:true}],current:null}});
const response=(body,status=200)=>new Response(JSON.stringify(body),{status,headers:{'Content-Type':'application/json'}});
const ready=()=>new Promise(resolve=>setTimeout(resolve,15));
test('recovery uses the same invitation and ignores callbacks after leaving',async()=>{
  const requests=[],f=fixture(async(_,options)=>{requests.push(JSON.parse(options.body));return response(packet());});await ready();assert.equal(f.events.states.length,1);assert.equal(requests[0].action,'join');assert.equal(requests[0].code,code);
  const channel=f.events.channels[0];f.room.close();channel.receive({new:{user_id:id,...packet(),version:2}});assert.equal(f.events.states.length,1);
});
test('only a real expired party clears the stored invitation; missing service preserves retry',async()=>{
  for(const [status,body,fatal] of [[410,{error:'A sala da turma expirou ou foi encerrada.'},true],[404,{code:'NOT_FOUND'},false],[503,{error:'Indisponível'},false]]){
    const f=fixture(async()=>response(body,status));await ready();assert.equal(f.events.errors[0].details.fatal,fatal);assert.equal(Boolean(f.context.api.readPartySession(code)),!fatal);f.room.close();
  }
});
test('a network retry reuses its launch receipt rather than opening two games',async()=>{
  const commands=[];const f=fixture(async(_,options)=>{const input=JSON.parse(options.body);if(input.action==='command'){commands.push(input);if(commands.length===1)throw Error('Rede indisponível');return response({...packet(),version:2});}return response(packet());});
  await ready();assert(f.room.send({type:'launch',game:'uno'}));await ready();assert.equal(commands.length,2);assert.equal(commands[0].requestId,commands[1].requestId);f.room.close();
});
