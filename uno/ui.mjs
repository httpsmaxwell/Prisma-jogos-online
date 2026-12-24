import {playerPresenceLabel,connectionStatusText} from '../prisma-connection.mjs';
import {createLobbyPlayerColors,lobbyParticipantSummary} from '../prisma-lobby-players.mjs';
const colorLobbyPlayer=createLobbyPlayerColors();
const lobbyPresence=playerPresenceLabel;
function lobbyStatus(label,state){
  const badge=$('room-status');
  badge.textContent=label;
  badge.dataset.state=state;
}

import {createUno,sortHand} from './game.mjs';
import {chooseBotMove} from './bot.mjs';
import {connectUno,readUnoSession,clearUnoSession,requiresPeer} from './online.mjs';
const $=id=>document.getElementById(id),esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const labels={skip:'⊘',reverse:'⇄',draw2:'+2',draw4:'+4',wild:'◆'},colorNames={red:'Vermelho',yellow:'Amarelo',green:'Verde',blue:'Azul'};
let mode='online',room=null,engine=null,model=null,identity=null,code='',connected=false,selected=null,botTimer=null,resultTimer=null,shownResult=null,attempt=null,generation=0,handKey='',screen='menu',celebration=null,unoArmed=false,lastTopId=null,wasMyTurn=false;
let serverClockOffset=0;
let connectionError='';
const baseTitle=document.title,shapes={red:'●',yellow:'■',green:'▲',blue:'★'};

let soundEnabled=true,audioContext=null,effectMatch='',effectSeq=0,historyKey='';
const activeFlights=new Set(),effectTimers=new Set();
try{soundEnabled=localStorage.getItem('prisma_uno_sound')!=='0';}catch{}
const activeAudio = new Set();
function actionPeak(){const value=Number(window.PrismaFeedback?.audio?.actionPeak)||.05,limit=Number(window.PrismaFeedback?.audio?.maxPeak)||.10;return Math.min(.10,Math.max(.0001,limit),Math.max(.0001,value));}
function stopAudio(){for(const voice of activeAudio){try{voice.stop();voice.disconnect();}catch{}}activeAudio.clear();}
document.addEventListener('visibilitychange',()=>{if(document.hidden)stopAudio();});
function soundButton(){const b=$('sound-btn');b.textContent=soundEnabled?'🔊':'🔇';b.setAttribute('aria-pressed',String(soundEnabled));b.setAttribute('aria-label',soundEnabled?'Desativar som do jogo':'Ativar som do jogo');}
function unlockAudio(){if(!soundEnabled)return;try{const Audio=window.AudioContext||window.webkitAudioContext;if(!Audio)return;audioContext??=new Audio();if(audioContext.state==='suspended')void audioContext.resume().catch(()=>{});}catch{}}
function tone(kind){if(!soundEnabled||document.hidden)return;unlockAudio();if(!audioContext||audioContext.state!=='running')return;try{const t=audioContext.currentTime,o=audioContext.createOscillator(),g=audioContext.createGain();o.type=kind==='draw'?'triangle':'sine';o.frequency.setValueAtTime(kind==='draw'?480:720,t);o.frequency.exponentialRampToValueAtTime(kind==='draw'?250:460,t+.10);g.gain.setValueAtTime(.0001,t);g.gain.exponentialRampToValueAtTime(actionPeak(),t+.012);g.gain.exponentialRampToValueAtTime(.0001,t+.13);o.connect(g);g.connect(audioContext.destination);activeAudio.add(o);o.start(t);o.stop(t+.15);o.onended=()=>{activeAudio.delete(o);o.disconnect();g.disconnect();};}catch{}}
soundButton();$('sound-btn').onclick=()=>{soundEnabled=!soundEnabled;if(!soundEnabled)stopAudio();try{localStorage.setItem('prisma_uno_sound',soundEnabled?'1':'0');}catch{}soundButton();if(soundEnabled)unlockAudio();};
document.addEventListener('pointerdown',unlockAudio,{capture:true,passive:true});document.addEventListener('keydown',unlockAudio,{capture:true});
function reducedMotion(){return matchMedia('(prefers-reduced-motion: reduce)').matches||document.documentElement.classList.contains('prisma-reduce-motion');}
function scheduleEffect(fn,ms){const t=setTimeout(()=>{effectTimers.delete(t);fn();},ms);effectTimers.add(t);return t;}
function resetEffects(){for(const a of activeFlights)a.cancel();activeFlights.clear();for(const t of effectTimers)clearTimeout(t);effectTimers.clear();document.querySelectorAll('.uno-flight,.uno-confetti').forEach(e=>e.remove());if($('discard'))$('discard').style.opacity='';effectMatch='';effectSeq=0;historyKey='';}
function renderHistory(){const items=model.history||[],key=model.matchId+':'+items.length;if(key===historyKey)return;historyKey=key;$('history-count').textContent='· '+items.length;const fragment=document.createDocumentFragment();for(const entry of [...items].reverse()){const row=document.createElement('li'),text=document.createElement('span'),time=document.createElement('time');text.textContent=entry.text;time.textContent=Number.isFinite(entry.at)?new Date(entry.at).toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'}):'';row.append(text,time);fragment.append(row);}$('history-list').replaceChildren(fragment);}
function prepareEffects(){const log=model.history||[],last=log.at(-1);if(effectMatch!==model.matchId){effectMatch=model.matchId;effectSeq=last?.seq||0;return null;}if(!last||last.seq<=effectSeq)return null;const recent=log.filter(e=>e.seq>effectSeq);effectSeq=last.seq;if(document.hidden||recent.length>6)return null;const event=[...recent].reverse().find(e=>['play','draw','catch','uno'].includes(e.type));if(!event)return null;const targetId=event.type==='catch'?event.targetId:event.actorId;const opponent=[...document.querySelectorAll('[data-player]')].find(e=>e.dataset.player===targetId);const own=targetId===identity.id;const source=own&&event.card?[...$('hand').querySelectorAll('[data-card]')].find(e=>e.dataset.card===event.card.id):null;return {event,own,source:(source||opponent||$('hand')).getBoundingClientRect()};}
function fly(html,from,to,{hideDiscard=false}={}){if(reducedMotion())return;const node=document.createElement('div');node.className='uno-flight';node.setAttribute('aria-hidden','true');node.innerHTML=html;const width=to.width||76,height=to.height||112;Object.assign(node.style,{position:'fixed',left:to.left+'px',top:to.top+'px',width:width+'px',height:height+'px'});document.body.append(node);if(hideDiscard)$('discard').style.opacity='0';const dx=from.left+from.width/2-(to.left+width/2),dy=from.top+from.height/2-(to.top+height/2);const animation=node.animate([{transform:'translate3d('+dx+'px,'+dy+'px,0) rotate(-9deg) scale(.88)',opacity:.86,offset:0},{transform:'translate3d('+dx*.52+'px,'+(dy*.52-18)+'px,0) rotate(-4deg) scale(1.04)',opacity:1,offset:.56},{transform:'translate3d(0,0,0) rotate(0) scale(1)',opacity:1,offset:1}],{duration:480,easing:'cubic-bezier(.2,.8,.2,1)'});activeFlights.add(animation);animation.finished.catch(()=>{}).finally(()=>{activeFlights.delete(animation);node.remove();if(hideDiscard&&model?.top?.id===node.firstElementChild?.dataset.card)$('discard').style.opacity='';else if(hideDiscard)$('discard').style.opacity='';});}
function runEffects(plan){if(!plan)return;const {event,own,source}=plan;if(event.type==='play'&&event.card){tone('play');fly(cardHTML(event.card),source,$('discard').getBoundingClientRect(),{hideDiscard:true});if(['skip','reverse','draw2','draw4'].includes(event.card.value)&&!reducedMotion()){const a=$('table-info').animate([{transform:'scale(1)',opacity:1},{transform:'scale(1.08)',opacity:.8},{transform:'scale(1)',opacity:1}],{duration:360});activeFlights.add(a);a.finished.catch(()=>{}).finally(()=>activeFlights.delete(a));}}else if(event.type==='draw'||event.type==='catch'){tone('draw');const target=own?$('hand'):[...document.querySelectorAll('[data-player]')].find(e=>e.dataset.player===(event.type==='catch'?event.targetId:event.actorId));if(target){const r=target.getBoundingClientRect(),to={left:r.left+r.width/2-34,top:r.top+10,width:68,height:101};fly('<div class="uno-card card-back"><span class="back-mark">Prisma</span></div>',$('draw-pile').getBoundingClientRect(),to);}}else if(event.type==='uno'){tone('play');}}
function launchConfetti(){const layer=document.createElement('div');layer.className='uno-confetti';layer.setAttribute('aria-hidden','true');for(let i=0;i<(reducedMotion()?18:64);i++){const piece=document.createElement('i');piece.style.setProperty('--x',(Math.random()*100)+'vw');piece.style.setProperty('--drift',((Math.random()-.5)*180)+'px');piece.style.setProperty('--delay',(Math.random()*.25)+'s');piece.style.setProperty('--spin',((Math.random()-.5)*1000)+'deg');piece.style.background=['#ed343a','#ffda16','#19a45b','#287ce9'][i%4];if(reducedMotion())piece.style.top=(20+Math.random()*50)+'vh';layer.append(piece);}document.body.append(layer);scheduleEffect(()=>layer.remove(),2100);}

function connectionRecovered(){if(connectionError&&$('notice').textContent===connectionError)notice();connectionError='';if(connected)$('retry').classList.add('hide');}
function notice(msg='',error=false){$('notice').textContent=msg;$('notice').classList.toggle('error',error);}
function show(id,remember=true){
  const changed = screen !== id;
  if (changed && remember) history.pushState({unoScreen:id},'',location.pathname+location.search+(code?'#'+code:''));
  screen = id;
  document.body.classList.toggle('uno-playing',id==='game');
  for (const name of ['menu','setup','join','lobby','game']) $(name).classList.toggle('hide',name!==id);
  if (changed && id === 'game' && document.scrollingElement) document.scrollingElement.scrollTop = 0;
}
function setName(value){try{localStorage.setItem('prisma_name',value);}catch{}}
function name(input){const value=$(input).value.trim().slice(0,20)||'Jogador';setName(value);return value;}
function leader(){return model?.leaderId===identity?.id;}
function envelope(type,extra={}){return {type,matchId:model?.matchId,roundId:model?.roundId,round:model?.round,...extra};}
function send(type,extra={}){if(!model)return;const cmd=envelope(type,extra);if(mode==='computer'){const result=engine.dispatch(identity.id,cmd);if(!result.ok)notice(result.error,true);else notice();updateLocal();return result.ok;}const ok=room?.send(cmd);if(!ok)notice('Não foi possível enviar. Aguarde a conexão e tente novamente.',true);return ok;}
function closeSession(){generation++;resetEffects();clearTimeout(botTimer);clearTimeout(resultTimer);celebration?.remove();celebration=null;botTimer=resultTimer=null;shownResult=null;connectionError='';room?.close();room=null;engine=null;model=null;connected=false;handKey='';selected=null;unoArmed=false;lastTopId=null;wasMyTurn=false;document.title=baseTitle;for(const id of ['color-dialog','result-dialog','exit-dialog'])if($(id).open)$(id).close();}
function leave(){const old=code,transport=room;room=null;closeSession();try{transport?.leave();}catch{}document.body.classList.remove('uno-playing');if(old)clearUnoSession(old);code='';identity=null;$('connection-status').textContent='';$('retry').classList.add('hide');notice();history.replaceState({unoScreen:'menu'},'',location.pathname);show('menu',false);}
function chooseAnotherGame(event){
 if(event.defaultPrevented||event.button>0||event.ctrlKey||event.metaKey||event.shiftKey||event.altKey)return;
 event.preventDefault();if(model?.phase!=='finished')return;
 const target=event.currentTarget.href;leave();location.href=target;
}
function startComputer(){try{localStorage.setItem('prisma_uno_bots',$('bot-count').value);localStorage.setItem('prisma_uno_level',$('bot-level').value);}catch{}closeSession();mode='computer';code='';identity={id:'human'};engine=createUno({leader:{id:'human',name:name('name')}});engine.dispatch('human',{type:'configure',config:{mode:'computer'}});for(let i=1;i<=Number($('bot-count').value);i++)engine.dispatch('bot'+i,{type:'join',name:'Computador '+i});engine.dispatch('human',{type:'start'});connected=true;updateLocal();}
function updateLocal(){model=engine.view(identity.id);render();clearTimeout(botTimer);if(model.phase==='playing'&&model.turnId!==identity.id)botTimer=setTimeout(botMove,900+Math.random()*600);}
function botMove(){if(!engine||mode!=='computer'||model.phase!=='playing')return;const id=model.turnId,v=engine.view(id),base={matchId:v.matchId,roundId:v.roundId,round:v.round},move=chooseBotMove(v,{difficulty:$('bot-level').value});if(move.catch)engine.dispatch(id,{...base,type:'catch'});engine.dispatch(id,{...base,...move.cmd});updateLocal();}
function openRoom(playerName,roomCode='',saved=null){closeSession();$('invite-feedback').textContent='';$('leader-name').textContent='Preparando a sala…';$('roster-title').textContent='Quem já chegou';$('roster').replaceChildren();mode='online';code=roomCode||saved?.code||'';identity=saved?.identity||null;attempt={playerName,roomCode,saved};const run=generation;show('lobby');notice();$('connection-status').textContent='Conectando à sala…';buttons();if(requiresPeer&&typeof window.Peer!=='function'){notice('A conexão ainda está carregando. Aguarde e tente novamente.',true);$('retry').classList.remove('hide');return;}
room=connectUno({name:playerName,roomCode,saved,onIdentity:value=>{if(run===generation)identity=value;},onRoom:value=>{if(run!==generation)return;code=value;history.replaceState({unoScreen:'lobby'},'',location.pathname+'#'+code);buttons();},onState:value=>{if(run!==generation)return;if(identity&&value.players&&!value.players.some(p=>p.id===identity.id)){room?.close({leave:false});room=null;leave();notice('O líder encerrou sua participação. Você pode voltar no lobby de uma nova partida.',true);return;}model=value;if(Number.isFinite(value.now))serverClockOffset=value.now-Date.now();render();},onConnection:value=>{if(run!==generation)return;connected=value;if(value){connectionRecovered();$('connection-status').textContent='';}else $('connection-status').textContent=connectionError?'':connectionStatusText('Reconectando…',{confirmed:Boolean(model)});buttons();if(model)render();},onSession:value=>{if(run===generation){identity=value.identity;code=value.code;}},onStatus:value=>{if(run===generation)$('connection-status').textContent=connected&&!String(value).startsWith('Um jogador')?'':connectionStatusText(value,{confirmed:Boolean(model)});},onError:(value,details={})=>{if(run!==generation)return;$('connection-status').textContent='';if(details.fatal){const failedCode=code,failedName=attempt?.playerName||playerName;closeSession();attempt=null;code='';identity=null;clearUnoSession(failedCode);$('code').value=failedCode;$('guest-name').value=failedName;$('code-field').classList.remove('hide');$('join-badge').classList.add('hide');$('retry').classList.add('hide');history.replaceState({unoScreen:'join'},'',location.pathname+location.search);show('join',false);notice(value,true);return;}connectionError=value;if(!connected)lobbyStatus('Não conectado','error');notice(value,true);$('retry').classList.remove('hide');},onRecovered:()=>{if(run===generation)connectionRecovered();}});}
function openJoin(invite=''){
  $('code').value=invite;
  $('code-field').classList.toggle('hide',Boolean(invite));
  $('join-badge').textContent='Convite: '+invite;
  $('join-badge').classList.toggle('hide',!invite);
  show('join');
}
function url(){return location.origin+location.pathname+'#'+code;}
function buttons(){
  const roomReady=connected&&/^uno-[a-z0-9]{7}$/.test(code);
  $('room-code').textContent=code||'Preparando a sala…';
  for(const id of ['copy','invite','copy-code','qr'])$(id).disabled=!roomReady;
  lobbyStatus(roomReady?'Sala pronta':connectionError?'Não conectado':model?'Reconectando…':'Conectando…',roomReady?'ready':connectionError?'error':'connecting');
  $('retry').classList.toggle('hide',roomReady||!connectionError);

  const players=(model?.players||[]).filter(player=>!player.left);
  $('start').disabled=!roomReady||!leader()||model?.phase!=='lobby'||players.length<2||players.some(player=>!player.online);
}
function cardHTML(card,{button=false,disabled=false,selected:isSelected=false,playable=false,drop=false}={}){const tag=button?'button':'div',wild=card.color==='wild',label=labels[card.value]||card.value,description=wild?(card.value==='draw4'?'Coringa comprar quatro':'Coringa'):colorNames[card.color]+' '+({skip:'bloquear',reverse:'inverter',draw2:'comprar duas'}[card.value]||card.value),face=card.value==='wild'?'':esc(label);return `<${tag} class="uno-card ${card.color}${isSelected?' selected':''}${playable?' playable':''}${drop?' drop':''}" data-card="${esc(card.id)}" aria-label="${esc(description)}"${button?' type="button"':''}${button&&disabled?' disabled':''}><span class="corner tl" aria-hidden="true">${esc(label)}</span><span class="oval" aria-hidden="true"><span class="face">${face}</span>${wild?'':`<span class="shape">${shapes[card.color]}</span>`}</span><span class="corner br" aria-hidden="true">${esc(label)}</span></${tag}>`;}
function context(){const own=model.players.find(p=>p.id===identity.id),turnPlayer=model.players.find(p=>p.id===model.turnId),paused=model.players.some(p=>!p.online),myTurn=model.turnId===identity.id&&model.phase==='playing'&&!paused&&connected;return {own,turnPlayer,paused,myTurn};}
function handHint({own,turnPlayer,paused,myTurn}){if(model.phase!=='playing')return '';if(!connected)return connectionStatusText('Reconectando…',{confirmed:true});if(paused)return 'Partida pausada. Aguarde todos voltarem para jogar.';if(!myTurn)return own?.count===1&&model.unoId===identity.id?'Chame UNO antes que te denunciem!':'Vez de '+(turnPlayer?.name||'jogador')+'.';if(model.drawn)return 'Você comprou uma carta que serve. Jogue-a ou passe a vez.';if(model.pending)return model.playableIds.length?'Compra acumulada de '+model.pending+': responda com uma carta destacada ou compre.':'Nenhuma carta responde. Compre as '+model.pending+' cartas.';if(selected)return 'Toque de novo na carta para jogar.';if(!model.playableIds.length)return 'Nenhuma carta serve. Compre uma do monte.';return own?.count===2?'Dica: toque em UNO! antes de jogar a penúltima carta.':'Toque numa carta destacada para jogar.';}
function render(){if(!model||!identity)return;const effectPlan=prepareEffects();buttons();renderAbsences();if(model.phase==='lobby'){clearTimeout(resultTimer);celebration?.remove();celebration=null;resultTimer=null;shownResult=null;if($('result-dialog').open)$('result-dialog').close();show('lobby');$('leader-name').textContent=(model.players.find(p=>p.id===model.leaderId)?.name||'Líder')+(leader()?' · você é o líder':' · líder da sala');const players=model.players.filter(player=>!player.left);$('roster-title').textContent=lobbyParticipantSummary(players);
const roster=players.map((player,index)=>{
  const row=document.createElement('li');row.className='lobby-player'+(player.online?'':' offline');
  colorLobbyPlayer(row,player.id,code);
  row.innerHTML=`<span class="player-avatar" aria-hidden="true">${index+1}</span><span class="player-info"><strong class="player-name">${esc(player.name)}${player.id===identity.id?' (você)':''}</strong><span class="player-presence">${lobbyPresence(player)}</span>${player.id===model.leaderId?'<small class="player-leader">Líder da sala</small>':''}</span>`;
  return row;
});$('roster').replaceChildren(...roster);
    $('start-hint').textContent=!connected?(connectionError?'Confira a conexão e tente novamente.':connectionStatusText('Reconectando…',{confirmed:Boolean(model)})):players.length<2?'Compartilhe o convite para chamar alguém.':players.some(player=>!player.online)?'Aguardando participantes ausentes.':leader()?'Todos chegaram. Toque em Iniciar partida.':'Aguardando o líder iniciar.';return;}
show('game');$('mode-label').textContent=mode==='computer'?'Contra o computador':'Online';const ctx=context(),{own,turnPlayer,paused,myTurn}=ctx;
if(selected&&(!myTurn||!model.playableIds.includes(selected)))selected=null;if(!(own?.count===2&&myTurn))unoArmed=false;
$('opponents').innerHTML=model.players.filter(p=>p.id!==identity.id).map(p=>`<div data-player="${esc(p.id)}" class="opponent ${p.id===model.turnId&&model.phase==='playing'&&connected&&!paused?'active':''}${p.count===1?' uno':''}"><strong>${esc(p.name)}</strong><span class="mini" aria-hidden="true">${'<i></i>'.repeat(Math.min(p.count,6))}</span><small>${p.count} carta${p.count===1?'':'s'}${p.count===1?' · <span class="alert">UNO!</span>':''}${!p.online||p.left?' · '+playerPresenceLabel(p):''}</small>${model.rematchVotes.includes(p.id)?'<small>Revanche aceita</small>':''}</div>`).join('');
$('turn').textContent=model.phase==='finished'?model.message:!connected?'Reconectando…':paused?'Partida pausada':myTurn?'Sua vez':'Vez de '+(turnPlayer?.name||'jogador');$('turn').classList.toggle('mine',myTurn);
const topId=model.top?.id,dropped=topId&&topId!==lastTopId&&lastTopId!==null;lastTopId=topId||null;$('discard').innerHTML=model.top?cardHTML(model.top,{drop:dropped}):'';$('discard-wrap').className='discard-wrap c-'+model.color;
const dirIcon=model.direction===1?'↻':'↺';$('table-info').innerHTML=`<span class="chip c-${esc(model.color)}"><i></i>${colorNames[model.color]}</span><span>${dirIcon} ${model.direction===1?'Sentido horário':'Sentido anti-horário'}</span>${model.pending?`<span class="stack">+${model.pending} acumulado</span>`:''}`;
$('message').textContent=model.message;$('count').textContent='· '+(own?.count||0)+' carta'+(own?.count===1?'':'s');
$('draw-pile').innerHTML=`<span class="back-mark">Prisma</span><span class="pile-count" aria-hidden="true">${model.deckCount}</span>`;$('draw-pile').setAttribute('aria-label','Comprar carta. Monte com '+model.deckCount);$('draw-pile').classList.toggle('draw-hint',myTurn&&!model.drawn&&!model.playableIds.length);
const sorted=sortHand(model.hand),key=JSON.stringify([sorted.map(c=>c.id),model.playableIds,myTurn,selected,model.phase]);if(key!==handKey){handKey=key;$('hand').innerHTML=sorted.map(c=>{const ok=myTurn&&model.playableIds.includes(c.id);return cardHTML(c,{button:true,disabled:!ok,playable:ok,selected:selected===c.id});}).join('');}
$('hand-hint').textContent=handHint(ctx);renderHistory();runEffects(effectPlan);
for(const id of ['draw','draw-pile'])$(id).disabled=!myTurn||!!model.drawn;$('draw').textContent=model.pending?'Comprar '+model.pending+' cartas':'Comprar carta';$('pass').classList.toggle('hide',!myTurn||!model.drawn);$('pass').disabled=!myTurn||!model.drawn;for(const id of ['draw','draw-pile','pass','uno','catch'])$(id).setAttribute('aria-describedby','hand-hint');
const needsUno=own?.count===1&&model.unoId===identity.id&&model.phase==='playing'&&connected&&!paused,canArm=own?.count===2&&myTurn;$('uno').disabled=!(needsUno||canArm);$('uno').classList.toggle('pulse',needsUno);$('uno').setAttribute('aria-pressed',String(unoArmed));$('uno').textContent=unoArmed?'UNO! ✓':own?.count===1&&!needsUno&&model.phase==='playing'?'UNO ✓':'UNO!';
$('catch').disabled=!connected||paused||model.phase!=='playing';$('catch').classList.toggle('hide',!model.unoId||model.unoId===identity.id||model.phase!=='playing');$('show-result').classList.toggle('hide',model.phase!=='finished');
if(myTurn&&!wasMyTurn){if(soundEnabled&&!document.hidden)try{navigator.vibrate?.(35);}catch{}}wasMyTurn=myTurn;document.title=myTurn&&document.hidden?'● Sua vez · '+baseTitle:baseTitle;
if(model.phase==='finished'){renderResult();if(shownResult!==model.matchId&&!resultTimer)startEnding();}else{clearTimeout(resultTimer);celebration?.remove();celebration=null;resultTimer=null;shownResult=null;if($('result-dialog').open)$('result-dialog').close();}}
function renderResult(){
 const players=model.players.filter(player=>!player.left),winner=players.find(player=>player.id===model.winnerId),votes=model.rematchVotes||[];
 $('result-title').textContent=!model.winnerId?'Empate':model.winnerId===identity.id?'Você venceu!':(winner?.name||'Jogador')+' venceu!';
 $('result-text').textContent=model.finishReason==='departure'?'A partida terminou pela saída dos adversários.':model.finishReason==='empty-deck'?'O monte acabou e a mesa ficou sem jogadas.':model.winnerId===identity.id?'Sua mão ficou vazia. Boa partida!':'A última carta foi jogada. Vamos para outra?';
 const pending=players.filter(player=>!votes.includes(player.id));
 const progress=(players.length-pending.length)+' de '+players.length+' aceitaram'+(pending.length?' · Falta: '+pending.map(player=>player.name+(!player.online?' (ausente)':'')).join(', '):'');
 $('rematch-status').textContent=!connected?'Reconectando… Aguarde para confirmar a revanche.':players.length<2?'Não há adversários para a revanche. Escolha outro jogo ou saia da partida.':progress;
 $('rematch').disabled=players.length<2||votes.includes(identity.id)||!connected;
}
$('result-home').onclick=chooseAnotherGame;
function startEnding(){
 const key=model.matchId;
 resultTimer=setTimeout(()=>{if(!model||model.matchId!==key||model.phase!=='finished')return;celebration=document.createElement('div');celebration.className='pm-celebration '+(!model.winnerId?'pm-draw':model.winnerId===identity.id?'pm-win':'pm-loss');celebration.setAttribute('role','status');const emblem=document.createElement('span');emblem.className='pm-emblem';emblem.textContent=!model.winnerId?'🤝':model.winnerId===identity.id?'★':'◇';const title=document.createElement('strong');title.textContent=$('result-title').textContent;celebration.append(emblem,title);document.body.append(celebration);if(model.winnerId&&!document.hidden)launchConfetti();
 resultTimer=setTimeout(()=>{resultTimer=null;celebration?.remove();celebration=null;shownResult=key;if(model?.matchId===key&&model.phase==='finished'&&!document.hidden&&!$('exit-dialog').open&&!$('result-dialog').open)$('result-dialog').showModal();},window.PrismaFeedback?.celebrationMs??2000);
 },window.PrismaFeedback?.lastMoveMs??1400);
}
function renderAbsences(){
 for(const target of ['lobby-absence','game-absence','result-absence']){
 const root=$(target);root.replaceChildren();if(mode!=='online'||!leader()||!connected)continue;
 for(const p of model.players.filter(p=>!p.online&&p.id!==identity.id)){
 const wait=model.phase!=='lobby'?Math.max(0,Math.ceil((30000-((Date.now()+serverClockOffset)-(p.offlineSince??model.now??Date.now())))/1000)):0;
 const row=document.createElement('div'),label=document.createElement('span'),button=document.createElement('button');row.className='absence-row';label.textContent=p.name+' · '+(wait?'Reconectando ('+wait+'s)':'Ausente');button.className='sec';button.textContent='Encerrar participação';button.disabled=wait>0;button.onclick=()=>{if(confirm('Encerrar a participação de '+p.name+'? A pessoa poderá voltar somente no lobby.'))send('remove',{playerId:p.id});};row.append(label,button);root.append(row);
 }
 }
}
setInterval(()=>{if(!document.hidden&&model&&identity&&mode==='online'&&connected&&leader()&&model.players.some(p=>!p.online&&p.id!==identity.id))renderAbsences();},1000);
function choose(cardId){const card=model?.hand.find(c=>c.id===cardId);if(!card)return;if(card.color==='wild'){selected=cardId;render();$('color-dialog').showModal();return;}if(selected!==cardId){selected=cardId;notice();render();return;}selected=null;notice();playCard(cardId);}
function playCard(cardId,color){const uno=unoArmed;unoArmed=false;send('play',color?{cardId,color,uno}:{cardId,uno});}
$('hand').onclick=e=>{const b=e.target.closest('[data-card]');if(b&&!b.disabled)choose(b.dataset.card);};
for(const b of document.querySelectorAll('[data-color]'))b.onclick=()=>{const cardId=selected;selected=null;$('color-dialog').close();if(cardId)playCard(cardId,b.dataset.color);};$('cancel-color').onclick=()=>{$('color-dialog').close();selected=null;render();};
$('online-menu').onclick=()=>{mode='online';$('computer-options').classList.add('hide');$('setup-title').textContent='Partida online';$('setup-help').textContent='De 2 a 6 jogadores. Compartilhe o convite depois de criar a sala.';$('create').textContent='Criar sala';show('setup');};$('computer-menu').onclick=()=>{mode='computer';$('computer-options').classList.remove('hide');$('setup-title').textContent='Contra o computador';$('setup-help').textContent='Escolha quantos adversários quer enfrentar.';$('create').textContent='Jogar';show('setup');};$('join-menu').onclick=()=>{code='';openJoin();};for(const b of document.querySelectorAll('.back-menu'))b.onclick=()=>show('menu');$('create').onclick=()=>mode==='computer'?startComputer():openRoom(name('name'));
$('enter').onclick=()=>{const value=$('code').value.trim().toLowerCase();if(!/^uno-[a-z0-9]{7}$/.test(value)){notice('Use uno- seguido de 7 letras ou números (11 caracteres no total).',true);return;}openRoom(name('guest-name'),value,readUnoSession(value));};$('start').onclick=()=>send('start');$('draw').onclick=$('draw-pile').onclick=()=>{selected=null;send('draw');};$('pass').onclick=()=>send('pass');$('uno').onclick=()=>{if(!model||!identity)return;const {own,myTurn}=context();if(own?.count===1)send('uno');else if(own?.count===2&&myTurn){unoArmed=!unoArmed;render();}};$('catch').onclick=()=>send('catch');
$('rematch').onclick=()=>{send('rematch');if(mode==='computer'&&engine){for(const p of model.players.filter(p=>p.id!==identity.id))engine.dispatch(p.id,{type:'rematch'});updateLocal();}};$('show-result').onclick=()=>{if(!$('result-dialog').open)$('result-dialog').showModal();};for(const id of ['leave-lobby','leave-game','leave-result'])$(id).onclick=()=>{if(model?.phase==='playing'||(mode==='online'&&model?.phase==='lobby'&&model.players.filter(player=>!player.left).length>1)){if(!$('exit-dialog').open)$('exit-dialog').showModal();return;}leave();};$('exit-confirm').onclick=()=>leave();$('exit-cancel').onclick=()=>$('exit-dialog').close();
async function copy(value, success='Link copiado!'){
  if(window.PrismaCopy)return window.PrismaCopy(value,{success});
  try{
    await navigator.clipboard.writeText(value);
    $('invite-feedback').textContent=success;
  }catch{
    $('invite-feedback').textContent='Cópia automática indisponível.';
    window.prompt('Copie e compartilhe:',value);
  }
}
$('copy').onclick=()=>{if(connected&&code)copy(url());};$('copy-code').onclick=()=>{if(connected&&code)copy(code,'Código copiado!');};$('invite').onclick=async()=>{
  if(!connected||!code)return;
  const invitation={title:'Uno · Prisma',text:'Vamos jogar Uno?',url:url(),copy};
  if(window.PrismaInvite?.share)await window.PrismaInvite.share(invitation);
  else await copy(invitation.url);
};
$('retry').onclick=()=>{if(room)room.reconnect();else if(attempt)openRoom(attempt.playerName,attempt.roomCode,attempt.saved);};for(const b of document.querySelectorAll('.theme-toggle'))b.onclick=()=>{const dark=document.documentElement.dataset.theme==='dark'||(!document.documentElement.dataset.theme&&matchMedia('(prefers-color-scheme:dark)').matches);const theme=dark?'light':'dark';document.documentElement.dataset.theme=theme;try{localStorage.setItem('prisma_theme',theme);}catch{}};
window.addEventListener('online',()=>room?.resume());window.addEventListener('pageshow',()=>room?.resume());document.addEventListener('visibilitychange',()=>{if(!document.hidden)room?.resume();if(model&&identity&&model.phase==='playing')document.title=context().myTurn&&document.hidden?'● Sua vez · '+baseTitle:baseTitle;});
window.addEventListener('popstate',e=>{const target=e.state?.unoScreen||'menu';if((room||engine)&&['lobby','game'].includes(screen)&&!['lobby','game'].includes(target)){leave();const next=['setup','join','menu'].includes(target)?target:'menu';history.replaceState({unoScreen:next},'',location.pathname);show(next,false);return;}show(['game','lobby'].includes(target)&&!model?'menu':target,false);});
$('qr').onclick=()=>{if(connected&&code)window.PrismaQR?.show(url(),$('qr'));};
try{const savedName=localStorage.getItem('prisma_name')||'';$('name').value=$('guest-name').value=savedName;}catch{}
let invite='';try{invite=decodeURIComponent(location.hash.slice(1)).toLowerCase();}catch{notice('O link de convite está inválido. Digite o código da sala.',true);}history.replaceState({unoScreen:'menu'},'',location.href);if(/^uno-[a-z0-9]{7}$/.test(invite)){code=invite;const saved=readUnoSession(invite);if(saved)openRoom(saved.name,invite,saved);else openJoin(invite);}

$('color-dialog').addEventListener('cancel',()=>{selected=null;if(model)render();});

try{const count=localStorage.getItem('prisma_uno_bots'),level=localStorage.getItem('prisma_uno_level');if(['1','2','3','4','5'].includes(count))$('bot-count').value=count;if(['easy','medium','hard'].includes(level))$('bot-level').value=level;}catch{}
