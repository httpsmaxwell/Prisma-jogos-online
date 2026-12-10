import {withConnectionFeedback} from '../prisma-connection.mjs';
import {SUPABASE_CONFIG} from '../prisma-supabase-config.mjs';
import {recordConnectionEvent,connectionReason} from '../prisma-diagnostics.mjs';
import {getPrismaSupabase,getPrismaSession} from '../prisma-supabase.mjs';
const noop=()=>{};
const keyFor=game=>'prisma_'+game+'_cloud_';
const prefixes={'entre-pontos':'pontinhos','connect-four':'connect','jogo-da-velha':'velha'};
const valid=(game,value)=>new RegExp('^'+prefixes[game]+'-[a-z0-9]{7}$').test(value||'');
export function readCloudSession(game,code=''){if(!valid(game,code))return null;const KEY=keyFor(game);
  try{const value=code||localStorage.getItem(KEY+'last'),record=JSON.parse(localStorage.getItem(KEY+value)||'null');return valid(game,value)&&record?.code===value&&record.provider==='supabase'?record:null;}catch{return null;}
}
export function clearCloudSession(game,code){const KEY=keyFor(game);try{localStorage.removeItem(KEY+code);if(localStorage.getItem(KEY+'last')===code)localStorage.removeItem(KEY+'last');}catch{}}
export function connectCloudDuel(options={}){
  const game=options.game,KEY=keyFor(game);
  const feedback=withConnectionFeedback(options);
  const {onState=noop,onStatus=noop,onError=noop,onRoom=noop,onIdentity=noop,onConnection=noop,onRecovered=noop,onSession=noop}=feedback;
  const saved=options.saved||null,creating=options.create===true||(!options.roomCode&&!saved?.code);
  const code=options.roomCode||saved?.code||(prefixes[game]+'-'+crypto.randomUUID().replaceAll('-','').slice(0,7));
  let name=String(options.name||saved?.name||'Jogador').trim().slice(0,20)||'Jogador';
  let client,identity=null,channel=null,timer=null,closed=false,connected=false,started=false,busy=false,lastVersion=-1,lastPresence=0,leaderId=saved?.leaderId||null,realtime=false,errorShown=false;
  let lastView=null,lastEvent=null,lastMoveAt=0;
  let startupAction=creating?'create':'join',startupId=crypto.randomUUID(),starting=false;
  const controllers=new Set(),queue=[];let pumpTimer=null;
  const connection=value=>{if(closed)return;if(connected!==value){connected=value;onConnection(value);}};
  const failure=(message,transient=false)=>{if(!closed){errorShown=true;onError(message,{transient});}};
  function persist(view){if(closed||!identity)return;const record={provider:'supabase',code,name,savedAt:Date.now(),identity:{id:identity.id},leaderId:view.leaderId,guest:view.slot===1,symbol:view.config?.hostSymbol,size:view.config?.n,timed:Boolean(view.config?.turnLimit)};try{localStorage.setItem(KEY+code,JSON.stringify(record));localStorage.setItem(KEY+'last',code);}catch{failure('A sala está salva, mas o navegador não conseguiu guardar sua identificação local.');}onSession(record);}
  function apply(packet){
    if(closed||!packet?.view||!Number.isFinite(packet.version)||packet.version<lastVersion)return;
    const newer=packet.version>lastVersion;
    if(newer){lastVersion=packet.version;lastView=packet.view;leaderId=packet.view.leaderId;if(packet.view.removed||packet.view.phase==='closed')clearCloudSession(game,code);onState(packet.view);
      const event=packet.view.event;if(event&&event.id!==lastEvent){lastEvent=event.id;if(event.actor!==identity?.id&&Date.now()-event.at<15000)options.onSignal?.(event.packet);}}
    if(closed)return;connection(true);if(errorShown){errorShown=false;onRecovered();}onStatus('');
    if(newer)persist(packet.view);if(!busy&&started)void pump();
  }
  async function session(){const value=await getPrismaSession(client);if(!value?.user?.id||!value.access_token)throw Error('Sua identificação não está disponível. Tente novamente.');identity={id:value.user.id};return value;}
  async function request(action,command=null,requestId=crypto.randomUUID(),{keepalive=false}={}){
    const diagnosticStart=Date.now(),wasConnected=connected;let diagnosticStatus=0,diagnosticError=null;
    const auth=await session();if(closed&&!keepalive)throw Error('Conexão encerrada.');
    const controller=new AbortController();controllers.add(controller);const timeout=setTimeout(()=>controller.abort(),10000);
    try{const response=await fetch(SUPABASE_CONFIG.url+'/functions/v1/'+game,{method:'POST',headers:{apikey:SUPABASE_CONFIG.publishableKey,Authorization:'Bearer '+auth.access_token,'Content-Type':'application/json'},body:JSON.stringify({action,code,name,requestId,command,config:options.config}),signal:controller.signal,keepalive});diagnosticStatus=response.status;const packet=await response.json().catch(()=>null);
      if(!response.ok){const error=Error(packet?.error||(response.status===404?'O servidor de salas ainda não foi publicado.':'Não foi possível acessar a sala. Tente novamente.'));error.status=response.status;throw error;}return packet;
    }catch(error){diagnosticError=error;throw error;}finally{if(diagnosticError||['create','join'].includes(action)||(!wasConnected&&started))recordConnectionEvent(client,{kind:diagnosticError?'falha':!wasConnected&&started?'recuperacao':'entrada_ok',action,status:diagnosticStatus,reason:connectionReason(diagnosticStatus,diagnosticError),duration:Date.now()-diagnosticStart,room:code});clearTimeout(timeout);controllers.delete(controller);}
  }
  async function subscribe(){if(closed||channel||!identity)return;
    channel=client.channel('prisma-'+game+'-'+code+'-'+identity.id).on('postgres_changes',{event:'*',schema:'public',table:'prisma_room_views',filter:'room_code=eq.'+code},payload=>{if(payload.new?.user_id===identity.id)apply(payload.new);}).subscribe(status=>{realtime=status==='SUBSCRIBED';if(!closed&&['CHANNEL_ERROR','TIMED_OUT'].includes(status))recordConnectionEvent(client,{kind:'realtime_falha',action:'realtime',reason:'rede',room:code});});
  }
  async function pull(){if(closed||busy||(queue.length&&connected)||!started)return;const {data,error}=await client.from('prisma_room_views').select('version,view').eq('room_code',code).eq('user_id',identity.id).maybeSingle();if(closed)return;if(!error&&data)apply(data);}
  async function sync(){if(closed||busy||(queue.length&&connected)||!started)return;busy=true;try{apply(await request('sync'));lastPresence=Date.now();}catch(error){connection(false);failure(error.name==='AbortError'?'A conexão demorou. A sala continua salva; tente reconectar.':error.message,!error.status||error.status>=500);}finally{busy=false;void pump();}}
  async function boot(){if(closed||starting)return;starting=true;let expired=false;const deadline=setTimeout(()=>{expired=true;for(const c of controllers)c.abort();connection(false);failure('Não foi possível entrar na sala. Confira sua conexão e tente novamente.');},25000);onStatus('Recuperando sua identificação…');try{
      client=await getPrismaSupabase();if(closed||expired)return;const auth=await session();if(closed||expired)return;if(saved?.identity?.id&&saved.identity.id!==auth.user.id){clearCloudSession(game,code);throw Error('A identificação anterior não está mais neste navegador. Volte ao menu e entre novamente pelo convite.');}identity={id:auth.user.id};onIdentity(identity);onRoom(code);
      onStatus(creating&&!started?'Criando sala persistente…':'Recuperando a sala…');const packet=await request(started?'sync':startupAction,null,startupId);if(closed||expired)return;apply(packet);if(closed)return;started=true;startupAction='sync';lastPresence=Date.now();await subscribe();
      if(!timer)timer=setInterval(()=>{if(closed||document.hidden)return;if(Date.now()-lastPresence>5000)void sync();else void pull().catch(()=>{});},2500);
    }catch(error){connection(false);failure(error.name==='AbortError'?'A conexão demorou. Confira a internet e tente reconectar.':error.message,!error.status||error.status>=500);}finally{clearTimeout(deadline);starting=false;void pump();}
  }
  async function pump(){
    if(closed||busy||!started||!connected||!queue.length)return;
    const next=queue[0],delay=game==='entre-pontos'&&next.command.type==='move'?Math.max(0,1000-(Date.now()-lastMoveAt)):0;
    if(delay){if(!pumpTimer)pumpTimer=setTimeout(()=>{pumpTimer=null;void pump();},delay);return;}
    busy=true;if(game==='entre-pontos'&&next.command.type==='move')lastMoveAt=Date.now();
    try{let packet;for(let attempt=0;attempt<2;attempt++){try{packet=await request('command',next.command,next.id);break;}catch(error){if(error.status||attempt===1)throw error;}}apply(packet);lastPresence=Date.now();}
    catch(error){if(!error.status||error.status>=500)connection(false);failure(error.name==='AbortError'?'Não recebi a confirmação. Reconecte para conferir a jogada salva.':error.message,!error.status||error.status>=500);}
    finally{if(queue[0]===next)queue.shift();busy=false;void pump();}
  }
  const api={
    get pause(){return feedback.pause;},get statusText(){return feedback.statusText;},get code(){return code;},get identity(){return identity;},get connected(){return connected;},get open(){return connected&&!closed&&!feedback.pause?.active;},cloud:true,get isLeader(){return leaderId===identity?.id;},
    send(command){if(feedback.pause?.active&&!['signal','message','finish-wait'].includes(command?.type))return false;
      if(command?.t==='move')command={type:'move',c:command.c};
      if(['prisma-rematch-ready','again','rematch-req'].includes(command?.type)||command?.t==='rematch')command={type:'rematch'};
      if(command?.type==='sync-req'){api.resume();return true;}
      if(command?.type?.startsWith('prisma-'))command={type:'signal',packet:command};
      if(['move','rematch'].includes(command?.type))command={...command,roundKey:command.roundKey||lastView?.roundKey};
      if(closed||(!connected&&!starting)||queue.length>=40)return false;
      const signature=JSON.stringify(command);if(queue.some(item=>item.signature===signature))return true;
      queue.push({command:structuredClone(command),signature,id:crypto.randomUUID()});void pump();return true;},
    resume(){if(closed)return;if(!started)void boot();else void sync();},reconnect(){if(closed)return;if(!started)void boot();else void sync();},
    leave(){if(closed)return;const id=crypto.randomUUID();if(client&&identity)void request('leave',null,id,{keepalive:true}).catch(()=>{});api.close();clearCloudSession(game,code);},
    close(){if(closed)return;closed=true;feedback.disposeFeedback();queue.length=0;clearTimeout(pumpTimer);pumpTimer=null;clearInterval(timer);timer=null;if(channel&&client)void client.removeChannel(channel);channel=null;realtime=false;connected=false;},
  };
  const resume=()=>{if(!document.hidden)api.resume();};
  addEventListener('online',resume);addEventListener('pageshow',resume);document.addEventListener('visibilitychange',resume);
  const close=api.close;api.close=()=>{removeEventListener('online',resume);removeEventListener('pageshow',resume);document.removeEventListener('visibilitychange',resume);close();};
  feedback.bindPauseActions(command=>api.send(command));
  let awayRequest=null;
  const visibility=()=>{if(closed||!started)return;if(document.hidden){awayRequest=request('away',null,crypto.randomUUID(),{keepalive:true}).then(packet=>{if(document.hidden)apply(packet);}).catch(()=>{});}else{void Promise.resolve(awayRequest).finally(()=>{awayRequest=null;api.resume();});}};
  document.addEventListener('visibilitychange',visibility);
  const dispose=api.close;api.close=()=>{document.removeEventListener('visibilitychange',visibility);dispose();};
  void boot();return api;
}
