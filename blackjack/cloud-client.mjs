import {withConnectionFeedback} from '../prisma-connection.mjs';
import {SUPABASE_CONFIG} from '../prisma-supabase-config.mjs';
import {recordConnectionEvent,connectionReason} from '../prisma-diagnostics.mjs';
import {getPrismaSupabase,getPrismaSession} from '../prisma-supabase.mjs';
const noop=()=>{};
const valid=(prefix,value)=>new RegExp('^'+prefix+'-[a-z0-9]{7}$').test(value||'');
const key=prefix=>'prisma_cloud_'+prefix+'_';
export function readCloudSession(prefix,code=''){const KEY=key(prefix);
  try{const value=code||localStorage.getItem(KEY+'last'),record=JSON.parse(localStorage.getItem(KEY+value)||'null');return valid(prefix,value)&&record?.code===value&&record.provider==='supabase'?record:null;}catch{return null;}
}
export function clearCloudSession(prefix,code){const KEY=key(prefix);try{localStorage.removeItem(KEY+code);if(localStorage.getItem(KEY+'last')===code)localStorage.removeItem(KEY+'last');}catch{}}
export function connectCloudTable(options={}){
  const feedback=withConnectionFeedback(options);
  const {onState=noop,onStatus=noop,onError=noop,onRoom=noop,onIdentity=noop,onConnection=noop,onRecovered=noop,onSession=noop,onMessage=noop}=feedback;
  const {prefix,endpoint}=options,KEY=key(prefix);
  const saved=options.saved||null,creating=options.create??(!options.roomCode&&!saved?.code);
  const code=options.roomCode||saved?.code||(prefix+'-'+crypto.randomUUID().replaceAll('-','').slice(0,7));
  let name=String(options.name||saved?.name||'Jogador').trim().slice(0,20)||'Jogador';
  let client,identity=null,channel=null,timer=null,closed=false,connected=false,started=false,busy=false,lastVersion=-1,lastPresence=0,leaderId=saved?.leaderId||null,realtime=false,errorShown=false;
  let revision=0,eventsReady=false;const eventIds=new Set(),queue=[];
  let startupAction=creating?'create':'join',startupId=crypto.randomUUID(),starting=false;
  let serverClockOffset=Date.now()-performance.now(), clockSample=null;
  const reportLeave=options.onLeaveStatus;
  let leaveIntent=reportLeave&&saved?.leaveIntent?.id&&saved.leaveIntent.userId===saved.identity?.id ? saved.leaveIntent : null;
  let leaving=false,leaveTimer=null,leaveStored=true,joinedId=null;
  const controllers=new Set();
  const connection=value=>{if(closed)return;if(connected!==value){connected=value;onConnection(value);}};
  const failure=(message,transient=false)=>{if(!closed){errorShown=true;onError(message,{transient});}};
  function persist(view){if(closed||!identity)return;const record={provider:'supabase',code,name,savedAt:Date.now(),identity:{id:identity.id},leaderId:view.leaderId,guest:view.seat!==0};
    const previousLeave=reportLeave&&readCloudSession(prefix,code)?.leaveIntent;
    if(previousLeave?.userId===identity.id)record.leaveIntent=previousLeave;
    try{localStorage.setItem(KEY+code,JSON.stringify(record));localStorage.setItem(KEY+'last',code);}catch{failure('A sala está salva, mas o navegador não conseguiu guardar sua identificação local.');}onSession(record);}
  function apply(packet){if(closed||!packet||!packet.view||!Number.isFinite(packet.version))return;if(packet.version<lastVersion)return;
    if(leaveIntent){if(packet.view.removed||packet.view.phase==='closed')finishLeave();return;}
    connection(true);if(errorShown){errorShown=false;onRecovered();}onStatus('');
    if(packet.version>lastVersion){lastVersion=packet.version;leaderId=packet.view.leaderId;revision=packet.view.revision;onState(packet.view);if(closed)return;if(eventsReady){for(const item of packet.view.events||[]){if(!eventIds.has(item.id)&&item.actor!==identity.id&&Date.now()-item.at<30000)onMessage(item.message);}}eventIds.clear();for(const item of packet.view.events||[])eventIds.add(item.id);eventsReady=true;if(closed)return;persist(packet.view);}
  }
  async function session(){const value=await getPrismaSession(client);if(!value?.user?.id||!value.access_token)throw Error('Sua identificação não está disponível. Tente novamente.');identity={id:value.user.id};return value;}
  function sampleServerClock(clock, sentAt, receivedAt){
    if(!Number.isFinite(clock?.receivedAt)||!Number.isFinite(clock.sentAt)||clock.sentAt<clock.receivedAt)return;
    // Desconte o tempo da função e estime a ida e a volta pelo ponto médio.
    const networkTime=Math.max(0,receivedAt-sentAt-(clock.sentAt-clock.receivedAt));
    if(clockSample&&(receivedAt<clockSample.at||
      receivedAt-clockSample.at<30000&&networkTime>clockSample.networkTime))return;
    clockSample={at:receivedAt,networkTime};
    serverClockOffset=clock.sentAt+networkTime/2-receivedAt;
  }
  async function request(action,command=null,requestId=crypto.randomUUID(),{keepalive=false}={}){
    const diagnosticStart=Date.now(),wasConnected=connected;let diagnosticStatus=0,diagnosticError=null;
    const auth=await session();if(closed&&(!keepalive||leaveIntent))throw Error('Conexão encerrada.');
    if(action==='leave'&&leaveIntent&&auth.user.id!==leaveIntent.userId){
      const error=Error('Recupere a identificação usada nesta sala para concluir a saída.');
      error.identityChanged=true;throw error;
    }
    const controller=new AbortController();controllers.add(controller);const timeout=setTimeout(()=>controller.abort(),10000);
    try{
      const sentAt=performance.now();
      const response=await fetch(SUPABASE_CONFIG.url+'/functions/v1/'+endpoint,{method:'POST',headers:{apikey:SUPABASE_CONFIG.publishableKey,Authorization:'Bearer '+auth.access_token,'Content-Type':'application/json'},body:JSON.stringify({action,code,name,requestId,command,config:options.config||{}}),signal:controller.signal,keepalive});
      const receivedAt=performance.now();
      diagnosticStatus=response.status;
      const packet=await response.json().catch(()=>null);
      if(!response.ok){const error=Error(packet?.error||(response.status===404?'O servidor de salas ainda não foi publicado.':'Não foi possível acessar a sala. Tente novamente.'));error.status=response.status;throw error;}
      if(!closed)sampleServerClock(packet?.serverClock,sentAt,receivedAt);
      return packet;
    }catch(error){diagnosticError=error;throw error;}finally{if(diagnosticError||['create','join'].includes(action)||(!wasConnected&&started))recordConnectionEvent(client,{kind:diagnosticError?'falha':!wasConnected&&started?'recuperacao':'entrada_ok',action,status:diagnosticStatus,reason:connectionReason(diagnosticStatus,diagnosticError),duration:Date.now()-diagnosticStart,room:code});clearTimeout(timeout);controllers.delete(controller);}
  }
  function finishLeave(message='Saída confirmada.'){
    clearCloudSession(prefix,code);
    api.close();
    reportLeave('confirmed',message);
  }
  async function confirmLeave(){
    if(closed||leaving||busy||!leaveIntent||document.hidden)return;
    leaving=true;clearTimeout(leaveTimer);
    reportLeave('sending','Confirmando saída com o servidor…');
    try{
      client??=await getPrismaSupabase();
      if(closed)return;
      const packet=await request('leave',null,leaveIntent.id,{keepalive:true});
      if(closed)return;
      if(packet?.code!==code||!(packet.view?.removed||packet.view?.phase==='closed'))throw Error('Saída sem confirmação.');
      finishLeave();
    }catch(error){
      if(closed)return;
      const roomEnded=error.status===410&&['Esta sala expirou após ficar inativa. Crie outra sala.',
        'A sala expirou ou foi encerrada.'].includes(error.message)||
        error.status===404&&error.message==='Sala não encontrada. Confira o código ou peça um novo convite.';
      const noParticipation=error.status===403&&error.message==='Você não participa desta partida. Entre pelo convite novamente.';
      if(roomEnded||noParticipation){finishLeave(roomEnded?'A sala já foi encerrada.':'Sua participação já foi encerrada.');return;}
      reportLeave(error.identityChanged?'identity':'waiting',error.identityChanged ? error.message :
        leaveStored ? 'Saída pendente. Vamos tentar de novo quando houver conexão.' :
          'Saída pendente. Mantenha esta página aberta para concluir a saída.');
      if(!error.identityChanged)leaveTimer=setTimeout(confirmLeave,5000);
    }finally{leaving=false;}
  }
  async function subscribe(){if(closed||channel||!identity)return;
    channel=client.channel('prisma-'+prefix+'-'+code+'-'+identity.id).on('postgres_changes',{event:'*',schema:'public',table:'prisma_room_views',filter:'room_code=eq.'+code},payload=>{if(payload.new?.user_id===identity.id)apply(payload.new);}).subscribe(status=>{realtime=status==='SUBSCRIBED';if(!closed&&['CHANNEL_ERROR','TIMED_OUT'].includes(status))recordConnectionEvent(client,{kind:'realtime_falha',action:'realtime',reason:'rede',room:code});});
  }
  async function pull(){if(closed||busy||!started)return;const {data,error}=await client.from('prisma_room_views').select('version,view').eq('room_code',code).eq('user_id',identity.id).maybeSingle();if(closed)return;if(!error&&data)apply(data);}
  function continueWork(){if(leaveIntent)void confirmLeave();else if(queue.length)void flush();}
  async function sync(){if(closed||busy||leaveIntent||!started)return;busy=true;try{apply(await request('sync'));lastPresence=Date.now();}catch(error){if(!leaveIntent){connection(false);failure(error.name==='AbortError'?'A conexão demorou. A sala continua salva; tente reconectar.':error.message,!error.status||error.status>=500);}}finally{busy=false;continueWork();}}
  async function boot(){if(closed||starting)return;starting=true;const deadline=setTimeout(()=>{if(!started&&!closed){failure('Não foi possível entrar na sala. Verifique o código e tente novamente.');api.close();}},25000);onStatus('Recuperando sua identificação…');try{
      client=await getPrismaSupabase();if(closed)return;const auth=await session();if(closed)return;if(saved?.identity?.id&&saved.identity.id!==auth.user.id){clearCloudSession(prefix,code);throw Error('A identificação anterior não está mais neste navegador. Volte ao menu e entre novamente pelo convite.');}identity={id:auth.user.id};onIdentity(identity);onRoom(code);
      onStatus(creating&&!started?'Criando sala persistente…':'Recuperando a sala…');const packet=await request(started?'sync':startupAction,null,startupId);if(closed)return;apply(packet);if(closed)return;started=true;joinedId=identity.id;startupAction='sync';lastPresence=Date.now();await subscribe();
      if(!timer)timer=setInterval(()=>{if(closed||document.hidden)return;if(Date.now()-lastPresence>2500)void sync();else if(!realtime)void pull().catch(()=>{});},2500);
    }catch(error){connection(false);failure(error.name==='AbortError'?'A conexão demorou. Confira a internet e tente reconectar.':error.message,!error.status||error.status>=500);}finally{clearTimeout(deadline);starting=false;}
  }
  async function flush(){if(closed||busy||leaveIntent||!queue.length)return;busy=true;const item=queue[0];try{let packet;for(let attempt=0;attempt<2;attempt++){try{packet=await request('command',item.command,item.id);break;}catch(error){if(leaveIntent||error.status||attempt===1)throw error;}}apply(packet);lastPresence=Date.now();}catch(error){if(!leaveIntent){if(!error.status||error.status>=500)connection(false);failure(error.name==='AbortError'?'Não recebi a confirmação. Reconecte para conferir a jogada salva.':error.message,!error.status||error.status>=500);if(error.status===409)lastPresence=0;}}finally{queue.shift();busy=false;continueWork();}}
  const visible=()=>{if(!document.hidden)api.resume();};globalThis.addEventListener('online',visible);globalThis.addEventListener('pageshow',visible);document.addEventListener('visibilitychange',visible);
  const api={
    get pause(){return feedback.pause;},get statusText(){return feedback.statusText;},get code(){return code;},get identity(){return identity;},get connected(){return connected;},get isLeader(){return leaderId===identity?.id;},
    get serverNow(){return performance.now()+serverClockOffset;},
    send(command){if(feedback.pause?.active&&!['signal','message','finish-wait'].includes(command?.type))return false;if(closed||leaveIntent||!connected||queue.length>30)return false;queue.push({command:{...command,revision},id:crypto.randomUUID()});void flush();return true;},
    resume(){if(closed)return;if(leaveIntent)void confirmLeave();else if(!started)void boot();else void sync();},
    reconnect(){api.resume();},
    leave(){
      if(closed)return;
      if(leaveIntent){void confirmLeave();return;}
      if(!reportLeave||!started){
        if(client&&identity)void request('leave',null,crypto.randomUUID(),{keepalive:true}).catch(()=>{});
        api.close();clearCloudSession(prefix,code);return;
      }
      const record=readCloudSession(prefix,code);
      leaveIntent=record?.leaveIntent?.id&&record.leaveIntent.userId===joinedId ? record.leaveIntent : {id:crypto.randomUUID(),userId:joinedId};
      try{
        localStorage.setItem(KEY+code,JSON.stringify({provider:'supabase',code,name,savedAt:Date.now(),
          ...record,identity:{id:joinedId},leaveIntent}));
        localStorage.setItem(KEY+'last',code);
      }catch{leaveStored=false;}
      queue.length=0;clearInterval(timer);timer=null;
      feedback.disposeFeedback();
      if(busy)reportLeave('sending','Confirmando saída com o servidor…');
      void confirmLeave();
    },
    close(){if(closed)return;closed=true;feedback.disposeFeedback();queue.length=0;globalThis.removeEventListener('online',visible);globalThis.removeEventListener('pageshow',visible);document.removeEventListener('visibilitychange',visible);clearInterval(timer);clearTimeout(leaveTimer);timer=null;if(channel&&client)void client.removeChannel(channel);channel=null;realtime=false;connected=false;},
  };
  feedback.bindPauseActions(command=>api.send(command));
  let awayRequest=null;
  const visibility=()=>{if(closed||leaveIntent||!started)return;if(document.hidden){awayRequest=request('away',null,crypto.randomUUID(),{keepalive:true}).then(packet=>{if(document.hidden)apply(packet);}).catch(()=>{});}else{void Promise.resolve(awayRequest).finally(()=>{awayRequest=null;api.resume();});}};
  document.addEventListener('visibilitychange',visibility);
  const dispose=api.close;api.close=()=>{document.removeEventListener('visibilitychange',visibility);dispose();};
  if(leaveIntent)queueMicrotask(()=>{if(!closed)void confirmLeave();});
  else void boot();
  return api;
}