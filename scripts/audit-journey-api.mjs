/* Jornada HTTP real e isolada. Não testa DOM, Realtime nem leitor de tela.
   Executar somente por solicitação de teste online: node scripts/audit-journey-api.mjs --live */
import assert from 'node:assert/strict';
import {SUPABASE_CONFIG as config} from '../prisma-supabase-config.mjs';

if(!process.argv.includes('--live')){
 console.log('Use --live para criar duas identidades anônimas e uma turma descartável no Supabase configurado.');
 process.exit(0);
}
const users=[],steps=[],departed=new Set(),code='turma-'+crypto.randomUUID().replaceAll('-','').slice(0,7);
let created=false;
function passed(stage){steps.push(stage);console.log(JSON.stringify({stage,ok:true}));}
async function auth(name){
 const response=await fetch(config.url+'/auth/v1/signup',{method:'POST',headers:{apikey:config.publishableKey,'Content-Type':'application/json'},body:JSON.stringify({data:{prisma_audit:true,name}}),signal:AbortSignal.timeout(15000)});
 const value=await response.json();if(!response.ok||!value.access_token)throw Error('Autenticação de teste: HTTP '+response.status);
 const user={id:value.user.id,token:value.access_token,name};users.push(user);return user;
}
async function request(game,user,room,action,command=null){
 const response=await fetch(config.url+'/functions/v1/'+game,{method:'POST',headers:{apikey:config.publishableKey,Authorization:'Bearer '+user.token,'Content-Type':'application/json'},body:JSON.stringify({action,code:room,name:user.name,requestId:crypto.randomUUID(),command}),signal:AbortSignal.timeout(15000)});
 const packet=await response.json().catch(()=>null);if(!response.ok)throw Object.assign(Error(game+'/'+action+': HTTP '+response.status+' '+String(packet?.error||'Falha sem descrição')), {status:response.status});
 assert(packet?.view,game+' deve devolver visão');return packet.view;
}
try{
 const a=await auth('Prisma Teste A'),b=await auth('Prisma Teste B');assert.notEqual(a.id,b.id);passed('duas-identidades');
 await request('turma',a,code,'create');created=true;
 let party=await request('turma',b,code,'join');assert.equal(party.players.filter(p=>!p.left).length,2);passed('criar-convidar-entrar');
 party=await request('turma',a,code,'command',{type:'launch',game:'jogo-da-velha'});const first=party.current.code;
 let view=await request('jogo-da-velha',a,first,'sync');const other=await request('jogo-da-velha',b,first,'sync');assert.equal(view.roundKey,other.roundKey);assert.equal(view.phase,'playing');passed('mesma-partida');
 for(const [index,actor] of [[0,a],[3,b]])view=await request('jogo-da-velha',actor,first,'command',{type:'move',index,roundKey:view.roundKey});
 const savedMoves=JSON.stringify(view.series.moves);view=await request('jogo-da-velha',b,first,'join');assert.equal(JSON.stringify(view.series.moves),savedMoves);passed('retomar-mesma-identidade');
 view=await request('jogo-da-velha',b,first,'away');assert.equal(view.pause?.active,true);
 const pausedMoves=JSON.stringify(view.series.moves);await request('jogo-da-velha',b,first,'sync');view=await request('jogo-da-velha',a,first,'sync');assert.equal(Boolean(view.pause?.active),false);assert.equal(JSON.stringify(view.series.moves),pausedMoves);passed('ausencia-declarada-e-retorno');
 for(const [index,actor] of [[1,a],[4,b],[2,a]])view=await request('jogo-da-velha',actor,first,'command',{type:'move',index,roundKey:view.roundKey});
 assert.equal(view.phase,'result');const key=view.roundKey;assert.equal((await request('jogo-da-velha',b,first,'sync')).phase,'result');passed('resultado-sincronizado');
 view=await request('jogo-da-velha',a,first,'command',{type:'rematch',roundKey:key});assert.equal(view.phase,'result');assert.equal(view.ready.length,1);
 view=await request('jogo-da-velha',b,first,'command',{type:'rematch',roundKey:key});assert.equal(view.phase,'playing');assert.notEqual(view.roundKey,key);assert.equal(view.round,2);passed('revanche-dois-aceites');
 await request('turma',a,code,'command',{type:'return'});party=await request('turma',b,code,'sync');assert.equal(party.current,null);passed('voltar-turma-mesmo-convite');
 party=await request('turma',a,code,'command',{type:'launch',game:'connect-four'});const second=party.current.code;assert.notEqual(first,second);
 view=await request('connect-four',a,second,'sync');assert.equal((await request('connect-four',b,second,'sync')).roundKey,view.roundKey);
 for(const [c,actor] of [[0,a],[1,b],[0,a],[1,b],[0,a],[1,b],[0,a]])view=await request('connect-four',actor,second,'command',{type:'move',c,roundKey:view.roundKey});
 assert.equal(view.phase,'result');passed('trocar-jogo-e-concluir');
 await request('turma',b,code,'leave');departed.add(b.id);party=await request('turma',a,code,'sync');assert.equal(party.current,null);passed('saida-retorna-outro-ao-lobby');
 console.log(JSON.stringify({ok:true,transport:'HTTP',games:['jogo-da-velha','connect-four'],steps}));
}catch(error){console.error(JSON.stringify({ok:false,completed:steps,error:error.message}));process.exitCode=1;
}finally{
 if(created)for(const user of [...users].reverse())if(!departed.has(user.id))try{await request('turma',user,code,'leave');}catch(error){console.log(JSON.stringify({cleanup:'leave',status:error.status||'network'}));}
 for(const user of users)try{await fetch(config.url+'/auth/v1/logout',{method:'POST',headers:{apikey:config.publishableKey,Authorization:'Bearer '+user.token},signal:AbortSignal.timeout(8000)});}catch{}
}
