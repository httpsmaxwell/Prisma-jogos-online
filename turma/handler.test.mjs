import test from 'node:test';
import assert from 'node:assert/strict';
import {handlePartyRequest} from '../supabase/functions/turma/handler.mjs';
import {handleMindRequest} from '../supabase/functions/the-mind/handler.mjs';
import {handleLudoRequest} from '../supabase/functions/ludo/handler.mjs';
import {handleSinucaRequest} from '../supabase/functions/sinuca/handler.mjs';
import {handleSignalRequest} from '../supabase/functions/sinal-duplo/handler.mjs';
import {handleNavalRequest} from '../supabase/functions/batalha-naval/handler.mjs';
import {handleUnoRequest} from '../supabase/functions/uno/handler.mjs';
import {createUno,restoreUno} from '../uno/game.mjs';
import fs from 'node:fs';
const ids=Array.from({length:4},(_,i)=>'10000000-0000-4000-8000-'+String(i+1).padStart(12,'0'));
const clone=value=>structuredClone(value),code='turma-abc1234';
const readMigration=name=>fs.readFileSync(new URL('../supabase/migrations/'+name,import.meta.url),'utf8').replace(/\r\n/g,'\n');
function fixture(){
  let time=1000,conflicts=0;const rows=new Map(),views=new Map(),receipts=new Set(),bindings=new Map();let commitCount=0,roomConflicts=0;
  const json=(value,status=200)=>new Response(JSON.stringify(value),{status,headers:{'Content-Type':'application/json'}});
  const fetcher=async(input,options={})=>{
    const url=new URL(input),body=options.body?JSON.parse(options.body):null,equal=key=>url.searchParams.get(key)?.replace(/^eq\./,'');
    if(url.pathname==='/auth/v1/user'){const id=options.headers.Authorization.slice(7);return ids.includes(id)?json({id}):json({},401);}
    if(url.pathname==='/rest/v1/prisma_rooms'){const row=rows.get(equal('code'));return json(row?[clone(row)]:[]);}
    if(url.pathname==='/rest/v1/prisma_room_views'){const v=views.get(equal('room_code')+':'+equal('user_id'));return json(v?[clone(v)]:[]);}
    if(url.pathname==='/rest/v1/prisma_room_requests')return json(receipts.has(equal('request_id')+':'+equal('user_id'))?[{request_id:equal('request_id')}]:[]);
    if(url.pathname==='/rest/v1/rpc/prisma_heartbeat_room')return json('refresh');
    if(url.pathname==='/rest/v1/rpc/prisma_commit_room'){
      const allowed=bindings.get(body.p_code);
      // Simula os dois guards privados antes de qualquer gravação da transação.
      if(allowed&&(body.p_state.players.some(p=>!allowed.includes(p.id))||body.p_views.some(p=>!allowed.includes(p.user_id))))return json({message:'Você não participa desta partida da turma.'},403);
      const current=rows.get(body.p_code);if((current?.version??-1)!==body.p_expected){roomConflicts++;return json('conflict');}
      const version=(current?.version??0)+1;
      rows.set(body.p_code,{code:body.p_code,game:body.p_game,expires_at:new Date(time+90000).toISOString(),...current,version,state:clone(body.p_state),last_seen:clone(body.p_seen)});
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
  async function naval(actor,child,action,command=null){
    const request=new Request('https://local/functions/v1/batalha-naval',{method:'POST',headers:{Authorization:'Bearer '+actor},body:JSON.stringify({action,code:child,command,requestId:crypto.randomUUID()})});
    const response=await handleNavalRequest(request,{url:'https://mock.local',serviceKey:'sb_secret_test',fetch:fetcher,now:()=>time});
    return {status:response.status,body:await response.json()};
  }
  return {call,joinChild,naval,fetcher,rows,views,bindings,get roomConflicts(){return roomConflicts;},advance:ms=>time+=ms,conflict:()=>conflicts++,get commits(){return commitCount;}};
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

test('the same invitation reaches Sinal Duplo and adds a late arrival on the next launch',async()=>{
  const f=fixture();await ready(f);
  assert.equal((await f.call(ids[2],'join')).status,200);
  const launched=await f.call(ids[0],'command',{type:'launch',game:'sinal-duplo',config:{mode:'triple',density:4,seconds:20}});
  assert.equal(launched.status,200);
  const child=launched.body.view.current.code;
  assert.equal(launched.body.view.code,code);
  assert.match(child,/^sinal-[a-z0-9]{7}$/);
  assert.deepEqual(f.bindings.get(child),ids.slice(0,3));
  const childView=f.views.get(child+':'+ids[1]).view;
  assert.equal(childView.phase,'lobby');assert.equal(childView.config.density,4);assert.equal(childView.config.seconds,20);
  assert.equal(childView.config.mode,'triple');
  const late=await f.call(ids[3],'join');
  assert.equal(late.body.view.code,code);assert(!late.body.view.current.participants.includes(ids[3]));
  assert(!f.views.has(child+':'+ids[3]));
  async function signal(actor,action,command=null){
    const request=new Request('https://local/functions/v1/sinal-duplo',{method:'POST',headers:{Authorization:'Bearer '+actor},body:JSON.stringify({action,code:child,name:'Pessoa '+ids.indexOf(actor),command,requestId:crypto.randomUUID()})});
    const response=await handleSignalRequest(request,{url:'https://mock.local',serviceKey:'sb_secret_test',fetch:f.fetcher,now:()=>1000});
    return {status:response.status,body:await response.json()};
  }
  assert.equal((await signal(ids[3],'join')).status,409,'the child invite cannot bypass the party membership');
  const started=await signal(ids[0],'command',{type:'start',revision:childView.revision});
  assert.equal(started.status,200);
  const {revision,matchId,roundId,reference,extraReferences,response}=started.body.view;
  const selection=response.filter(symbol=>[reference,...extraReferences].every(row=>row.includes(symbol)));
  assert.equal(selection.length,1);
  const submitted=await Promise.all(ids.slice(0,3).map(id=>signal(id,'command',{type:'submit',revision,matchId,roundId,selection})));
  assert(submitted.every(result=>result.status===200));
  assert(f.roomConflicts>0,'overlapping valid responses are retried after a version conflict');
  const revealed=f.views.get(child+':'+ids[1]).view;
  assert.equal(revealed.phase,'reveal');assert.deepEqual(revealed.scores,[1,1,1]);
  assert.equal((await f.call(ids[0],'command',{type:'return'})).status,200);
  assert(Date.parse(f.rows.get(child).expires_at)<1000);
  const next=await f.call(ids[0],'command',{type:'launch',game:'sinal-duplo',config:{mode:'flow',density:6,seconds:10}});
  assert.equal(next.status,200);assert.equal(next.body.view.code,code);
  assert.notEqual(next.body.view.current.code,child);
  assert.deepEqual(f.bindings.get(next.body.view.current.code),ids);
  assert.equal(f.views.get(next.body.view.current.code+':'+ids[3]).view.config.seconds,60);
  assert.equal(f.views.get(next.body.view.current.code+':'+ids[3]).view.config.mode,'flow');
});

test('Sinal Duplo migration only broadens the current atomic party allowlist',()=>{
  const previous=readMigration('202612200002_sinuca_party.sql');
  const sql=readMigration('202612290001_sinal_duplo_party.sql');
  assert.match(sql,/'sinal-duplo'/);
  assert.equal(sql.replace(/^--.*\n/,'').replace("'sinuca','sinal-duplo'","'sinuca'"),previous.replace(/^--.*\n/,''));
});

test('the same party switches into Ludo Quick and Classic using the existing Ludo service',async()=>{
  const f=fixture();await ready(f);
  const first=await f.call(ids[0],'command',{type:'launch',game:'uno'});
  assert.equal(first.status,200);
  const firstCode=first.body.view.current.code;
  assert.equal((await f.call(ids[0],'command',{type:'return'})).status,200);
  assert(Date.parse(f.rows.get(firstCode).expires_at)<1000);
  let lastCode=firstCode;
  for(const mode of ['quick','classic']){
    const launch=await f.call(ids[0],'command',{type:'launch',game:'ludo',config:{mode,capacity:4}});
    assert.equal(launch.status,200);
    const party=launch.body.view;
    const {code:childCode}=party.current;
    assert.equal(party.code,code);
    assert.notEqual(childCode,lastCode);
    assert.equal(party.current.mode,mode);
    assert.deepEqual(party.current.participants,ids.slice(0,2));
    assert.deepEqual(f.bindings.get(childCode),ids.slice(0,2));

    async function ludo(actor,action,command){
      const response=await handleLudoRequest(new Request('https://local/functions/v1/ludo',{
        method:'POST',headers:{Authorization:'Bearer '+actor},
        body:JSON.stringify({action,code:childCode,command,requestId:crypto.randomUUID()}),
      }),{url:'https://mock.local',serviceKey:'sb_secret_test',fetch:f.fetcher,now:()=>1000});
      return {status:response.status,body:await response.json()};
    }
    const player=await ludo(ids[0],'join');
    const guest=await ludo(ids[1],'join');
    assert.equal(player.status,200);
    assert.equal(guest.status,200);
    assert.equal(player.body.view.capacity,2);
    assert.equal(player.body.view.phase,'game');
    assert.equal(player.body.view.match.mode,mode);
    assert.deepEqual(guest.body.view.match,player.body.view.match);
    assert.equal((await ludo(ids[2],'join')).status,409);
    const {revision,matchId}=player.body.view;
    const rolled=await ludo(ids[0],'command',{type:'roll',revision,round:matchId});
    assert.equal(rolled.status,200);
    const resumed=await ludo(ids[1],'sync');
    assert.deepEqual(resumed.body.view.match,rolled.body.view.match);
    assert.equal((await f.call(ids[0],'command',{type:'return'})).body.view.code,code);
    assert.equal((await ludo(ids[1],'sync')).status,410);
    lastCode=childCode;
  }
});

test('the Ludo migration extends only the atomic party allowlist',()=>{
  const previous=readMigration('202612130001_the_mind_party.sql');
  const sql=readMigration('202612200001_ludo_party.sql');
  assert.notEqual(sql,previous);
  assert.equal(sql.replace(/^--.*\n/,'').replace("'the-mind','ludo'","'the-mind'"),previous.replace(/^--.*\n/,''));
});

test('a Turma troca do Ludo à Sinuca com quatro pessoas, sincroniza uma tacada e mantém o convite',async()=>{
  const f=fixture();await ready(f);
  for(const id of ids.slice(2))assert.equal((await f.call(id,'join')).status,200);
  const ludo=await f.call(ids[0],'command',{type:'launch',game:'ludo'});
  assert.equal(ludo.status,200);
  const previous=ludo.body.view.current.code;
  assert.equal((await f.call(ids[0],'command',{type:'return'})).status,200);
  const launched=await f.call(ids[0],'command',{type:'launch',game:'sinuca',config:{tableTheme:'the-rock'}});
  assert.equal(launched.status,200);
  const party=launched.body.view,child=party.current.code;
  assert.equal(party.code,code);
  assert.deepEqual(party.current.participants,ids);
  assert.deepEqual(f.bindings.get(child),ids);
  assert(Date.parse(f.rows.get(previous).expires_at)<1000);
  async function play(id,action,command){
    const response=await handleSinucaRequest(new Request('https://local/functions/v1/sinuca',{
      method:'POST',headers:{Authorization:'Bearer '+id},
      body:JSON.stringify({action,code:child,command,requestId:crypto.randomUUID()}),
    }),{url:'https://mock.local',serviceKey:'sb_secret_test',fetch:f.fetcher,now:()=>1000});
    return {status:response.status,body:await response.json()};
  }
  const initial=(await play(ids[0],'sync')).body.view;
  assert.equal(initial.match.tableTheme,'the-rock');
  for(const id of ids){
    const current=await play(id,'join');
    assert.equal(current.status,200);
    assert.equal(current.body.view.phase,'game');
    assert.equal(current.body.view.match.count,4);
    assert.equal(current.body.view.match.tableTheme,initial.match.tableTheme);
  }
  const readyView=(await play(ids[0],'sync')).body.view;
  const command={type:'shoot',angle:0,power:.82,spinX:.3,spinY:-.2,revision:readyView.revision,round:readyView.matchId};
  assert.equal((await play(ids[1],'command',command)).status,409);
  const shot=await play(ids[0],'command',command);
  assert.equal(shot.status,200);
  assert.equal(shot.body.view.match.shot,1);
  assert.equal(shot.body.view.match.lastShot.spinX,.3);
  assert.equal(shot.body.view.match.lastShot.spinY,-.2);
  const resumed=await play(ids[3],'join');
  assert.deepEqual(resumed.body.view.match,shot.body.view.match);
  const returned=await f.call(ids[0],'command',{type:'return'});
  assert.equal(returned.body.view.code,code);
  assert.equal(returned.body.view.current,null);
  assert.equal((await play(ids[2],'sync')).status,410);
});

test('a migração da Sinuca só amplia a lista de jogos da troca atômica',()=>{
  const previous=readMigration('202612200001_ludo_party.sql');
  const sql=readMigration('202612200002_sinuca_party.sql');
  assert.notEqual(sql,previous);
  assert.equal(sql.replace(/^--.*\n/,'').replace("'ludo','sinuca'","'ludo'"),previous.replace(/^--.*\n/,''));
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

test('a Turma aceita as duas confirmações Naval na mesma revisão e conserva o primeiro tiro na retomada',async()=>{
  const f=fixture();
  await ready(f);
  const opened=await f.call(ids[0],'command',{type:'launch',game:'batalha-naval'});
  assert.equal(opened.status,200);
  const child=opened.body.view.current.code;
  const initial=f.views.get(child+':'+ids[0]).view;
  const revision=initial.revision,round=initial.battleKey;
  const ships=[5,4,3,3,2].map((size,id)=>({id,cells:Array.from({length:size},(_,col)=>[id,col])}));
  const guestShips=ships.map(({id,cells})=>({id,cells:cells.map(([row,col])=>[row+5,col])}));
  const send=(id,command)=>f.naval(id,child,'command',command);
  const first={type:'fleet',confirm:true,ships,revision,round};
  const second={type:'fleet',confirm:true,ships:guestShips,revision,round};
  const invalid=await send(ids[1],{...second,round:'rodada-anterior'});
  assert.equal(invalid.status,409);
  const pair=await Promise.all([send(ids[0],first),send(ids[1],second)]);
  assert.deepEqual(pair.map(result=>result.status),[200,200]);
  assert.equal(f.roomConflicts,1,'as duas gravações concorrem pelo mesmo estado');
  for(const id of ids.slice(0,2)){
    const {view}=f.views.get(child+':'+id);
    assert.equal(view.phase,'game');
    assert.deepEqual(view.fleetReady,[true,true]);
    assert.equal(view.ownShips[1-view.seat].length,0);
  }
  const stale=await send(ids[0],{type:'fire',r:0,c:0,revision});
  assert.equal(stale.status,409);
  const current=f.views.get(child+':'+ids[0]).view.revision;
  const shot=await send(ids[0],{type:'fire',r:0,c:0,revision:current});
  assert.equal(shot.status,200);
  const resumed=await f.naval(ids[1],child,'join');
  assert.equal(resumed.body.view.last.seq,1);
  assert.equal(resumed.body.view.last.result,'miss');
  assert.equal((await f.call(ids[0],'command',{type:'return'})).status,200);
  const next=await f.call(ids[0],'command',{type:'launch',game:'connect-four'});
  assert.equal(next.body.view.current.game,'connect-four');
  assert.equal(next.body.view.code,code);
});

test('The Mind reúne quatro pessoas pelo convite da Turma, distribui mãos privadas e mantém o convite na troca',async()=>{
  const f=fixture();
  await ready(f);
  for(const id of ids.slice(2))assert.equal((await f.call(id,'join')).status,200);
  const launch=await f.call(ids[0],'command',{type:'launch',game:'the-mind'});
  assert.equal(launch.status,200);
  const child=launch.body.view.current.code;
  assert.deepEqual(launch.body.view.current.participants,ids);
  const play=async (actor,action,command=null)=>{
    const request=new Request('https://local/functions/v1/the-mind',{
      method:'POST',
      headers:{Authorization:'Bearer '+actor},
      body:JSON.stringify({action,code:child,command,requestId:crypto.randomUUID()}),
    });
    const response=await handleMindRequest(request,{
      url:'https://mock.local',serviceKey:'sb_secret_test',fetch:f.fetcher,now:()=>1000,
    });
    return {status:response.status,body:await response.json()};
  };
  const initial=f.views.get(child+':'+ids[0]).view;
  assert.equal(initial.phase,'lobby');
  assert.equal((await play(ids[1],'command',{type:'start',revision:initial.revision})).status,409);
  const started=await play(ids[0],'command',{type:'start',revision:initial.revision});
  assert.equal(started.status,200);
  const views=await Promise.all(ids.map(id=>play(id,'sync')));
  const hands=views.map(({body})=>body.view.hand);
  assert.equal(new Set(hands.flat()).size,8);
  for(const {status,body:{view}} of views){
    assert.equal(status,200);assert.deepEqual(view.cardCounts,[2,2,2,2]);
    assert(!Object.hasOwn(view,'hands'));
  }
  const card=Math.min(...hands.flat());
  const owner=hands.findIndex(hand=>hand.includes(card));
  const moved=await play(ids[owner],'command',{type:'play',card,round:1,revision:started.body.view.revision});
  assert.equal(moved.status,200);
  const resumed=await play(ids[3],'join');
  assert.equal(resumed.body.view.lastPlay.card,card);
  assert.equal((await f.call(ids[0],'command',{type:'return'})).status,200);
  const next=await f.call(ids[0],'command',{type:'launch',game:'uno'});
  assert.equal(next.status,200);
  assert.equal(next.body.view.code,code);
});

for(const size of [2,3,4])for(const mode of ['duel','blind'])for(const throughParty of [false,true]){
  test(`The Mind ${mode}, ${size} participantes, ${throughParty?'Turma':'convite direto'}`,async()=>{
    const f=fixture();
    const users=ids.slice(0,size);
    let child='mind-abc1234';
    const call=async(actor,action,command)=>{
      const request=new Request('https://local/functions/v1/the-mind',{
        method:'POST',
        headers:{Authorization:'Bearer '+actor},
        body:JSON.stringify({action,code:child,command,requestId:crypto.randomUUID()}),
      });
      const response=await handleMindRequest(request,{
        url:'https://mock.local',serviceKey:'sb_secret_test',fetch:f.fetcher,now:()=>1000,
      });
      return {status:response.status,body:await response.json()};
    };
    if(throughParty){
      await ready(f);
      for(const id of users.slice(2))assert.equal((await f.call(id,'join')).status,200);
      const opened=await f.call(users[0],'command',{type:'launch',game:'the-mind'});
      assert.equal(opened.status,200);
      child=opened.body.view.current.code;
    }else{
      assert.equal((await call(users[0],'create')).status,200);
      for(const user of users.slice(1))assert.equal((await call(user,'join')).status,200);
    }
    const view=id=>f.views.get(child+':'+id).view;
    const command=(id,type,extra={})=>call(id,'command',{type,round:view(id).round,revision:view(id).revision,...extra});
    assert.equal((await command(users[1],'start',{mode})).status,409);
    assert.equal((await command(users[0],'start',{mode})).status,200);
    for(const user of users){
      assert.equal(view(user).mode,mode);
      assert.deepEqual(view(user).cardCounts,users.map(id=>mode==='blind'&&id!==user?null:2));
      assert(!Object.hasOwn(view(user),'hands'));
    }
    for(let round=1;round<=6;round++){
      const cards=users.flatMap(id=>view(id).hand.map(card=>({id,card})));
      assert.equal(new Set(cards.map(item=>item.card)).size,cards.length);
      let order;
      if(mode==='blind')order=cards.sort((a,b)=>round%2?a.card-b.card:b.card-a.card);
      else{
        const odd=cards.filter(item=>item.card%2).sort((a,b)=>a.card-b.card);
        const even=cards.filter(item=>!(item.card%2)).sort((a,b)=>b.card-a.card);
        assert(odd.length&&even.length);
        order=[];
        while(odd.length||even.length){
          if(odd.length)order.push(odd.shift());
          if(even.length)order.push(even.shift());
        }
      }
      for(let i=0;i<order.length;i++){
        const {id,card}=order[i];
        const moved=await command(id,'play',{card});
        assert.equal(moved.status,200,JSON.stringify(moved.body));
        for(const user of users){
          const state=view(user);
          assert(!Object.hasOwn(state,'hands'));
          if(mode==='blind'&&i<order.length-1){
            assert.equal(state.lastPlay,null);
            assert.deepEqual(state.reveal,[]);
            assert.equal(state.blindCount,i+1);
          }
        }
        if(round===1&&i===0){
          const resumed=await call(users.at(-1),'join');
          assert.equal(resumed.status,200);
          assert.equal(resumed.body.view.matchId,view(users[0]).matchId);
        }
      }
      if(mode==='blind'){
        for(const user of users)assert.deepEqual(view(user).reveal,order.map(item=>item.card));
        if(round<6){
          assert.equal(view(users[0]).review,true);
          assert.equal((await command(users[1],'next')).status,409);
          assert.equal((await command(users[0],'next')).status,200);
        }
      }
    }
    for(const user of users){
      assert.equal(view(user).outcome,'win');assert.equal(view(user).mistakes,0);
    }
    if(throughParty){
      assert.equal((await f.call(users[0],'command',{type:'return'})).status,200);
      const next=await f.call(users[0],'command',{type:'launch',game:'uno'});
      assert.equal(next.status,200);assert.equal(next.body.view.code,code);
      assert.deepEqual(next.body.view.current.participants,users);
    }
  });
}

for(const size of [2,3,4])for(const throughParty of [false,true]){
  test(`The Mind ajuda e vidas, ${size} participantes, ${throughParty?'Turma':'convite direto'}`,async()=>{
    const f=fixture();
    const mode='classic';
    const users=ids.slice(0,size);
    let child='mind-abc1234';
    const call=async(actor,action,command)=>{
      const request=new Request('https://local/functions/v1/the-mind',{
        method:'POST',
        headers:{Authorization:'Bearer '+actor},
        body:JSON.stringify({action,code:child,command,requestId:crypto.randomUUID()}),
      });
      const response=await handleMindRequest(request,{
        url:'https://mock.local',serviceKey:'sb_secret_test',fetch:f.fetcher,now:()=>1000,
      });
      return {status:response.status,body:await response.json()};
    };
    if(throughParty){
      await ready(f);
      for(const id of users.slice(2))assert.equal((await f.call(id,'join')).status,200);
      const opened=await f.call(users[0],'command',{type:'launch',game:'the-mind'});
      assert.equal(opened.status,200);
      child=opened.body.view.current.code;
    }else{
      assert.equal((await call(users[0],'create')).status,200);
      for(const user of users.slice(1))assert.equal((await call(user,'join')).status,200);
    }
    const view=id=>f.views.get(child+':'+id).view;
    const command=(id,type,extra={})=>call(id,'command',{type,round:view(id).round,revision:view(id).revision,...extra});
    assert.equal((await command(users[1],'start',{mode})).status,409);
    assert.equal((await command(users[0],'start',{mode})).status,200);
    for(const user of users){
      assert.equal(view(user).mode,mode);
      assert.deepEqual(view(user).cardCounts,users.map(id=>mode==='blind'&&id!==user?null:2));
      assert(!Object.hasOwn(view(user),'hands'));
    }


    const original=users.flatMap(id=>view(id).hand.map(card=>({id,card}))).sort((a,b)=>a.card-b.card);
    const firstRevision=view(users[0]).revision;
    const matchId=view(users[0]).matchId;
    assert.equal((await command(users[0],'assist',{matchId:'old-match'})).status,409);
    assert.equal((await command(users[0],'assist',{matchId})).status,200);
    assert.equal((await command(users[0],'assist',{matchId})).status,409);
    const resumed=await call(users[0],'join');
    assert.deepEqual(resumed.body.view.assist.votes,[users[0]]);
    assert.deepEqual(resumed.body.view.assist.discarded,[]);
    for(const [index,id] of users.slice(1).entries()){
      assert.equal((await command(id,'assist',{matchId,revision:firstRevision})).status,200);
      if(index+2<size)assert.deepEqual(view(id).assist.discarded,[]);
    }
    const [lowest,...remaining]=original;
    for(const id of users){
      assert.deepEqual(view(id).assist.discarded,[lowest.card]);
      assert.deepEqual(view(id).hand,remaining.filter(item=>item.id===id).map(item=>item.card));
      assert.equal(view(id).lives,3);
    }
    assert.equal((await command(users[0],'assist',{matchId})).status,409);
    const wrong=remaining.pop();
    assert.equal((await command(wrong.id,'play',{card:wrong.card})).status,200);
    assert.equal(view(users[0]).lives,2);
    for(const move of remaining)assert.equal((await command(move.id,'play',{card:move.card})).status,200);
    assert.equal(view(users[0]).round,2);
    assert.deepEqual(view(users[0]).assist.discarded,[lowest.card]);
    for(const expected of [1,0]){
      const wrong=users.flatMap(id=>view(id).hand.map(card=>({id,card}))).sort((a,b)=>b.card-a.card)[0];
      assert.equal((await command(wrong.id,'play',{card:wrong.card})).status,200);
      assert.equal(view(users[0]).lives,expected);
    }
    assert.equal(view(users[0]).outcome,'loss');
    if(throughParty){
      const returned=await f.call(users[0],'command',{type:'return'});
      assert.equal(returned.status,200);
      assert.equal(returned.body.view.code,code);
      assert.equal(returned.body.view.players.length,size);
    }
  });
}
