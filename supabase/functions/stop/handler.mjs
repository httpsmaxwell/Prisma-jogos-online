import {handleRoomHeartbeat} from '../_shared/heartbeat.mjs';
// Fonte do serviço persistente. Compilada junto do motor pelo script de empacotamento.
export async function handleStopRequest(request, env) {
  const {url,serviceKey,createStop,restoreStop,fetch:fetcher=globalThis.fetch,now=Date.now}=env;
  const origin=request.headers.get('origin')||'';
  const allowed=!origin||origin==='https://prisma-io.netlify.app'||/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin);
  const cors={'Access-Control-Allow-Origin':allowed?(origin||'*'):'https://prisma-io.netlify.app','Access-Control-Allow-Headers':'authorization,apikey,content-type,x-client-info','Access-Control-Allow-Methods':'POST, GET, OPTIONS','Vary':'Origin','Cache-Control':'no-store'};
  const reply=(body,status=200)=>new Response(JSON.stringify(body),{status,headers:{...cors,'Content-Type':'application/json; charset=utf-8'}});
  if(!allowed)return reply({error:'Origem não autorizada.'},403);
  if(request.method==='OPTIONS')return new Response(null,{status:204,headers:cors});
  if(request.method==='GET')return reply({service:'stop',version:1,configured:Boolean(url&&serviceKey)});
  if(request.method!=='POST')return reply({error:'Método não permitido.'},405);
  if(!url||!serviceKey)return reply({error:'O servidor de salas ainda não foi configurado.'},503);
  const authorization=request.headers.get('authorization')||'';
  if(!/^Bearer [A-Za-z0-9._-]+$/.test(authorization)||authorization.length>6000)return reply({error:'Entre novamente para recuperar sua identificação.'},401);
  const serverHeaders={apikey:serviceKey,'Content-Type':'application/json'};if(!serviceKey.startsWith('sb_secret_'))serverHeaders.Authorization='Bearer '+serviceKey;
  async function api(route,{method='GET',body,auth=false}={}){
    const r=await fetcher(url+route,{method,headers:auth?{apikey:serviceKey,Authorization:authorization}:serverHeaders,body:body===undefined?undefined:JSON.stringify(body),signal:AbortSignal.timeout(10000)});
    const value=await r.json().catch(()=>null);
    if(!r.ok){if(['Limite de salas ativas atingido.','Muitas ações. Aguarde um momento.'].includes(value?.message))throw {status:429,message:value.message};if(auth)throw {status:401,message:'Sua identificação expirou. Tente reconectar.'};throw {status:503,message:'Não foi possível acessar o banco de salas. Tente novamente.'};}
    return value;
  }
  const validId=value=>typeof value==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(value);
  try {
    const user=await api('/auth/v1/user',{auth:true});
    if(!validId(user?.id))return reply({error:'Identificação inválida.'},401);
    const text=await request.text();if(text.length>16000)return reply({error:'Ação muito grande.'},413);
    let input;try{input=JSON.parse(text);}catch{return reply({error:'Ação inválida.'},400);}
    if(!['create','join','sync','command','leave','away'].includes(input?.action)||!/^stop-[a-z0-9]{7}$/.test(input.code||''))return reply({error:'Confira o código da sala.'},400);
    if(input.action!=='sync'&&!validId(input.requestId))return reply({error:'Identificador da ação inválido.'},400);
    const code=input.code,actor=user.id,name=String(input.name||'Jogador').trim().slice(0,20)||'Jogador';
    const roomRoute='/rest/v1/prisma_rooms?code=eq.'+code+'&select=*';
    const responseView=async()=>{const rows=await api('/rest/v1/prisma_room_views?room_code=eq.'+code+'&user_id=eq.'+actor+'&select=version,view');if(!rows?.[0])throw {status:403,message:'Sua participação nesta sala não foi encontrada.'};return reply({code,...rows[0]});};
    const heartbeat=input.resetReady===true?null:await handleRoomHeartbeat({action:input.action,code,actor,game:"stop",api,reply,responseView});
    if(heartbeat)return heartbeat;
    for(let retry=0;retry<5;retry++){
      const time=now(),rows=await api(roomRoute),row=rows?.[0];
      if(row&&new Date(row.expires_at).getTime()<=time)return reply({error:'Esta sala expirou após ficar inativa. Crie outra sala.'},410);
      if(input.action==='create'&&row){
        const receipts=await api('/rest/v1/prisma_room_requests?room_code=eq.'+code+'&request_id=eq.'+input.requestId+'&user_id=eq.'+actor+'&select=request_id');
        if(receipts?.length)return responseView();
        return reply({error:'Esse código já está em uso. Tente criar outra sala.'},409);
      }
      if(input.action!=='create'&&!row)return reply({error:'Sala não encontrada. Confira o código ou peça um novo convite.'},404);
      if(row&&input.action!=='sync'&&input.action!=='create'){const receipts=await api('/rest/v1/prisma_room_requests?room_code=eq.'+code+'&request_id=eq.'+input.requestId+'&user_id=eq.'+actor+'&select=request_id');if(receipts?.length)return responseView();}
      let engine=input.action==='create'?createStop({leader:{id:actor,name},now:time}):restoreStop(row.state);
      let state=engine.checkpoint(),self=state.players.find(p=>p.id===actor),seen={...(row?.last_seen||{})};
      if(!['create','join'].includes(input.action)&&(!self||self.left))return reply({error:'Você não participa desta partida. Entre pelo convite novamente.'},403);
      if(input.action==='away'&&state.phase!=='lobby')return responseView();
      if(row&&row.game!=='stop')return reply({error:'A sala pertence a outro jogo.'},400);
      if(input.action==='join'&&!self){const result=engine.dispatch(actor,{type:'join',name},time);if(!result.ok)return reply({error:result.error},409);}
      // Presença transitória não reinicia a palavra nem os rascunhos. O banco é a autoridade.
      state=engine.checkpoint();
      if(!['leave','away'].includes(input.action)){seen[actor]=time;const me=state.players.find(p=>p.id===actor);if(me){me.online=true;if(state.phase==='lobby'&&(input.action==='join'||input.resetReady===true))me.ready=false;}}
      if(input.action==='away'){const me=state.players.find(p=>p.id===actor);me.ready=false;}
      for(const p of state.players){if(p.id===actor)continue;const last=Number(seen[p.id]);if(Number.isFinite(last)&&time-last>45000){p.online=false;p.ready=false;}}
      const owner=state.players.find(p=>p.id===state.leaderId);
      if(!owner?.online){const next=state.players.find(p=>p.online);if(next)state.leaderId=next.id;}
      engine=restoreStop(state);engine.tick(time);
      if(input.action==='command'){
        const source=input.command;
        const fields={ready:['ready'],remove:['playerId'],configure:['config'],start:[],spin:['drawId'],begin:['drawId'],draft:['revision','answers','salt'],stop:[],outing:['eventId','at'],dispute:['playerId','categoryId'],vote:['playerId','categoryId','valid'],'finish-review':[],next:[],rematch:[]};
        if(!source||!Object.hasOwn(fields,source.type))return reply({error:'Ação não permitida.'},400);
        const command={type:source.type};
        for(const key of ['matchId','roundId','round',...fields[source.type]])if(Object.hasOwn(source,key))command[key]=source[key];
        
        if(!['ready','remove','configure','start','rematch'].includes(command.type)){const current=engine.view(actor,time);if(command.matchId!==current.matchId||command.roundId!==current.roundId)return reply({error:'A rodada mudou. Aguarde a atualização da sala.'},409);}
        if(command.type==='draft'&&(!command.answers||typeof command.answers!=='object'||Array.isArray(command.answers)||Object.keys(command.answers).length>60||Object.values(command.answers).some(v=>typeof v!=='string'||v.length>300)))return reply({error:'Respostas inválidas.'},400);
        const result=engine.dispatch(actor,command,time);
        if(!result.ok)return reply({error:result.error},409);
        if(command.type==='remove')delete seen[command.playerId];
      }else if(input.action==='leave'){
        engine.dispatch(actor,{type:'leave'},time);delete seen[actor];
        const old=engine.checkpoint(),leader=old.players.find(p=>p.id===old.leaderId);
        if(leader?.left){const next=old.players.find(p=>p.online&&!p.left);if(next)engine.migrateLeader(next.id,time);}
      }
      state=engine.checkpoint();
      const previousPlayers=row?.state?.players||[];const removed=previousPlayers.filter(p=>!state.players.some(current=>current.id===p.id));
      const views=[...state.players,...removed.map(p=>({...p,left:true}))].map(p=>({user_id:p.id,view:p.left?{removed:true,players:[],phase:state.phase,version:state.version,now:time}:engine.view(p.id,time)}));
      const outcome=await api('/rest/v1/rpc/prisma_commit_room',{method:'POST',body:{p_code:code,p_expected:row?.version??-1,p_game:'stop',p_actor:actor,p_state:state,p_seen:seen,p_views:views,p_request:input.action==='sync'?null:input.requestId}});
      if(outcome==='conflict')continue;
      if(outcome==='missing')return reply({error:'A sala expirou ou foi encerrada.'},410);
      if(outcome==='duplicate')return responseView();
      if(outcome!=='applied')throw Error('Falha ao gravar sala.');
      return responseView();
    }
    return reply({error:'A mesa recebeu ações ao mesmo tempo. Tente novamente.'},409);
  } catch(error){return reply({error:error?.message&&error?.status?error.message:'Não foi possível sincronizar a sala. Tente reconectar.'},error?.status||503);}
}
