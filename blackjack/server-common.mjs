import {handleRoomHeartbeat} from '../supabase/functions/_shared/heartbeat.mjs';
import {withDuelPause} from '../supabase/functions/_shared/duel-pause.mjs';
// Fonte do serviço persistente. Compilada junto do motor pelo script de empacotamento.
export async function handlePersistentRequest(request, env, adapter, {includeServerClock = false} = {}) {
  const {create:createEngine,restore:restoreEngine}=persistentEngine(adapter);
  const {url,serviceKey,fetch:fetcher=globalThis.fetch,now=Date.now}=env;
  const receivedAt=includeServerClock?now():null;
  const origin=request.headers.get('origin')||'';
  const allowed=!origin||origin==='https://prisma-io.netlify.app'||/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin);
  const cors={'Access-Control-Allow-Origin':allowed?(origin||'*'):'https://prisma-io.netlify.app','Access-Control-Allow-Headers':'authorization,apikey,content-type,x-client-info','Access-Control-Allow-Methods':'POST, GET, OPTIONS','Vary':'Origin','Cache-Control':'no-store'};
  const reply=(body,status=200)=>new Response(JSON.stringify(body),{status,headers:{...cors,'Content-Type':'application/json; charset=utf-8'}});
  if(!allowed)return reply({error:'Origem não autorizada.'},403);
  if(request.method==='OPTIONS')return new Response(null,{status:204,headers:cors});
  if(request.method==='GET')return reply({service:adapter.game,version:1,configured:Boolean(url&&serviceKey)});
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
    if(!['create','join','sync','command','leave','away'].includes(input?.action)||!new RegExp('^'+adapter.prefix+'-[a-z0-9]{7}$').test(input.code||''))return reply({error:'Confira o código da sala.'},400);
    if(input.action!=='sync'&&!validId(input.requestId))return reply({error:'Identificador da ação inválido.'},400);
    const code=input.code,actor=user.id,name=String(input.name||'Jogador').trim().slice(0,20)||'Jogador';
    const roomRoute='/rest/v1/prisma_rooms?code=eq.'+code+'&select=*';
    const responseView=async()=>{
      const rows=await api('/rest/v1/prisma_room_views?room_code=eq.'+code+'&user_id=eq.'+actor+'&select=version,view');
      if(!rows?.[0])throw {status:403,message:'Sua participação nesta sala não foi encontrada.'};
      const packet={code,...rows[0]};
      if(includeServerClock)packet.serverClock={receivedAt,sentAt:now()};
      return reply(packet);
    };
    const heartbeat=await handleRoomHeartbeat({action:input.action,code,actor,game:adapter.game,api,reply,responseView});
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
      if(row&&row.game!==adapter.game)return reply({error:'Este convite pertence a outro jogo.'},400);
      let engine=input.action==='create'?createEngine({leader:{id:actor,name},now:time,config:input.config}):restoreEngine(row.state);
      engine=withDuelPause(engine,{restore:restoreEngine,saved:row?.state?.duelPause,seen:row?.last_seen,actor,action:input.action,now:time,...(adapter.maxPlayers?{maxParticipants:adapter.maxPlayers}: {}),participantsFor:adapter.pauseParticipants,deadlineFor:adapter.actionDeadline});
      let state=engine.checkpoint(),self=state.players.find(p=>p.id===actor),seen={...(row?.last_seen||{})};
      if(!['create','join'].includes(input.action)&&(!self||self.left))return reply({error:'Você não participa desta partida. Entre pelo convite novamente.'},403);
      if(input.action==='join'){
        const result=engine.dispatch(actor,{type:'join',name},time);
        if(!result.ok)return reply({error:result.error},409);
      }
      if(input.action!=='leave'){
        seen[actor]=time;
        engine.dispatch(actor,{type:'presence',online:true},time);
      }
      // A ausência é calculada no servidor; não depende de um processo no anfitrião.
      for(const p of engine.checkpoint().players){
        if(p.left||p.id===actor)continue;
        const last=Number(seen[p.id]);
        if(Number.isFinite(last)&&time-last>45000)engine.dispatch(p.id,{type:'presence',online:false},last+45000);
      }
      state=engine.checkpoint();
      const owner=state.players.find(p=>p.id===state.leaderId);
      if(!owner||owner.left||!owner.online){const next=state.players.find(p=>p.online&&!p.left);if(next)engine.migrateLeader(next.id,time);}
      if(input.action==='command'){
        const source=input.command;
        const fields={'finish-wait':[],...adapter.fields,message:['message']};
        if(!source||!Object.hasOwn(fields,source.type))return reply({error:'Ação não permitida.'},400);
        const command={type:source.type};
        for(const key of ['revision','round',...fields[source.type]])if(Object.hasOwn(source,key))command[key]=source[key];

        const result=engine.dispatch(actor,command,time);
        if(!result.ok)return reply({error:result.error},409);
      }else if(input.action==='leave'){
        engine.dispatch(actor,{type:'leave'},time);delete seen[actor];
        const old=engine.checkpoint(),leader=old.players.find(p=>p.id===old.leaderId);
        if(leader?.left){const next=old.players.find(p=>p.online&&!p.left);if(next)engine.migrateLeader(next.id,time);}
      }
      engine.tick(time);
      state=engine.checkpoint();
      const viewPlayers=adapter.maxPlayers?[...state.players,...(row?.state?.players||[]).filter(old=>!state.players.some(player=>player.id===old.id)).map(old=>({...old,left:true}))]:state.players;
      const views=viewPlayers.map(p=>({user_id:p.id,view:p.left?{removed:true,players:[],phase:state.phase,version:state.version,now:time,pause:engine.view(p.id,time)?.pause}:engine.view(p.id,time)}));
      const outcome=await api('/rest/v1/rpc/prisma_commit_room',{method:'POST',body:{p_code:code,p_expected:row?.version??-1,p_game:adapter.game,p_actor:actor,p_state:state,p_seen:seen,p_views:views,p_request:input.action==='sync'?null:input.requestId}});
      if(outcome==='conflict')continue;
      if(outcome==='missing')return reply({error:'A sala expirou ou foi encerrada.'},410);
      if(outcome==='duplicate')return responseView();
      if(outcome!=='applied')throw Error('Falha ao gravar sala.');
      return responseView();
    }
    return reply({error:'A mesa recebeu ações ao mesmo tempo. Tente novamente.'},409);
  } catch(error){return reply({error:error?.message&&error?.status?error.message:'Não foi possível sincronizar a sala. Tente reconectar.'},error?.status||503);}
}
export function persistentEngine(adapter){
  const run=initial=>{
    let state=structuredClone(initial);
    const self=id=>state.players.find(p=>p.id===id);
    const seat=id=>state.players.findIndex(p=>p.id===id);
    const tick=time=>{if(adapter.tick?.(state,time))state.revision++;};
    return {
      checkpoint:()=>structuredClone(state),tick,
      migrateLeader(id){if(self(id)&&!self(id).left)state.leaderId=id;},
      dispatch(actor,command,time){
        try{
          const p=self(actor),index=seat(actor);tick(time);
          if(command.type==='join'){
            if(p){if(p.left)throw Error('Sua participação foi encerrada. Peça uma nova sala.');p.online=true;p.name=String(command.name||p.name).slice(0,20);return {ok:true};}
            const maxPlayers=adapter.capacity?.(state)??adapter.maxPlayers??2;
            const seated=adapter.maxPlayers?state.players.filter(player=>!player.left):state.players;
            if(seated.length>=maxPlayers||state.phase!=='lobby')throw Error(adapter.maxPlayers?'A sala está cheia ou a partida já começou.':'Esta sala já tem dois jogadores.');
            const previousPlayers=state.players;
            state.players=seated.slice();
            state.players.push({id:actor,name:String(command.name||'Jogador').slice(0,20),online:true,left:false});
            adapter.join(state,time,previousPlayers);state.revision++;return {ok:true};
          }
          if(!p||p.left)throw Error('Você não participa desta partida.');
          if(command.type==='presence'){p.online=Boolean(command.online);return {ok:true};}
          if(command.type==='leave'){
            p.left=true;p.online=false;
            if((!adapter.maxPlayers&&state.phase==='lobby')||state.players.every(player=>player.left))state.phase='closed';
            if(adapter.onLeave?.(state,index,time)===true)state.revision++;
            return {ok:true};
          }
          if(command.type==='message'){
            const source=command.message;
            if(!source||typeof source!=='object')throw Error('Mensagem inválida.');
            const types=['prisma-emoji','prisma-rematch-ready','prisma-party-offer','prisma-party-cancel','prisma-party-accept','prisma-party-go','prisma-party-ack','prisma-party-start','prisma-party-busy','prisma-party-left'];
            if(!types.includes(source.type)||JSON.stringify(source).length>1200)throw Error('Mensagem não permitida.');
            const message={type:source.type};for(const k of ['round','emoji','protocol','id','target','code','at'])if(['string','number'].includes(typeof source[k]))message[k]=source[k];
            message.from=p.name;
            if(source.type==='prisma-rematch-ready'){
              if(!adapter.over(state)||String(source.round)!==String(adapter.round(state)))throw Error('A rodada ainda não terminou.');
              state.ready??=[];if(!state.ready.includes(actor))state.ready.push(actor);
            }
            state.events.push({id:crypto.randomUUID(),actor,at:time,message});state.events=state.events.slice(-12);return {ok:true};
          }
          if(command.revision!==state.revision&&!adapter.acceptPreviousRevision?.(state,index,command))throw Error('A partida foi atualizada. Aguarde a sincronização e tente novamente.');
          if(command.type==='rematch'){
            const participants=adapter.rematchPlayers?.(state)??state.players;
            if(participants.length<2||!adapter.over(state)||!participants.every(x=>!x.left&&(state.ready||[]).includes(x.id)))throw Error('Aguarde a confirmação da revanche.');
            state.ready=[];
          }
          adapter.command(state,index,command,time);state.revision++;return {ok:true};
        }catch(error){return {ok:false,error:error.message||'Jogada inválida.'};}
      },
      view(id,time){const index=seat(id);if(index<0)return null;return {...adapter.view(state,index,time),seat:index,revision:state.revision,phase:state.phase,leaderId:state.leaderId,players:state.players.map(p=>({...p})),events:state.events,ready:state.ready||[]};}
    };
  };
  return {create:({leader,now,config})=>run({players:[{...leader,online:true,left:false}],leaderId:leader.id,phase:'lobby',revision:0,events:[],ready:[],data:adapter.create(config,now)}),restore:run};
}
