const KEY='prisma_connection_diagnostics_v1', BUILD='conexao-20261210-1';
const games=['uno','stop','forca','damas','xadrez','entre-pontos','connect-four','jogo-da-velha','batalha-naval','jogo-da-memoria','blackjack'];
const kinds=['entrada_ok','falha','recuperacao','auth_limite','auth_falha','realtime_falha'];
const actions=['auth','create','join','sync','command','away','leave','realtime'];
const reasons=['ok','rede','tempo','limite_ip','identidade','servico','sala','acao','conflito','desconhecido'];
let pending=[],flushing=false;
const recent=new Map();
function cleanEvent(e) {
  if(!e||![...games,'portal'].includes(e.game)||!kinds.includes(e.kind)||!actions.includes(e.action)||!reasons.includes(e.reason)||!['celular','computador','desconhecido'].includes(e.device)||e.build!==BUILD)return null;
  return {game:e.game,kind:e.kind,action:e.action,status:Math.max(0,Math.min(599,Math.trunc(Number(e.status)||0))),reason:e.reason,duration_ms:Math.max(0,Math.min(120000,Math.round(Number(e.duration_ms)||0))),room_hash:/^[a-f0-9]{64}$/.test(e.room_hash||'')?e.room_hash:null,device:e.device,build:BUILD};
}
try { pending=JSON.parse(sessionStorage.getItem(KEY)||'[]').filter(x=>x.at>Date.now()-86400000&&/^[a-f0-9-]{36}$/.test(x.id)).map(x=>({id:x.id,at:x.at,event:cleanEvent(x.event)})).filter(x=>x.event).slice(-20); } catch {}
const save=()=>{try{sessionStorage.setItem(KEY,JSON.stringify(pending));}catch{}};
export const currentGame=()=>games.find(game=>(globalThis.location?.pathname||'').split('/').includes(game))||'portal';
export function connectionReason(status,error) {
  return error?.name==='AbortError'?'tempo':status===401?'identidade':status===404||status===410?'sala':status===409?'conflito':status>=500?'servico':status>=400?'acao':status===0?'rede':'ok';
}
export async function flushConnectionDiagnostics(client) {
  if(flushing||!client?.rpc||!pending.length)return;
  flushing=true;
  try {
    const {data}=await client.auth.getSession();if(!data?.session)return;
    while(pending.length){const item=pending[0];const {error}=await client.rpc('prisma_record_connection_event',{p_id:item.id,p_event:item.event});if(error)return;pending.shift();save();}
  } catch {} finally {flushing=false;}
}
export function recordConnectionEvent(client,{game=currentGame(),kind='falha',action='auth',status=0,reason,duration=0,room=''}) {
  // Apenas rótulos definidos no código entram no buffer. Nunca guardar errors,
  // corpos HTTP, JWTs, nomes, texto de cartas, palavras ou respostas.
  if(![...games,'portal'].includes(game)||!['entrada_ok','falha','recuperacao','auth_limite','auth_falha','realtime_falha'].includes(kind)||!['auth','create','join','sync','command','away','leave','realtime'].includes(action))return;
  const event=cleanEvent({game,kind,action,status,reason:reason||connectionReason(status),duration_ms:duration,room_hash:null,device:/Android|iPhone|iPad|Mobile/i.test(globalThis.navigator?.userAgent||'')?'celular':'computador',build:BUILD});
  if(!event)return;
  const at=Date.now();
  const key=[game,kind,action,event.status,room].join(':');
  if(recent.has(key)&&recent.get(key)>at-30000)return;
  recent.set(key,at);if(recent.size>64)recent.delete(recent.keys().next().value);
  if(pending.some(x=>x.at>at-30000&&x.event.game===game&&x.event.kind===kind&&x.event.action===action&&x.event.status===event.status))return;
  void(async()=>{
    if(room&&globalThis.crypto?.subtle)try{event.room_hash=[...new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(room)))].map(x=>x.toString(16).padStart(2,'0')).join('');}catch{}
    pending=pending.filter(x=>x.at>at-86400000).slice(-19);pending.push({id:crypto.randomUUID(),at,event});save();void flushConnectionDiagnostics(client);
  })();
}
