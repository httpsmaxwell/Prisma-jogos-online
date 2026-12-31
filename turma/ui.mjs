import {connectParty,readPartySession,clearPartySession} from './room.mjs';
import {PARTY_GAMES,getPartyGame} from './catalog.mjs';
import {preparePartyGame,bindPartyFrame} from './bridge.mjs';
import {createLobbyPlayerColors,lobbyParticipantSummary} from '../prisma-lobby-players.mjs';
import {playerPresenceLabel,connectionStatusText} from '../prisma-connection.mjs';
import {mountTablePicker} from '../sinuca/table-picker.mjs';

const $=id=>document.getElementById(id),colors=createLobbyPlayerColors();
const make=(tag,cls='',text='')=>{const node=document.createElement(tag);node.className=cls;node.textContent=text;return node;};
const validCode=value=>/^turma-[a-z0-9]{7}$/.test(value||'');
const text=(id,value)=>{const node=$(id),next=String(value??'');if(node.textContent!==next)node.textContent=next;};
let connectionError='';
let room=null,model=null,identity=null,code='',connected=false,generation=0,attempt=null,launching=false,returning=false,frameCode='',unbindFrame=null;
let tableFeedback='';
const isLeader=()=>Boolean(identity&&model?.leaderId===identity.id);
const players=()=>model?.players?.filter(player=>!player.left)||[];
const online=()=>players().filter(player=>player.online).length;
const link=()=>location.origin+location.pathname+'#'+code;
function connectionRecovered(){if(connectionError&&$('notice').textContent===connectionError)notice();connectionError='';if(connected)$('retry').classList.add('hide');}
function notice(message='',error=false){text('notice',message);$('notice').classList.toggle('hide',!message);$('notice').classList.toggle('error',error);}
function joinError(message=''){text('join-error',message);$('join-error').classList.toggle('hide',!message);$('join-code').setAttribute('aria-invalid',String(Boolean(message)));}
function show(screen){for(const name of ['menu','setup','join','lobby','table'])$(name).classList.toggle('hide',name!==screen);document.querySelector('main').classList.toggle('playing',screen==='table');}
function closeActions(){$('table-menu').open=false;}
function closeDialogs(){closeActions();for(const name of ['return-dialog','exit-dialog','help-dialog'])if($(name).open)$(name).close();}
function clearFrame(){unbindFrame?.();unbindFrame=null;frameCode='';$('game-frame').removeAttribute('src');$('frame-loading').classList.remove('hide');}
function stop(leave=false){generation++;room?.close({leave});room=null;model=null;identity=null;connected=false;launching=returning=false;tableFeedback='';clearFrame();}
function exit(){const old=code;stop(true);if(old)clearPartySession(old);code='';attempt=null;history.replaceState(null,'',location.pathname+location.search);closeDialogs();notice();text('connection-status','');$('retry').classList.add('hide');show('menu');}
function command(type,extra={}){return Boolean(room&&connected&&room.send({type,...extra}));}
function capacity(game){const count=players().length;return count>=game.min&&count<=game.max;}
function requestReturn(){
  closeActions();if(!model?.current||returning)return;
  if(!connected){text('table-hint','Reconectando… Aguarde para escolher outro jogo.');return;}
  if(!isLeader()){tableFeedback='Peça ao líder para escolher outro jogo para a turma.';text('table-hint',tableFeedback);$('table-hint').scrollIntoView?.({block:'nearest'});return;}
  $('return-dialog').showModal();
}
function requestExit(){
  closeActions();if(players().length<=1){exit();return;}
  text('exit-description',model?.current?.participants?.includes(identity?.id)?'Ao sair, a partida atual será encerrada. A turma poderá escolher outro jogo.':isLeader()?'Você sairá da turma. Outra pessoa será o líder e a turma poderá continuar junta.':'Você sairá da turma. As outras pessoas poderão continuar juntas.');
  $('exit-dialog').showModal();
}
function renderPicker(){
  const select=$('game-choice');for(const option of select.children){const game=getPartyGame(option.value);option.disabled=!game||!capacity(game);if(!option.value)option.textContent=players().length<2?'Aguarde mais uma pessoa':'Escolha um jogo.';}
  if(!getPartyGame(select.value)||!capacity(getPartyGame(select.value))){const next=PARTY_GAMES.find(capacity);select.value=next?.id||'';}
  select.disabled=!connected||!isLeader()||Boolean(model?.current)||launching;
  $('ludo-settings').hidden=select.value!=='ludo';
  $('ludo-mode').disabled=select.disabled;
  $('sinuca-settings').hidden=select.value!=='sinuca';
  $('sinuca-table-theme').disabled=select.disabled;
  $('sinal-settings').hidden=select.value!=='sinal-duplo';
  $('sinal-clock-settings').hidden=['flow','relay'].includes($('sinal-mode').value);
  $('sinal-mode').disabled=$('sinal-density').disabled=$('sinal-seconds').disabled=select.disabled;
  $('launch').disabled=select.disabled||online()!==players().length||!getPartyGame(select.value)||!capacity(getPartyGame(select.value));
  $('game-picker').classList.toggle('hide',!isLeader()||Boolean(model?.current));
}
function renderRoster(){
  const list=players();text('roster-title',lobbyParticipantSummary(list));
  $('roster').replaceChildren(...list.map((player,index)=>{
    const row=colors(make('li','lobby-player'),player.id,code),info=make('div','player-info'),avatar=make('span','player-avatar',String(index+1));avatar.setAttribute('aria-hidden','true');
    info.append(make('strong','player-name',player.name+(player.id===identity?.id?' (você)':'')),make('span','player-presence',playerPresenceLabel(player)));
    if(player.id===model.leaderId)info.append(make('small','player-leader','Líder da sala'));row.append(avatar,info);
    if(isLeader()&&!model.current&&!player.online&&player.id!==identity.id){const remove=make('button','sec','Remover');remove.type='button';remove.disabled=!connected;remove.setAttribute('aria-label','Remover '+player.name+' da turma');remove.onclick=()=>{if(command('remove',{playerId:player.id}))remove.disabled=true;};row.append(remove);}return row;
  }));
}
function renderButtons(){
  const ready=connected&&Boolean(model);for(const id of ['copy-code','copy-link','share-link','table-invite'])$(id).disabled=!ready;
  text('room-status',ready?'Sala pronta':connectionError?'Não conectado':model?'Reconectando…':'Conectando…');$('room-status').dataset.state=ready?'ready':connectionError?'error':'connecting';
  $('create-button').disabled=$('join-button').disabled=Boolean(room&&!model);
  $('return').disabled=!ready||!isLeader()||!model?.current||returning;
  $('confirm-return').disabled=$('return').disabled;
}
function render(){
  renderButtons();if(!model||!identity)return;
  renderRoster();renderPicker();
  const leader=players().find(player=>player.id===model.leaderId);text('leader-name',(leader?.name||'Jogador')+(isLeader()?' · você é o líder':' · líder da sala'));
  const current=model.current;
  if(current){
    let launch;try{launch=preparePartyGame({...model,code},identity);}catch(error){notice(error.message||'Não foi possível abrir o jogo. Tente novamente.',true);$('retry').classList.remove('hide');}
    if(launch){
      if(frameCode!==current.code)tableFeedback='';
      const gameName=getPartyGame(current.game)?.name||'Partida';
      $('table').dataset.game=current.game;
      show('table');text('game-name',current.game==='ludo'?gameName+(current.mode==='quick'?' · Rápido':' · Clássico'):gameName);text('table-hint',!connected?'Reconectando… Aguarde para trocar de jogo.':returning?'Encerrando a partida… A turma continua nesta sala.':tableFeedback);
      if(frameCode!==current.code){clearFrame();frameCode=current.code;unbindFrame=bindPartyFrame($('game-frame'),{code,onInteract:closeActions,onReturn:requestReturn,onExit:requestExit});$('frame-loading').classList.remove('hide');$('game-frame').src=launch.src;}
      return;
    }
    clearFrame();show('lobby');text('lobby-hint','A turma já está jogando. Você participa do próximo jogo.');return;
  }
  clearFrame();if(!$('exit-dialog').open)closeDialogs();show('lobby');
  text('lobby-hint',!connected?(connectionError?'Confira a conexão e tente novamente.':connectionStatusText('Reconectando…',{confirmed:Boolean(model)})):launching?'Preparando o jogo…':online()<players().length?'Há alguém ausente. Aguarde voltar.':players().length<2?'Convide mais uma pessoa para começar.':isLeader()?'Escolha um jogo. O convite continua o mesmo.':'Aguardando o líder escolher o jogo.');
}
function openRoom(name,roomCode='',saved=null){
  stop(false);connectionError='';const run=generation;code=roomCode||saved?.code||'';attempt={name,roomCode:code,saved};notice();joinError();closeDialogs();text('room-code',code);text('leader-name','Preparando a sala…');$('roster').replaceChildren();$('retry').classList.add('hide');show('lobby');renderButtons();
  try{localStorage.setItem('prisma_player_name',name);}catch{}
  room=connectParty({name,roomCode,saved,
    onIdentity:value=>{if(run===generation)identity=value;},
    onRoom:value=>{if(run!==generation)return;code=value;text('room-code',value);history.replaceState(null,'',location.pathname+location.search+'#'+value);},
    onState:value=>{if(run!==generation)return;if(value.removed||value.phase==='closed'||identity&&value.players&&!value.players.some(player=>player.id===identity.id&&!player.left)){const old=code;stop(false);if(old)clearPartySession(old);code='';attempt=null;history.replaceState(null,'',location.pathname+location.search);closeDialogs();show('menu');notice('Sua participação nesta sala foi encerrada.',true);return;}if(value.current?.code!==model?.current?.code){launching=returning=false;tableFeedback='';}model=value;render();},
    onConnection:value=>{if(run!==generation)return;connected=value;if(value){connectionRecovered();text('connection-status','');}else text('connection-status',connectionError?'':connectionStatusText('Reconectando…',{confirmed:Boolean(model)}));render();},
    onStatus:value=>{if(run===generation)text('connection-status',connected?'':connectionStatusText(value,{confirmed:Boolean(model)}));},
    onError:(message,details={})=>{if(run!==generation)return;text('connection-status','');connectionError=message;launching=returning=false;if(details.fatal){const failed=attempt,returnToJoin=Boolean(failed?.roomCode&&!model),old=code;stop(false);if(old)clearPartySession(old);code='';attempt=null;history.replaceState(null,'',location.pathname+location.search);closeDialogs();text('connection-status','');$('retry').classList.add('hide');renderButtons();if(returnToJoin){openJoin();$('join-code').value=failed.roomCode;$('join-name').value=failed.name;joinError(message);return;}show('menu');}else{$('retry').classList.remove('hide');render();}notice(message,true);},
    onSession:value=>{if(run===generation&&attempt)attempt.saved=value;}
  });renderButtons();
}
function openJoin(value=''){notice();joinError();$('join-code').value=value;$('code-field').classList.toggle('hide',Boolean(value));$('join-code').required=!value;text('join-badge',value);$('join-badge').classList.toggle('hide',!value);show('join');}
const pickerGuide=make('option','','Aguarde mais uma pessoa');pickerGuide.value='';pickerGuide.disabled=true;$('game-choice').append(pickerGuide);
for(const game of PARTY_GAMES){const option=make('option','',game.name+' · '+(game.min===game.max?game.max:game.min+'–'+game.max)+' pessoas');option.value=game.id;$('game-choice').append(option);}
mountTablePicker($('sinuca-table-theme'),$('sinuca-table-preview'));
$('create-menu').onclick=()=>{notice();show('setup');};$('join-menu').onclick=()=>openJoin();document.querySelectorAll('.back-menu').forEach(button=>button.onclick=()=>{notice();show('menu');});
$('setup-form').onsubmit=event=>{event.preventDefault();const name=$('name').value.trim();if(name)openRoom(name);};
$('join-form').onsubmit=event=>{event.preventDefault();const value=$('join-code').value.trim().toLowerCase();if(!validCode(value)){joinError('Confira o código: turma- seguido de sete letras ou números.');return;}const name=$('join-name').value.trim();if(name)openRoom(name,value,readPartySession(value));};
$('game-choice').onchange=renderPicker;$('sinal-mode').onchange=renderPicker;$('launch').onclick=()=>{
  if($('launch').disabled)return;
  const game=$('game-choice').value;
  const selection={game};
  if(game==='ludo')selection.config={mode:$('ludo-mode').value};
  if(game==='sinuca')selection.config={tableTheme:$('sinuca-table-theme').value};
  if(game==='sinal-duplo'){
    const mode=$('sinal-mode').value;
    selection.config={mode,density:Number($('sinal-density').value),seconds:mode==='flow'?60:mode==='relay'?20:Number($('sinal-seconds').value)};
  }
  launching=command('launch',selection);render();
};
$('return').onclick=()=>{if(!$('return').disabled)requestReturn();};$('cancel-return').onclick=()=>$('return-dialog').close();$('confirm-return').onclick=()=>{if($('confirm-return').disabled||!isLeader()||!connected||!model?.current)return;returning=command('return');$('return-dialog').close();render();};
document.querySelectorAll('.leave').forEach(button=>button.onclick=requestExit);$('confirm-exit').onclick=exit;$('cancel-exit').onclick=()=>$('exit-dialog').close();
$('help').onclick=()=>$('help-dialog').showModal();$('close-help').onclick=()=>$('help-dialog').close();
async function copy(value,success){if(window.PrismaCopy)return window.PrismaCopy(value,{success});try{await navigator.clipboard.writeText(value);text('invite-feedback',success);if(model?.current)text('table-hint',success);}catch{notice('Não foi possível copiar. Use o código da sala.',true);}}
$('copy-code').onclick=()=>{if(connected&&code)void copy(code,'Código copiado!');};$('copy-link').onclick=$('table-invite').onclick=()=>{closeActions();if(connected&&code)void copy(link(),'Convite copiado!');};
$('share-link').onclick=()=>{if(connected&&code)void window.PrismaInvite?.share({url:link(),title:'Sala da turma · Prisma',text:'Entre na nossa turma para jogar no Prisma.',copy:()=>copy(link(),'Convite copiado!')});};
$('retry').onclick=()=>{if(room)room.reconnect();else if(attempt)openRoom(attempt.name,attempt.roomCode,attempt.saved);};
$('game-frame').addEventListener('load',()=>{if(frameCode)$('frame-loading').classList.add('hide');});
for(const button of document.querySelectorAll('.theme-toggle'))button.onclick=()=>{closeActions();const dark=document.documentElement.dataset.theme==='dark'||!document.documentElement.dataset.theme&&matchMedia('(prefers-color-scheme:dark)').matches;const theme=dark?'light':'dark';document.documentElement.dataset.theme=theme;try{localStorage.setItem('prisma_theme',theme);}catch{}try{const root=$('game-frame').contentDocument?.documentElement;if(root)root.dataset.theme=theme;}catch{}};
document.addEventListener('click',event=>{if(!event.target.closest?.('#table-menu'))closeActions();});
document.addEventListener('keydown',event=>{if(event.key==='Escape'&&$('table-menu').open){closeActions();$('table-menu').querySelector('summary')?.focus();}});
try{const name=localStorage.getItem('prisma_player_name')||'';$('name').value=$('join-name').value=name;}catch{}
function openLocationInvite(){
  const invitation=location.hash.slice(1).toLowerCase();
  if(room||!validCode(invitation))return false;
  const saved=readPartySession(invitation);
  if(saved)openRoom(saved.name||$('name').value,invitation,saved);
  else openJoin(invitation);
  return true;
}
if(!openLocationInvite())show('menu');
addEventListener('hashchange',openLocationInvite);
addEventListener('online',()=>room?.resume());addEventListener('pageshow',()=>room?.resume());document.addEventListener('visibilitychange',()=>{if(!document.hidden)room?.resume();});
