import {withConnectionFeedback} from '../prisma-connection.mjs';
import {SUPABASE_CONFIG} from '../prisma-supabase-config.mjs';
import {recordConnectionEvent,connectionReason} from '../prisma-diagnostics.mjs';
import {getPrismaSupabase,getPrismaSession} from '../prisma-supabase.mjs';
const KEY='prisma_stop_cloud_',valid=value=>/^stop-[a-z0-9]{7}$/.test(value||''),noop=()=>{};
export function readCloudSession(code=''){
  try{const value=code||localStorage.getItem(KEY+'last'),record=JSON.parse(localStorage.getItem(KEY+value)||'null');return valid(value)&&record?.code===value&&record.provider==='supabase'?record:null;}catch{return null;}
}
export function clearCloudSession(code){try{localStorage.removeItem(KEY+code);if(localStorage.getItem(KEY+'last')===code)localStorage.removeItem(KEY+'last');}catch{}}
export function connectCloudStop(options={}){
  const feedback=withConnectionFeedback(options);
  const {onState=noop,onStatus=noop,onError=noop,onRoom=noop,onIdentity=noop,onConnection=noop,onRecovered=noop,onSession=noop,onUnavailable=noop}=feedback;
  const saved=options.saved||null,creating=!options.roomCode&&!saved?.code;
  const code=options.roomCode||saved?.code||('stop-'+crypto.randomUUID().replaceAll('-','').slice(0,7));
  let name=String(options.name||saved?.name||'Jogador').trim().slice(0,20)||'Jogador';
  let client,identity=null,channel=null,timer=null,closed=false,connected=false,started=false,busy=false,lastVersion=-1,lastPresence=0,leaderId=saved?.leaderId||null,realtime=false,errorShown=false,storageWarning=false;
  const queue=[];let commandRunning=false;
  let startupAction=creating?'create':'join',startupId=crypto.randomUUID(),starting=false;
  const controllers=new Set();
  let lobby=false,readyReset=0,resetApplied=0,awayPromise=null;
  const connection=value=>{if(closed)return;if(connected!==value){if(!value&&lobby)readyReset++;connected=value;onConnection(value);}};
  const failure=(message,transient=false)=>{if(!closed){errorShown=true;onError(message,{transient});}};
  function persist(view){if(closed||!identity)return;const record={provider:'supabase',code,name,savedAt:Date.now(),identity:{id:identity.id},leaderId:view.leaderId};try{localStorage.setItem(KEY+code,JSON.stringify(record));localStorage.setItem(KEY+'last',code);storageWarning=false;}catch{storageWarning=true;}onSession(record);}
  function apply(packet){if(closed||!packet||!packet.view||!Number.isFinite(packet.version))return;if(packet.version<lastVersion)return;lobby=packet.view.phase==='lobby';
    const changed=packet.version>lastVersion;
    if(changed){lastVersion=packet.version;leaderId=packet.view.leaderId;onState(packet.view);if(closed)return;}
    if(changed||storageWarning)persist(packet.view);
    connection(true);if(errorShown&&!storageWarning){errorShown=false;onRecovered();}onStatus('');
    if(storageWarning)failure('A sala está salva, mas o navegador não conseguiu guardar sua identificação local.');
  }
  async function session(){const value=await getPrismaSession(client);if(!value?.user?.id||!value.access_token)throw Error('Sua identificação não está disponível. Tente novamente.');identity={id:value.user.id};return value;}
  async function request(action,command=null,requestId=crypto.randomUUID(),{keepalive=false,startupSignal=null}={}){
    const diagnosticStart=Date.now(),wasConnected=connected;let diagnosticStatus=0,diagnosticError=null;
    const auth=await session();if(startupSignal?.aborted)throw Object.assign(Error('A conexão demorou.'),{name:'AbortError'});if(closed&&!keepalive)throw Error('Conexão encerrada.');
    const resetVersion=readyReset,resetReady=action==='sync'&&resetVersion>resetApplied;
    const controller=new AbortController();controllers.add(controller);const timeout=setTimeout(()=>controller.abort(),10000);const abort=()=>controller.abort();startupSignal?.addEventListener('abort',abort,{once:true});
    try{const response=await fetch(SUPABASE_CONFIG.url+'/functions/v1/stop',{method:'POST',headers:{apikey:SUPABASE_CONFIG.publishableKey,Authorization:'Bearer '+auth.access_token,'Content-Type':'application/json'},body:JSON.stringify({action,code,name,requestId,command,...(resetReady?{resetReady:true}:{})}),signal:controller.signal,keepalive});diagnosticStatus=response.status;const packet=await response.json().catch(()=>null);
      if(!response.ok){const error=Error(packet?.error||(response.status===404?'O servidor de salas ainda não foi publicado.':'Não foi possível acessar a sala. Tente novamente.'));error.status=response.status;throw error;}if(resetReady)resetApplied=Math.max(resetApplied,resetVersion);return packet;
    }catch(error){diagnosticError=error;throw error;}finally{if(diagnosticError||['create','join'].includes(action)||(!wasConnected&&started))recordConnectionEvent(client,{kind:diagnosticError?'falha':!wasConnected&&started?'recuperacao':'entrada_ok',action,status:diagnosticStatus,reason:connectionReason(diagnosticStatus,diagnosticError),duration:Date.now()-diagnosticStart,room:code});clearTimeout(timeout);startupSignal?.removeEventListener('abort',abort);controllers.delete(controller);}
  }
  async function subscribe(){if(closed||channel||!identity)return;
    channel=client.channel('prisma-stop-'+code+'-'+identity.id).on('postgres_changes',{event:'*',schema:'public',table:'prisma_room_views',filter:'room_code=eq.'+code},payload=>{if(payload.new?.user_id===identity.id)apply(payload.new);}).subscribe(status=>{realtime=status==='SUBSCRIBED';if(!closed&&['CHANNEL_ERROR','TIMED_OUT'].includes(status))recordConnectionEvent(client,{kind:'realtime_falha',action:'realtime',reason:'rede',room:code});});
  }
  async function pull(){if(closed||busy||!started)return;const {data,error}=await client.from('prisma_room_views').select('version,view').eq('room_code',code).eq('user_id',identity.id).maybeSingle();if(closed)return;if(!error&&data)apply(data);}
  async function sync(){if(closed||busy||commandRunning||queue.length||!started)return;busy=true;try{if(awayPromise)await awayPromise;if(closed)return;apply(await request('sync'));lastPresence=Date.now();}catch(error){connection(false);failure(error.name==='AbortError'?'A conexão demorou. A sala continua salva; tente reconectar.':error.message,!error.status||error.status>=500);}finally{busy=false;}}
  async function boot(){if(closed||starting)return;starting=true;const attempt=new AbortController();let deadline;const expiry=new Promise((_,reject)=>{deadline=setTimeout(()=>{attempt.abort();reject(Object.assign(Error('A conexão demorou.'),{name:'AbortError'}));},25000);});const bounded=promise=>Promise.race([promise,expiry]);onStatus('Recuperando sua identificação…');try{
      client=await bounded(getPrismaSupabase());if(closed)return;const auth=await bounded(session());if(closed)return;if(saved?.identity?.id&&saved.identity.id!==auth.user.id){clearCloudSession(code);throw Error('A identificação anterior não está mais neste navegador. Volte ao menu e entre novamente pelo convite.');}identity={id:auth.user.id};onIdentity(identity);onRoom(code);
      onStatus(creating&&!started?'Criando sala persistente…':'Recuperando a sala…');const packet=await bounded(request(started?'sync':startupAction,null,startupId,{startupSignal:attempt.signal}));if(closed)return;apply(packet);if(closed)return;started=true;startupAction='sync';lastPresence=Date.now();await subscribe();
      if(!timer)timer=setInterval(()=>{if(closed||document.hidden)return;if(Date.now()-lastPresence>2000)void sync();else if(!realtime)void pull().catch(()=>{});},2500);
    }catch(error){
      if(!closed&&[404,410].includes(error.status)){
        clearCloudSession(code);api.close();onUnavailable(error.message);return;
      }
      connection(false);failure(error.name==='AbortError'?'A conexão demorou. Confira a internet e tente reconectar.':error.message,!error.status||error.status>=500);
    }finally{clearTimeout(deadline);starting=false;}
  }
  async function pump(){if(closed||commandRunning||!queue.length)return;if(busy){setTimeout(()=>void pump(),100);return;}commandRunning=true;const next=queue[0];try{let packet;for(let i=0;i<2;i++){try{packet=await request('command',next.command,next.id);break;}catch(e){if(e.status||i===1)throw e;}}apply(packet);lastPresence=Date.now();}catch(error){if(!error.status||error.status>=500)connection(false);failure(error.name==='AbortError'?'Não recebi confirmação. Reconecte para conferir o progresso salvo.':error.message,!error.status||error.status>=500);}finally{queue.shift();if(next.command.type==='draft'&&!closed)await new Promise(resolve=>setTimeout(resolve,850));commandRunning=false;if(!closed)void pump();}}
  function away(){
    if(closed||!started||!lobby||awayPromise)return;
    readyReset++;
    awayPromise=request('away',null,crypto.randomUUID(),{keepalive:true}).catch(()=>{}).finally(()=>{awayPromise=null;});
  }
  const visibility=()=>{if(document.hidden)away();else if(started)void sync();};
  const offline=()=>{if(lobby){readyReset++;connection(false);}};
  document.addEventListener('visibilitychange',visibility);
  window.addEventListener('pagehide',away);window.addEventListener('offline',offline);
  const api={
    get statusText(){return feedback.statusText;},get code(){return code;},get identity(){return identity;},get connected(){return connected;},get isLeader(){return leaderId===identity?.id;},
    send(command){if(lobby&&readyReset>resetApplied){void sync();return false;}if(closed||!connected||queue.length>=40)return false;const signature=JSON.stringify(command);if(queue.some(item=>item.signature===signature))return true;if(command.type==='draft'){const pending=queue.findIndex((item,index)=>index>0&&item.command.type==='draft'&&item.command.roundId===command.roundId);if(pending>=0){queue[pending]={signature,command:structuredClone(command),id:crypto.randomUUID()};return true;}}queue.push({signature,command:structuredClone(command),id:crypto.randomUUID()});void pump();return true;},
    resume(){if(closed)return;if(!started)void boot();else void sync();},reconnect(){if(closed)return;if(!started)void boot();else void sync();},
    leave(){if(closed)return;const id=crypto.randomUUID();if(client&&identity)void request('leave',null,id,{keepalive:true}).catch(()=>{});api.close();clearCloudSession(code);},
    close(){if(closed)return;closed=true;document.removeEventListener('visibilitychange',visibility);window.removeEventListener('pagehide',away);window.removeEventListener('offline',offline);feedback.disposeFeedback();queue.length=0;clearInterval(timer);timer=null;if(channel&&client)void client.removeChannel(channel);channel=null;realtime=false;connected=false;},
  };
  void boot();return api;
}
