import {createParty,restoreParty} from '../../../turma/game.mjs';
import {createPartyChild} from '../../../turma/child-game.mjs';
export async function handlePartyRequest(request,env){
  const {url,serviceKey,fetch:fetcher=globalThis.fetch,now=Date.now}=env;
  const origin=request.headers.get('origin')||'',allowed=!origin||origin==='https://prisma-io.netlify.app'||/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin);
  const headers={'Access-Control-Allow-Origin':allowed?(origin||'*'):'https://prisma-io.netlify.app','Access-Control-Allow-Headers':'authorization,apikey,content-type,x-client-info','Access-Control-Allow-Methods':'GET, POST, OPTIONS','Vary':'Origin','Cache-Control':'no-store','Content-Type':'application/json; charset=utf-8'};
  const reply=(body,status=200)=>new Response(JSON.stringify(body),{status,headers});
  if(!allowed)return reply({error:'Origem não autorizada.'},403);
  if(request.method==='OPTIONS')return new Response(null,{status:204,headers});
  if(request.method==='GET')return reply({service:'turma',version:1,configured:Boolean(url&&serviceKey)});
  if(request.method!=='POST')return reply({error:'Método não permitido.'},405);
  if(!url||!serviceKey)return reply({error:'O servidor da turma ainda não foi configurado.'},503);
  const authorization=request.headers.get('authorization')||'';
  if(!/^Bearer [A-Za-z0-9._-]+$/.test(authorization)||authorization.length>6000)return reply({error:'Entre novamente para recuperar sua identificação.'},401);
  const serverHeaders={apikey:serviceKey,'Content-Type':'application/json'};if(!serviceKey.startsWith('sb_secret_'))serverHeaders.Authorization='Bearer '+serviceKey;
  async function api(route,{method='GET',body,auth=false}={}){
    const response=await fetcher(url+route,{method,headers:auth?{apikey:serviceKey,Authorization:authorization}:serverHeaders,body:body===undefined?undefined:JSON.stringify(body),signal:AbortSignal.timeout(10000)});
    const result=await response.json().catch(()=>null);
    if(!response.ok){if(result?.message==='Limite de salas ativas atingido.'||result?.message==='Muitas ações. Aguarde um momento.')throw {status:429,message:result.message};throw {status:auth?401:503,message:auth?'Sua identificação expirou. Tente novamente.':'Não foi possível sincronizar a turma. Tente novamente.'};}
    return result;
  }
  const validId=value=>typeof value==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(value);
  try{
    const user=await api('/auth/v1/user',{auth:true});if(!validId(user?.id))return reply({error:'Identificação inválida.'},401);
    const text=await request.text();if(text.length>16000)return reply({error:'Ação muito grande.'},413);
    let input;try{input=JSON.parse(text);}catch{return reply({error:'Ação inválida.'},400);}
    if(!['create','join','sync','leave','command'].includes(input?.action)||!/^turma-[a-z0-9]{7}$/.test(input.code||''))return reply({error:'Confira o código da turma.'},400);
    if(input.action!=='sync'&&!validId(input.requestId))return reply({error:'Identificador da ação inválido.'},400);
    const actor=user.id,code=input.code,name=String(input.name||'Jogador').trim().slice(0,20)||'Jogador';
    const route='/rest/v1/prisma_rooms?code=eq.'+code+'&select=*';
    const responseView=async()=>{const rows=await api('/rest/v1/prisma_room_views?room_code=eq.'+code+'&user_id=eq.'+actor+'&select=version,view');if(!rows?.[0])return reply({error:'Sua participação na turma não foi encontrada.'},403);return reply({code,...rows[0]});};
    for(let retry=0;retry<5;retry++){
      const time=now(),row=(await api(route))?.[0];
      if(row&&row.game!=='turma')return reply({error:'Este código pertence a outra sala.'},400);
      if(row&&Date.parse(row.expires_at)<=time)return reply({error:'Esta sala da turma expirou após ficar vazia.'},410);
      if(input.action!=='create'&&!row)return reply({error:'Sala da turma não encontrada. Peça um novo convite.'},404);
      if(row&&input.action!=='sync'){
        const receipts=await api('/rest/v1/prisma_room_requests?room_code=eq.'+code+'&request_id=eq.'+input.requestId+'&user_id=eq.'+actor+'&select=request_id');
        if(receipts?.length)return responseView();
      }
      if(input.action==='create'&&row)return reply({error:'Este código já está em uso. Tente criar outra turma.'},409);
      let engine=input.action==='create'?createParty({leader:{id:actor,name},now:time}):restoreParty(row.state),state=engine.checkpoint();
      const self=state.players.find(p=>p.id===actor),seen={...(row?.last_seen||{})};
      if(!['create','join'].includes(input.action)&&(!self||self.left))return reply({error:'Você não participa desta turma.'},403);
      if(input.action==='join'){const joined=engine.dispatch(actor,{type:'join',name},time);if(!joined.ok)return reply({error:joined.error},409);}
      if(input.action!=='leave'){seen[actor]=time;engine.dispatch(actor,{type:'presence',online:true},time);}
      for(const player of engine.checkpoint().players){if(player.id===actor||player.left)continue;if(!Number.isFinite(Number(seen[player.id]))||time-Number(seen[player.id])>30000)engine.dispatch(player.id,{type:'presence',online:false},time);}
      const previous=engine.checkpoint();
      if(previous.current){
        const active=(await api('/rest/v1/prisma_rooms?code=eq.'+previous.current.code+'&select=code,expires_at'))?.[0];
        if(!active||Date.parse(active.expires_at)<=time)engine.dispatch(previous.leaderId,{type:'return'},time);
      }
      let child=null;
      if(input.action==='command'){
        const command=input.command;if(!command||!['launch','return','remove'].includes(command.type))return reply({error:'Ação não permitida.'},400);
        const result=engine.dispatch(actor,{type:command.type,game:command.game,playerId:command.playerId,config:command.config},time);if(!result.ok)return reply({error:result.error},409);
        if(command.type==='launch'){
          state=engine.checkpoint();try{child=createPartyChild({current:state.current,players:state.players,config:command.config,now:time});}catch(error){return reply({error:error.message||'Configuração inválida.'},400);}
        }
      }else if(input.action==='leave'){engine.dispatch(actor,{type:'leave'},time);delete seen[actor];}
      state=engine.checkpoint();
      const all=[...state.players,...(row?.state?.players||[]).filter(p=>!state.players.some(current=>current.id===p.id)).map(p=>({...p,left:true}))];
      const views=all.map(p=>({user_id:p.id,view:p.left?{removed:true,code,game:'turma',phase:state.phase,players:[],version:state.version,now:time}:{...engine.view(p.id,time),code}}));
      const outcome=await api('/rest/v1/rpc/prisma_commit_party',{method:'POST',body:{p_code:code,p_expected:row?.version??-1,p_actor:actor,p_state:state,p_seen:seen,p_views:views,p_request:input.action==='sync'?null:input.requestId,p_child:child}});
      if(outcome==='conflict')continue;if(outcome==='missing')return reply({error:'A sala da turma expirou ou foi encerrada.'},410);if(outcome==='applied'||outcome==='duplicate')return responseView();throw Error('Falha ao gravar a turma.');
    }
    return reply({error:'A turma recebeu ações ao mesmo tempo. Tente novamente.'},409);
  }catch(error){return reply({error:error?.status?error.message:'Não foi possível sincronizar a turma. Tente novamente.'},error?.status||503);}
}
