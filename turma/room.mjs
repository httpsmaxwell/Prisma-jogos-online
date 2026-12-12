import {getPrismaSupabase,getPrismaSession} from '../prisma-supabase.mjs';
import {SUPABASE_CONFIG} from '../prisma-supabase-config.mjs';
import {withConnectionFeedback} from '../prisma-connection.mjs';

const KEY='prisma_turma_cloud_',valid=code=>/^turma-[a-z0-9]{7}$/.test(code||''),noop=()=>{};
export function readPartySession(code=''){
  try{code=code||localStorage.getItem(KEY+'last');const record=JSON.parse(localStorage.getItem(KEY+code)||'null');return valid(code)&&record?.code===code&&record.provider==='supabase'?record:null;}catch{return null;}
}
export function clearPartySession(code){try{localStorage.removeItem(KEY+code);if(localStorage.getItem(KEY+'last')===code)localStorage.removeItem(KEY+'last');}catch{}}
export function connectParty(options={}){
  let failureDetails={};
  const feedback=withConnectionFeedback({...options,onError:message=>options.onError?.(message,failureDetails)});
  const {onState=noop,onStatus=noop,onError=noop,onRoom=noop,onIdentity=noop,onConnection=noop,onSession=noop}=feedback;
  const saved=options.saved,code=options.roomCode||saved?.code||'turma-'+crypto.randomUUID().replaceAll('-','').slice(0,7);
  const creating=!options.roomCode&&!saved?.code,name=String(options.name||saved?.name||'Jogador').trim().slice(0,20)||'Jogador';
  let client,identity,channel,timer,closed=false,connected=false,started=false,starting=false,busy=false,running=false,realtime=false;
  let lastVersion=-1,lastPresence=0,startupId=crypto.randomUUID();
  const controllers=new Set(),queue=[];
  const connection=value=>{if(!closed&&connected!==value){connected=value;onConnection(value);}};
  function fail(error){
    if(closed)return;
    const fatal=Boolean(error.fatal);if(fatal)clearPartySession(code);
    failureDetails={status:error.status,fatal,transient:!error.status||error.status>=500};
    try{onError(error.name==='AbortError'?'A conexão demorou. Tente reconectar.':error.message,failureDetails);}finally{failureDetails={};}
  }
  async function session(){
    const auth=await getPrismaSession(client);
    if(!auth?.user?.id||!auth.access_token)throw Error('Não foi possível recuperar sua identificação.');
    if((identity?.id&&identity.id!==auth.user.id)||(saved?.identity?.id&&saved.identity.id!==auth.user.id))throw Object.assign(Error('Entre novamente na turma com sua identificação atual.'),{status:401,fatal:true});
    identity={id:auth.user.id};return auth;
  }
  async function request(action,command=null,requestId=crypto.randomUUID(),{keepalive=false,signal}={}){
    const auth=await session();if(closed&&!keepalive)throw Error('Conexão encerrada.');
    const controller=new AbortController(),abort=()=>controller.abort();controllers.add(controller);
    if(signal?.aborted)controller.abort();signal?.addEventListener('abort',abort,{once:true});
    const timeout=setTimeout(abort,10000);
    try{
      const response=await fetch(SUPABASE_CONFIG.url+'/functions/v1/turma',{method:'POST',headers:{apikey:SUPABASE_CONFIG.publishableKey,Authorization:'Bearer '+auth.access_token,'Content-Type':'application/json'},body:JSON.stringify({action,code,name,requestId,command}),signal:controller.signal,keepalive});
      const packet=await response.json().catch(()=>null);
      if(!response.ok){const error=Error(packet?.error||'Não foi possível acessar a turma. Tente novamente.');error.status=response.status;error.fatal=[404,410].includes(response.status)&&/sala.*(?:não encontrada|expir|encerrad)|turma.*(?:não encontrada|expir|encerrad)/i.test(packet?.error||'');throw error;}
      return packet;
    }finally{clearTimeout(timeout);signal?.removeEventListener('abort',abort);controllers.delete(controller);}
  }
  function apply(packet){
    if(closed||!packet?.view||!Number.isFinite(packet.version)||packet.version<lastVersion)return;
    if(packet.version>lastVersion){lastVersion=packet.version;onState(packet.view);if(closed)return;
      const record={provider:'supabase',code,name,identity:{id:identity.id},leaderId:packet.view.leaderId,savedAt:Date.now()};
      try{localStorage.setItem(KEY+code,JSON.stringify(record));localStorage.setItem(KEY+'last',code);}catch{fail(Error('Permita o armazenamento para retomar esta turma depois.'));}onSession(record);
    }
    connection(true);onStatus('');
  }
  async function sync(){
    if(closed||!started||busy||running||queue.length)return;busy=true;
    try{apply(await request('sync'));lastPresence=Date.now();}catch(error){connection(false);fail(error);}finally{busy=false;}
  }
  async function pull(){
    if(closed||busy||!started)return;
    const {data,error}=await client.from('prisma_room_views').select('version,view').eq('room_code',code).eq('user_id',identity.id).maybeSingle();
    if(!closed&&!error&&data)apply(data);
  }
  function subscribe(){
    if(closed||channel)return;
    channel=client.channel('prisma-turma-'+code+'-'+identity.id).on('postgres_changes',{event:'*',schema:'public',table:'prisma_room_views',filter:'room_code=eq.'+code},event=>{if(event.new?.user_id===identity.id)apply(event.new);}).subscribe(status=>{realtime=status==='SUBSCRIBED';});
  }
  async function boot(){
    if(closed||starting)return;starting=true;
    const attempt=new AbortController();let timeout;
    const expiry=new Promise((_,reject)=>{timeout=setTimeout(()=>{attempt.abort();reject(Object.assign(Error('A conexão demorou.'),{name:'AbortError'}));},25000);});
    const bounded=promise=>Promise.race([promise,expiry]);onStatus('Recuperando sua identificação…');
    try{
      client=await bounded(getPrismaSupabase());if(closed)return;await bounded(session());if(closed)return;
      onIdentity(identity);onRoom(code);onStatus(creating&&!started?'Criando sala da turma…':'Recuperando a turma…');
      apply(await bounded(request(started?'sync':creating?'create':'join',null,startupId,{signal:attempt.signal})));if(closed)return;
      started=true;lastPresence=Date.now();subscribe();
      if(!timer)timer=setInterval(()=>{if(closed||document.hidden)return;if(Date.now()-lastPresence>=10000)void sync();else if(!realtime)void pull().catch(()=>{});},1500);
    }catch(error){connection(false);fail(error);}finally{clearTimeout(timeout);starting=false;}
  }
  async function pump(){
    if(closed||running||!queue.length)return;if(busy){setTimeout(()=>void pump(),100);return;}running=true;const item=queue[0];
    try{
      let packet;for(let attempt=0;attempt<2;attempt++){try{packet=await request('command',item.command,item.id);break;}catch(error){if(error.status||attempt)throw error;}}
      apply(packet);lastPresence=Date.now();
    }catch(error){if(!error.status||error.status>=500)connection(false);fail(error);}finally{queue.shift();running=false;if(!closed)void pump();}
  }
  const api={
    get code(){return code;},get identity(){return identity;},get connected(){return connected;},
    send(command){if(closed||!connected||queue.length>=8)return false;const signature=JSON.stringify(command);if(queue.some(item=>item.signature===signature))return true;queue.push({command:structuredClone(command),signature,id:crypto.randomUUID()});void pump();return true;},
    reconnect(){if(!started)void boot();else void sync();},resume(){api.reconnect();},
    close({leave=false}={}){if(closed)return;if(leave){void request('leave',null,crypto.randomUUID(),{keepalive:true}).catch(()=>{});clearPartySession(code);}closed=true;feedback.disposeFeedback();queue.length=0;clearInterval(timer);for(const c of controllers)c.abort();if(channel&&client)void client.removeChannel(channel);connected=false;}
  };
  if(!valid(code)){fail(Object.assign(Error('Confira o código da turma.'),{status:400,fatal:true}));return api;}
  void boot();return api;
}
