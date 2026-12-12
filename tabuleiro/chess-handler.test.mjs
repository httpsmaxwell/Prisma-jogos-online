import test from 'node:test';
import assert from 'node:assert/strict';
import {handleXadrezRequest} from '../supabase/functions/xadrez/handler.mjs';

test('serviço salva configuração e confirma timeout pelo sync sem depender de lance',async()=>{
  const ids=['10000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000002'];
  let time=1000,row=null;const views=new Map(),receipts=new Set(),code='xadrez-abc1234';
  const json=value=>new Response(JSON.stringify(value),{status:200});
  const fetcher=async(input,options={})=>{
    const url=new URL(input),body=options.body?JSON.parse(options.body):null,eq=key=>url.searchParams.get(key)?.slice(3);
    if(url.pathname==='/auth/v1/user')return json({id:options.headers.Authorization.slice(7)});
    if(url.pathname==='/rest/v1/prisma_rooms')return json(row?[structuredClone(row)]:[]);
    if(url.pathname==='/rest/v1/prisma_room_requests')return json(receipts.has(eq('request_id'))?[{}]:[]);
    if(url.pathname==='/rest/v1/prisma_room_views')return json(views.has(eq('user_id'))?[structuredClone(views.get(eq('user_id')))]:[]);
    if(url.pathname==='/rest/v1/rpc/prisma_commit_room'){
      assert.equal(body.p_expected,row?.version??-1);const version=(row?.version??0)+1;
      row={version,state:structuredClone(body.p_state),last_seen:structuredClone(body.p_seen),expires_at:new Date(time+90000).toISOString()};
      for(const v of body.p_views)views.set(v.user_id,{version,view:structuredClone(v.view)});
      if(body.p_request)receipts.add(body.p_request);return json('applied');
    }
    throw Error('Rota inesperada '+url.pathname);
  };
  async function call(actor,action,extra={}){
    const response=await handleXadrezRequest(new Request('https://local/functions/v1/xadrez',{method:'POST',headers:{Authorization:'Bearer '+actor,Origin:'http://localhost:8765'},body:JSON.stringify({code,action,name:'Pessoa',requestId:crypto.randomUUID(),...extra})}),{url:'https://mock.local',serviceKey:'sb_secret_test',fetch:fetcher,now:()=>time});
    assert.equal(response.status,200);return (await response.json()).view;
  }
  const created=await call(ids[0],'create',{timeControl:{minutes:5,increment:2}});assert.deepEqual(created.timeControl,{minutes:5,increment:2});
  const joined=await call(ids[1],'join');assert.equal(joined.position.clock.startedAt,1000);
  // Mantém contatos saudáveis: ambos presenciam o prazo, sem desconexão simulada.
  for(time=21000;time<301000;time+=20000){await call(ids[0],'sync');await call(ids[1],'sync');}
  time=301000;let result=await call(ids[0],'sync');assert.equal(result.phase,'playing');
  result=await call(ids[1],'sync');assert.equal(result.phase,'finished');assert.equal(result.position.result,-1);assert.equal(result.position.endReason,'timeout');
  assert.equal(row.state.moves.length,0);assert.deepEqual(row.state.score,[0,1]);
});
