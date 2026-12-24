import test from 'node:test';
import assert from 'node:assert/strict';
import {handleTraceRequest} from '../supabase/functions/traco/handler.mjs';
import {createTrace,restoreTrace} from './game.mjs';
const ids=['10000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000002','10000000-0000-4000-8000-000000000003','10000000-0000-4000-8000-000000000004'];
const clone=value=>structuredClone(value);
function fixture(){
 let time=1000,row=null;const views=new Map(),receipts=new Set();let commits=0;
 const json=(v,status=200)=>new Response(JSON.stringify(v),{status,headers:{'Content-Type':'application/json'}});
 const getEq=(url,key)=>url.searchParams.get(key)?.replace(/^eq\./,'');
 const fetcher=async(input,options={})=>{
  const url=new URL(input),body=options.body?JSON.parse(options.body):null;
  if(url.pathname==='/auth/v1/user'){const token=options.headers.Authorization?.slice(7);return ids.includes(token)?json({id:token}):json({error:'auth'},401);}
  if(url.pathname==='/rest/v1/prisma_rooms')return json(row?[clone(row)]:[]);
  if(url.pathname==='/rest/v1/prisma_room_views'){const v=views.get(getEq(url,'user_id'));return json(v?[clone(v)]:[]);}
  if(url.pathname==='/rest/v1/prisma_room_requests')return json(receipts.has(getEq(url,'request_id'))?[{request_id:getEq(url,'request_id')}]:[]);
  if(url.pathname==='/rest/v1/rpc/prisma_heartbeat_room'){
   if(!row)return json('not-found');if(Date.parse(row.expires_at)<=time)return json('expired');
   const p=row.state.players.find(p=>p.id===body.p_actor);if(!p||p.left)return json('forbidden');
   const leader=row.state.players.find(p=>p.id===row.state.leaderId&&!p.left);
   const stalePeer=row.state.players.some(peer=>peer.id!==p.id&&peer.online&&!peer.left&&time-row.last_seen[peer.id]>45000);
   if(!p.online||leader?.online===false||stalePeer)return json('refresh');
   row.last_seen[p.id]=time;row.version++;return json('touched');
  }
  if(url.pathname==='/rest/v1/rpc/prisma_commit_room'){
   if(receipts.has(body.p_request))return json('duplicate');
   if(body.p_expected!==(row?.version??-1))return json('conflict');
   commits++;row={code:body.p_code,game:body.p_game,state:clone(body.p_state),last_seen:clone(body.p_seen),version:(row?.version??-1)+1,expires_at:new Date(time+90000).toISOString()};
   for(const v of body.p_views)views.set(v.user_id,{version:row.version,view:clone(v.view)});
   if(body.p_request)receipts.add(body.p_request);return json('applied');
  }
  throw Error('Unexpected mock route '+url.pathname);
 };
 async function call(actor,action,command=null,requestId=crypto.randomUUID(),extra={}){
  const response=await handleTraceRequest(new Request('https://local/functions/v1/traco',{method:'POST',headers:{Origin:'http://localhost:3000',Authorization:'Bearer '+actor,'Content-Type':'application/json'},body:JSON.stringify({action,code:'traco-abc1234',name:'Pessoa '+ids.indexOf(actor),command,requestId,...extra})}),{url:'https://mock.local',serviceKey:'sb_secret_test',createTrace:options=>createTrace({...options,random:()=>0}),restoreTrace:state=>restoreTrace(state,{random:()=>0}),fetch:fetcher,now:()=>time});
  return {status:response.status,body:await response.json()};
 }
 const command=async(actor,type,extra={},requestId)=>{const v=views.get(actor)?.view;return call(actor,'command',{type,matchId:v?.matchId,roundId:v?.roundId,round:v?.round,...extra},requestId);};
 return {call,command,advance(ms){time+=ms;},get row(){return row;},get commits(){return commits;},view:actor=>clone(views.get(actor)?.view)};
}
async function ready(f){assert.equal((await f.call(ids[0],'create')).status,200);for(const id of ids.slice(1,3))assert.equal((await f.call(id,'join')).status,200);assert.equal((await f.command(ids[0],'start')).status,200);}

test('handler authenticates room creation and keeps choices, drawing and correct answers private',async()=>{
 const f=fixture();assert.equal((await f.call('not-a-session','create')).status,401);await ready(f);
 const choices=f.view(ids[0]).choices;assert.equal(choices.length,3);assert.deepEqual(f.view(ids[1]).choices,[]);
 assert.equal((await f.command(ids[1],'choose',{index:0})).status,409);
 assert.equal((await f.command(ids[0],'choose',{index:0})).status,200);
 const word=f.view(ids[0]).word;assert.equal(f.view(ids[1]).word,'');
 const strokes=[{id:'pen-1',color:'#111111',width:5,points:[[0,0],[.5,.5]]}];
 assert.equal((await f.command(ids[1],'draw',{strokes})).status,409);
 assert.equal((await f.command(ids[0],'draw',{strokes})).status,200);assert.deepEqual(f.view(ids[1]).strokes,strokes);
 assert.equal((await f.command(ids[1],'guess',{text:word})).status,200);
 assert.equal(f.view(ids[2]).word,'');assert(!JSON.stringify(f.view(ids[2]).chat).includes(word));assert.equal(f.view(ids[1]).players.find(p=>p.id===ids[1]).score,100);
 assert.equal((await f.call(ids[3],'sync')).status,403);
});

test('handler stores requests idempotently and rejects stale or malformed drawings',async()=>{
 const f=fixture();const createId=crypto.randomUUID();assert.equal((await f.call(ids[0],'create',null,createId)).status,200);const committed=f.commits;assert.equal((await f.call(ids[0],'create',null,createId)).status,200);assert.equal(f.commits,committed);
 for(const id of ids.slice(1,3))await f.call(id,'join');await f.command(ids[0],'start');await f.command(ids[0],'choose',{index:0});
 const requestId=crypto.randomUUID(),strokes=[{id:'pen-1',color:'#ffffff',width:2,points:[[.2,.3]]}];
 assert.equal((await f.command(ids[0],'draw',{strokes},requestId)).status,200);const count=f.commits;assert.equal((await f.command(ids[0],'draw',{strokes},requestId)).status,200);assert.equal(f.commits,count);assert.equal(f.view(ids[1]).strokes.length,1);
 assert.equal((await f.command(ids[0],'draw',{strokes:[{...strokes[0],points:[[9,0]]}]})).status,409);
 assert.equal((await f.call(ids[0],'command',{type:'draw',matchId:'old',roundId:'old',strokes})).status,409);
 assert.equal((await f.command(ids[0],'not-allowed')).status,400);
});

test('sync advances choosing and drawing deadlines rather than taking a stale heartbeat shortcut',async()=>{
 const f=fixture();await ready(f);f.advance(20000);let packet=await f.call(ids[1],'sync');assert.equal(packet.status,200);assert.equal(packet.body.view.phase,'drawing');assert.equal(packet.body.view.word,'');
 f.advance(45000);await f.call(ids[1],'sync');f.advance(45000);packet=await f.call(ids[2],'sync');assert.equal(packet.status,200);assert.equal(packet.body.view.phase,'result');assert(packet.body.view.word);
});

test('existing participants rejoin without resetting strokes but explicit departure cannot rejoin an active match',async()=>{
 const f=fixture();await ready(f);await f.command(ids[0],'choose',{index:0});await f.command(ids[0],'draw',{strokes:[{id:'s1',color:'#111111',width:5,points:[[.1,.2]]}]});
 const round=f.view(ids[1]).roundId;assert.equal((await f.call(ids[1],'join')).status,200);assert.equal(f.view(ids[1]).roundId,round);assert.equal(f.view(ids[1]).strokes.length,1);
 assert.equal((await f.call(ids[1],'leave')).status,200);assert.equal(f.view(ids[1]).removed,true);assert.equal((await f.call(ids[1],'join')).status,409);assert.equal((await f.call(ids[1],'sync')).status,403);
});

test('first returning guest takes leadership after everyone loses presence',async()=>{
 for(const reconnect of ['sync','join']){
  const f=fixture();await ready(f);
  assert.equal((await f.command(ids[0],'choose',{index:0})).status,200);
  const strokes=[{id:'saved',color:'#111111',width:5,points:[[.1,.2]]}];
  assert.equal((await f.command(ids[0],'draw',{strokes})).status,200);
  const {matchId,roundId,artistId,deadline}=f.view(ids[0]);
  f.advance(46000);
  const first=(await f.call(ids[2],reconnect)).body.view;
  assert.equal(first.leaderId,ids[2]);
  assert.deepEqual(first.players.filter(p=>p.online).map(p=>p.id),[ids[2]]);
  assert.deepEqual({matchId:first.matchId,roundId:first.roundId,artistId:first.artistId,deadline:first.deadline},{matchId,roundId,artistId,deadline});
  assert.deepEqual(first.strokes,strokes);
  for(const id of ids.slice(0,2))assert.equal((await f.call(id,reconnect)).body.view.leaderId,ids[2]);
  f.advance(45000);
  assert.equal((await f.call(ids[2],'sync')).body.view.phase,'result');
  assert.equal((await f.command(ids[0],'next')).status,409);
  assert.equal((await f.command(ids[2],'next')).status,200);
 }
});

test('handler fails clearly for missing rooms, expired rooms and oversized payloads',async()=>{
 const f=fixture();assert.equal((await f.call(ids[0],'join')).status,404);
 assert.equal((await f.call(ids[0],'create')).status,200);
 assert.equal((await f.call(ids[0],'command',{type:'guess',text:'x'.repeat(33000)})).status,413);
 f.advance(90001);assert.equal((await f.call(ids[0],'sync')).status,410);
});
