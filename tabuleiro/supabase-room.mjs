import {withConnectionFeedback} from '../prisma-connection.mjs';
import {SUPABASE_CONFIG} from '../prisma-supabase-config.mjs';
import {recordConnectionEvent,connectionReason} from '../prisma-diagnostics.mjs';
import {getPrismaSupabase,getPrismaSession} from '../prisma-supabase.mjs';
const noop=()=>{};
const validCode=(game,value)=>new RegExp('^'+game+'-[a-z0-9]{7}$').test(value||'');
export function readBoardCloudSession(game,code=''){
 const KEY='prisma_'+game+'_cloud_',valid=value=>validCode(game,value);
  try{const value=code||localStorage.getItem(KEY+'last'),record=JSON.parse(localStorage.getItem(KEY+value)||'null');return valid(value)&&record?.code===value&&record.provider==='supabase'?record:null;}catch{return null;}
}
export function clearBoardCloudSession(game,code){const KEY='prisma_'+game+'_cloud_';try{localStorage.removeItem(KEY+code);if(localStorage.getItem(KEY+'last')===code)localStorage.removeItem(KEY+'last');}catch{}}
export function connectCloudBoard(options={}){
 const family=options.game,KEY='prisma_'+family+'_cloud_',clearCloudSession=code=>clearBoardCloudSession(family,code);
 if(!['damas','xadrez'].includes(family))throw Error('Jogo inválido.');
  const feedback=withConnectionFeedback(options);
  const {onState=noop,onStatus=noop,onError=noop,onRoom=noop,onIdentity=noop,onConnection=noop,onRecovered=noop,onSession=noop}=feedback;
  const saved=options.saved||null,creating=options.create ?? (!options.roomCode&&!saved?.code);
  const code=options.roomCode||saved?.code||(family+'-'+crypto.randomUUID().replaceAll('-','').slice(0,7));
  let name=String(options.name||saved?.name||'Jogador').trim().slice(0,20)||'Jogador';
  let client,identity=null,channel=null,timer=null,closed=false,connected=false,started=false,busy=false,lastVersion=-1,lastPresence=0,leaderId=saved?.leaderId||null,realtime=false,errorShown=false;
  let startupAction=creating?'create':'join',startupId=crypto.randomUUID(),starting=false;
  const controllers=new Set(),queue=[];let commandRunning=false;
  const connection=value=>{if(closed)return;if(connected!==value){connected=value;onConnection(value);}};
  const failure=(message,transient=false)=>{if(!closed){errorShown=true;onError(message,{transient});}};
  function persist(view){if(closed||!identity)return;const record={provider:'supabase',code,name,savedAt:Date.now(),identity:{id:identity.id},leaderId:view.leaderId};try{localStorage.setItem(KEY+code,JSON.stringify(record));localStorage.setItem(KEY+'last',code);}catch{failure('A sala está salva, mas o navegador não conseguiu guardar sua identificação local.');}onSession(record);}
  function apply(packet){if(closed||!packet||!packet.view||!Number.isFinite(packet.version))return;if(packet.version<lastVersion)return;
    if(packet.version>lastVersion){lastVersion=packet.version;leaderId=packet.view.leaderId;onState(packet.view);if(closed)return;persist(packet.view);}
    connection(true);if(errorShown){errorShown=false;onRecovered();}onStatus('');
  }
  async function session(){const value=await getPrismaSession(client);if(!value?.user?.id||!value.access_token)throw Error('Sua identificação não está disponível. Tente novamente.');identity={id:value.user.id};return value;}
  async function request(action,command=null,requestId=crypto.randomUUID(),{keepalive=false}={}){
    const diagnosticStart=Date.now(),wasConnected=connected;let diagnosticStatus=0,diagnosticError=null;
    const auth=await session();if(closed&&!keepalive)throw Error('Conexão encerrada.');
    const controller=new AbortController();controllers.add(controller);const timeout=setTimeout(()=>controller.abort(),10000);
    try{const response=await fetch(SUPABASE_CONFIG.url+'/functions/v1/'+family,{method:'POST',headers:{apikey:SUPABASE_CONFIG.publishableKey,Authorization:'Bearer '+auth.access_token,'Content-Type':'application/json'},body:JSON.stringify({action,code,name,requestId,command,...(family==='xadrez'&&action==='create'?{timeControl:options.timeControl}:{})}),signal:controller.signal,keepalive});diagnosticStatus=response.status;const packet=await response.json().catch(()=>null);
      if(!response.ok){const error=Error(packet?.error||(response.status===404?'O servidor de salas ainda não foi publicado.':'Não foi possível acessar a sala. Tente novamente.'));error.status=response.status;throw error;}return packet;
    }catch(error){diagnosticError=error;throw error;}finally{if(diagnosticError||['create','join'].includes(action)||(!wasConnected&&started))recordConnectionEvent(client,{kind:diagnosticError?'falha':!wasConnected&&started?'recuperacao':'entrada_ok',action,status:diagnosticStatus,reason:connectionReason(diagnosticStatus,diagnosticError),duration:Date.now()-diagnosticStart,room:code});clearTimeout(timeout);controllers.delete(controller);}
  }
  async function subscribe(){if(closed||channel||!identity)return;
    channel=client.channel('prisma-'+family+'-'+code+'-'+identity.id).on('postgres_changes',{event:'*',schema:'public',table:'prisma_room_views',filter:'room_code=eq.'+code},payload=>{if(payload.new?.user_id===identity.id)apply(payload.new);}).subscribe(status=>{realtime=status==='SUBSCRIBED';if(!closed&&['CHANNEL_ERROR','TIMED_OUT'].includes(status))recordConnectionEvent(client,{kind:'realtime_falha',action:'realtime',reason:'rede',room:code});});
  }
  async function pull(){if(closed||busy||!started)return;const {data,error}=await client.from('prisma_room_views').select('version,view').eq('room_code',code).eq('user_id',identity.id).maybeSingle();if(closed)return;if(!error&&data)apply(data);}
  async function sync(){if(closed||busy||commandRunning||queue.length||!started)return;busy=true;try{apply(await request('sync'));lastPresence=Date.now();}catch(error){connection(false);failure(error.name==='AbortError'?'A conexão demorou. A sala continua salva; tente reconectar.':error.message,!error.status||error.status>=500);}finally{busy=false;}}
  async function boot(){if(closed||starting)return;starting=true;const deadline=setTimeout(()=>{for(const controller of controllers)controller.abort();connection(false);failure('A conexão demorou. Confira a internet e tente reconectar.');},25000);onStatus('Recuperando sua identificação…');try{
      client=await getPrismaSupabase();if(closed)return;const auth=await session();if(closed)return;if(saved?.identity?.id&&saved.identity.id!==auth.user.id){clearCloudSession(code);throw Error('A identificação anterior não está mais neste navegador. Volte ao menu e entre novamente pelo convite.');}identity={id:auth.user.id};onIdentity(identity);onRoom(code);
      onStatus(creating&&!started?'Criando sala persistente…':'Recuperando a sala…');const packet=await request(started?'sync':startupAction,null,startupId);if(closed)return;apply(packet);if(closed)return;started=true;startupAction='sync';lastPresence=Date.now();await subscribe();
      if(!timer)timer=setInterval(()=>{if(closed||document.hidden)return;if(Date.now()-lastPresence>5000)void sync();else if(!realtime)void pull().catch(()=>{});},2500);
    }catch(error){connection(false);failure(error.name==='AbortError'?'A conexão demorou. Confira a internet e tente reconectar.':error.message,!error.status||error.status>=500);}finally{clearTimeout(deadline);starting=false;}
  }
  async function pump(){if(closed||commandRunning||!queue.length)return;if(busy){setTimeout(()=>void pump(),100);return;}commandRunning=true;const next=queue[0];try{let packet;for(let attempt=0;attempt<2;attempt++){try{packet=await request('command',next.command,next.id);break;}catch(error){if(error.status||attempt===1)throw error;}}apply(packet);lastPresence=Date.now();}catch(error){if(!error.status||error.status>=500)connection(false);failure(error.name==='AbortError'?'Não recebi a confirmação. Reconecte para conferir a jogada salva.':error.message,!error.status||error.status>=500);}finally{queue.shift();commandRunning=false;if(!closed)void pump();}}
  const api={
    get pause(){return feedback.pause;},get statusText(){return feedback.statusText;},get code(){return code;},get identity(){return identity;},get connected(){return connected;},get isLeader(){return leaderId===identity?.id;},
    send(command){if(feedback.pause?.active&&!['signal','message','finish-wait'].includes(command?.type))return false;if(closed||!connected||queue.length>=40)return false;const signature=JSON.stringify(command);if(queue.some(item=>item.signature===signature))return true;queue.push({command:structuredClone(command),signature,id:crypto.randomUUID()});void pump();return true;},
    resume(){if(closed)return;if(!started)void boot();else void sync();},reconnect(){if(closed)return;if(!started)void boot();else void sync();},
    leave(){if(closed)return;const id=crypto.randomUUID();if(client&&identity)void request('leave',null,id,{keepalive:true}).catch(()=>{});api.close();clearCloudSession(code);},
    close(){if(closed)return;closed=true;feedback.disposeFeedback();queue.length=0;clearInterval(timer);timer=null;if(channel&&client)void client.removeChannel(channel);channel=null;realtime=false;connected=false;},
  };
  feedback.bindPauseActions(command=>api.send(command));
  let awayRequest=null;
  const visibility=()=>{if(closed||!started)return;if(document.hidden){awayRequest=request('away',null,crypto.randomUUID(),{keepalive:true}).then(packet=>{if(document.hidden)apply(packet);}).catch(()=>{});}else{void Promise.resolve(awayRequest).finally(()=>{awayRequest=null;api.resume();});}};
  document.addEventListener('visibilitychange',visibility);
  const dispose=api.close;api.close=()=>{document.removeEventListener('visibilitychange',visibility);dispose();};
  void boot();return api;
}
