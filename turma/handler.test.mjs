import test from 'node:test';
import assert from 'node:assert/strict';
import {handlePartyRequest} from '../supabase/functions/turma/handler.mjs';
import {handleUnoRequest} from '../supabase/functions/uno/handler.mjs';
import {createUno,restoreUno} from '../uno/game.mjs';
import fs from 'node:fs';
const ids=Array.from({length:4},(_,i)=>'10000000-0000-4000-8000-'+String(i+1).padStart(12,'0'));
const clone=value=>structuredClone(value),code='turma-abc1234';
function fixture(){
  let time=1000,conflicts=0;const rows=new Map(),views=new Map(),receipts=new Set(),bindings=new Map();let commitCount=0;
  const json=(value,status=200)=>new Response(JSON.stringify(value),{status,headers:{'Content-Type':'application/json'}});
  const fetcher=async(input,options={})=>{
    const url=new URL(input),body=options.body?JSON.parse(options.body):null,equal=key=>url.searchParams.get(key)?.replace(/^eq\./,'');
    if(url.pathname==='/auth/v1/user'){const id=options.headers.Authorization.slice(7);return ids.includes(id)?json({id}):json({},401);}
    if(url.pathname==='/rest/v1/prisma_rooms'){const row=rows.get(equal('code'));return json(row?[clone(row)]:[]);}
    if(url.pathname==='/rest/v1/prisma_room_views'){const v=views.get(equal('room_code')+':'+equal('user_id'));return json(v?[clone(v)]:[]);}
    if(url.pathname==='/rest/v1/prisma_room_requests')return json(receipts.has(equal('request_id')+':'+equal('user_id'))?[{request_id:equal('request_id')}]:[]);
    if(url.pathname==='/rest/v1/rpc/prisma_commit_room'){
      const allowed=bindings.get(body.p_code);
      // Simula os dois guards privados antes de qualquer gravação da transação.
      if(allowed&&(body.p_state.players.some(p=>!allowed.includes(p.id))||body.p_views.some(p=>!allowed.includes(p.user_id))))return json({message:'Você não participa desta partida da turma.'},403);
      const current=rows.get(body.p_code);if(current?.version!==body.p_expected)return json('conflict');
      const version=current.version+1;rows.set(body.p_code,{...current,version,state:clone(body.p_state),last_seen:clone(body.p_seen)});
      for(const v of body.p_views)views.set(body.p_code+':'+v.user_id,{version,view:clone(v.view)});return json('applied');
    }
    if(url.pathname==='/rest/v1/rpc/prisma_commit_party'){
      if(conflicts){conflicts--;return json('conflict');}
      const receipt=body.p_request+':'+body.p_actor;if(body.p_request&&receipts.has(receipt))return json('duplicate');
      const current=rows.get(body.p_code);if((current?.version??-1)!==body.p_expected)return json('conflict');
      const oldChild=current?.state?.current?.code;if(oldChild&&oldChild!==body.p_state.current?.code&&rows.has(oldChild))rows.get(oldChild).expires_at=new Date(time-1).toISOString();
      const version=(current?.version??0)+1;rows.set(body.p_code,{code:body.p_code,game:'turma',version,state:clone(body.p_state),last_seen:clone(body.p_seen),expires_at:new Date(time+90000).toISOString()});
      for(const item of body.p_views)views.set(body.p_code+':'+item.user_id,{version,view:clone(item.view)});
      if(body.p_child){const child=body.p_child;assert(!rows.has(child.code),'one unique child per committed launch');rows.set(child.code,{code:child.code,game:child.game,version:1,state:clone(child.state),last_seen:clone(child.seen),expires_at:new Date(time+90000).toISOString()});bindings.set(child.code,clone(body.p_state.current.participants));for(const v of child.views)views.set(child.code+':'+v.user_id,{version:1,view:clone(v.view)});}
      if(body.p_request)receipts.add(receipt);commitCount++;return json('applied');
    }
    throw Error('Unexpected route '+url.pathname);
  };
  async function call(actor,action,command=null,requestId=crypto.randomUUID()){
    const r=await handlePartyRequest(new Request('https://local/functions/v1/turma',{method:'POST',headers:{Origin:'http://localhost:3000',Authorization:'Bearer '+actor,'Content-Type':'application/json'},body:JSON.stringify({action,code,name:'Pessoa '+ids.indexOf(actor),command,requestId})}),{url:'https://mock.local',serviceKey:'sb_secret_test',fetch:fetcher,now:()=>time});return {status:r.status,body:await r.json()};
  }
  async function joinChild(actor,childCode){
    const response=await handleUnoRequest(new Request('https://local/functions/v1/uno',{method:'POST',headers:{Origin:'http://localhost:3000',Authorization:'Bearer '+actor,'Content-Type':'application/json'},body:JSON.stringify({action:'join',code:childCode,name:'Pessoa',requestId:crypto.randomUUID()})}),{url:'https://mock.local',serviceKey:'sb_secret_test',fetch:fetcher,now:()=>time,createUno,restoreUno});return {status:response.status,body:await response.json()};
  }
  return {call,joinChild,rows,views,bindings,advance:ms=>time+=ms,conflict:()=>conflicts++,get commits(){return commitCount;}};
}
async function ready(f){assert.equal((await f.call(ids[0],'create')).status,200);assert.equal((await f.call(ids[1],'join')).status,200);}
test('party service authenticates, launches a private child once, swaps games and keeps late guests waiting',async()=>{
  const f=fixture();assert.equal((await f.call('bad','create')).status,401);await ready(f);
  assert.equal((await f.call(ids[1],'command',{type:'launch',game:'uno'})).status,409);
  const requestId=crypto.randomUUID(),launched=await f.call(ids[0],'command',{type:'launch',game:'uno'},requestId);assert.equal(launched.status,200);assert.equal(launched.body.view.code,code);
  const child=launched.body.view.current.code,commits=f.commits;assert(f.rows.has(child));assert(f.views.has(child+':'+ids[1]));assert(!('hands'in launched.body.view));
  const retried=await f.call(ids[0],'command',{type:'launch',game:'uno'},requestId);assert.equal(retried.body.view.current.code,child);assert.equal(f.commits,commits);
  const late=await f.call(ids[2],'join');assert.equal(late.status,200);assert(!late.body.view.current.participants.includes(ids[2]));assert(!f.views.has(child+':'+ids[2]));
  assert.equal((await f.call(ids[0],'command',{type:'return'})).status,200);assert(Date.parse(f.rows.get(child).expires_at)<1000);
  assert.equal((await f.call(ids[0],'command',{type:'launch',game:'xadrez'})).status,409,'three members cannot be silently split into a duel');
  f.conflict();const second=await f.call(ids[0],'command',{type:'launch',game:'traco'});assert.equal(second.status,200);assert.notEqual(second.body.view.current.code,child);assert.equal(f.rows.size,3,'conflict does not leave an orphan child');
});
test('expired children return the party to selection and offline leaders migrate without changing game identities',async()=>{
  const f=fixture();await ready(f);const launched=await f.call(ids[0],'command',{type:'launch',game:'stop'}),child=launched.body.view.current.code;
  f.advance(31000);const recovered=await f.call(ids[1],'sync');assert.equal(recovered.body.view.leaderId,ids[1]);assert.equal(recovered.body.view.current.code,child);assert.equal(f.rows.get(child).state.leaderId,ids[0]);
  f.advance(60000);const result=await f.call(ids[1],'sync');assert.equal(result.body.view.current,null);assert.equal(result.body.view.phase,'lobby');
  assert.equal((await f.call(ids[1],'command',{type:'remove',playerId:ids[0]})).status,200);assert.equal((await f.call(ids[0],'sync')).status,403);
});
test('atomic SQL is service-only, locks parent before CAS and expires children without exposing state',()=>{
  const sql=fs.readFileSync(new URL('../supabase/migrations/202612120001_shared_party.sql',import.meta.url),'utf8');
  assert.match(sql,/for update/);assert.match(sql,/room.version<>p_expected/);assert.match(sql,/request_id=p_request and user_id=p_actor/);assert.match(sql,/last_seen='\{\}'::jsonb/);assert.match(sql,/to service_role/);assert.match(sql,/from public,anon,authenticated/);assert.doesNotMatch(sql,/grant select|disable row level security/i);
  assert.match(sql,/prisma_party_children enable row level security/);assert.match(sql,/parent_code text references public.prisma_rooms\(code\) on delete set null/);assert.match(sql,/before update of state on public.prisma_rooms/);assert.match(sql,/before insert or update on public.prisma_room_views/);assert.match(sql,/new.user_id=any\(allowed_ids\)/);assert.match(sql,/coalesce\(p->>'id',''\)<>all\(allowed_ids::text\[\]\)/);
});
test('a normal game invitation cannot add outsiders to a child even before the group starts',async()=>{
  const f=fixture();await ready(f);const launch=await f.call(ids[0],'command',{type:'launch',game:'uno'}),child=launch.body.view.current.code;
  await f.call(ids[2],'join');const before=clone(f.rows.get(child));
  const rejected=await f.joinChild(ids[2],child);assert.equal(rejected.status,503,'legacy handler reports generic database error while the guard rejects admission');
  assert.deepEqual(f.rows.get(child),before,'rejected membership does not mutate the child state');assert.equal(f.views.has(child+':'+ids[2]),false);
  const resumed=await f.joinChild(ids[1],child);assert.equal(resumed.status,200);assert.equal(resumed.body.view.players.length,2);
});
test('leaving a playing member atomically revokes the child but leaving a late guest preserves it',async()=>{
  const f=fixture();await ready(f);const launch=await f.call(ids[0],'command',{type:'launch',game:'uno'}),child=launch.body.view.current.code;
  await f.call(ids[2],'join');await f.call(ids[2],'leave');assert.equal(f.rows.get(code).state.current.code,child);assert(Date.parse(f.rows.get(child).expires_at)>1000);
  assert.equal((await f.call(ids[0],'leave')).status,200);assert.equal(f.rows.get(code).state.current,null);assert.equal(f.rows.get(code).state.leaderId,ids[1]);assert(Date.parse(f.rows.get(child).expires_at)<1000);
});
