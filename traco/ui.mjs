import {playerPresenceLabel,connectionStatusText} from '../prisma-connection.mjs';
import {createLobbyPlayerColors,lobbyParticipantSummary} from '../prisma-lobby-players.mjs';
import {connectTrace,readTraceSession,clearTraceSession} from './online.mjs';

const $=id=>document.getElementById(id);
const make=(tag,cls='',text='')=>{const node=document.createElement(tag);node.className=cls;node.textContent=text;return node;};
const setText=(id,value)=>{const node=$(id),text=String(value??'');if(node.textContent!==text)node.textContent=text;};
const screens=['menu','setup','join','lobby','game'];
const colorPlayer=createLobbyPlayerColors();
const validCode=value=>/^traco-[a-z0-9]{7}$/.test(value||'');
let connectionError='';
let room=null,model=null,identity=null,code='',connected=false,generation=0,attempt=null,pendingConfig=null,configSent=false;
let serverOffset=0,shownResult='',screen='menu',drawRound='',choiceKey='',chatKey='',scoreKey='';
let color='#232321',eraser=false,pointer=null,active=null,pending=[],deferredAction=null,lastFlush=0;
let pendingGuesses=null;
// O canal rápido só antecipa o lápis. Os traços gravados no servidor continuam definitivos.
let liveSegment=0,liveSequence=0,lastLiveSend=0,remoteSequence=-1,liveArtist='',liveRevision=0,remoteStream='';
const retiredStreams=new Set();
const liveQueue=new Map(),remoteDrawing=new Map();
const canvas=$('drawing'),ctx=canvas.getContext('2d');
const link=()=>location.origin+location.pathname+'#'+code;
const isLeader=()=>Boolean(identity&&model?.leaderId===identity.id);
const isArtist=()=>Boolean(identity&&model?.artistId===identity.id);
const now=()=>Date.now()+serverOffset;
const ended=()=>['result','finished'].includes(model?.phase);
const canDraw=()=>connected&&isArtist()&&model?.phase==='drawing'&&now()<model.deadline&&!deferredAction;
const nameOf=id=>model?.players.find(player=>player.id===id)?.name||'Jogador';
const signature=stroke=>JSON.stringify(stroke);
function connectionRecovered(){if(connectionError&&$('notice').textContent===connectionError)notice();connectionError='';if(connected)$('retry').classList.add('hide');}
function notice(message='',error=false){setText('notice',message);$('notice').classList.toggle('hide',!message);$('notice').classList.toggle('error',error);}
function show(id){screen=id;screens.forEach(name=>$(name).classList.toggle('hide',name!==id));document.querySelector('main').classList.toggle('playing',id==='game');}
function saveName(name){try{localStorage.setItem('prisma_player_name',name);}catch{}}
function command(type,extra={}){
  if(!room||!connected||!model)return false;
  return room.send({type,matchId:model.matchId,roundId:model.roundId,round:model.round,...extra});
}
function closeDialogs(){for(const id of ['result-dialog','exit-dialog','clear-dialog'])if($(id).open)$(id).close();}
function clearLiveDrawing(){liveQueue.clear();remoteDrawing.clear();remoteSequence=-1;lastLiveSend=0;liveSegment=0;remoteStream='';retiredStreams.clear();}
function discardDrawing(){pointer=null;active=null;pending=[];deferredAction=null;lastFlush=0;clearLiveDrawing();}
function stopSession(leave=false){generation++;room?.close({leave});room=null;connected=false;model=null;identity=null;pendingConfig=null;configSent=false;pendingGuesses=null;discardDrawing();drawRound='';shownResult='';choiceKey=chatKey=scoreKey='';}
function exit(){const previous=code;stopSession(true);if(previous)clearTraceSession(previous);code='';attempt=null;closeDialogs();history.replaceState(null,'',location.pathname+location.search);notice();setText('connection-status','');$('retry').classList.add('hide');paintButtons();show('menu');}
function chooseAnotherGame(event){
  if(event.defaultPrevented||event.button>0||event.ctrlKey||event.metaKey||event.shiftKey||event.altKey)return;
  event.preventDefault();if(model?.phase!=='finished')return;
  const target=event.currentTarget.href;exit();location.href=target;
}
function configureIfNeeded(){
  if(!pendingConfig||configSent||!connected||!isLeader()||model?.phase!=='lobby')return;
  const matches=Object.keys(pendingConfig).every(key=>model.config[key]===pendingConfig[key]);
  if(matches){pendingConfig=null;return;}
  configSent=command('configure',{config:pendingConfig});
}
function openRoom(name,roomCode='',saved=null,config=null){
  stopSession(false);connectionError='';const run=generation;code=roomCode||saved?.code||'';attempt={name,roomCode:code,saved,config};pendingConfig=config;
  setText('room-code',code);setText('leader-name','Preparando a sala…');setText('roster-title','Quem já chegou');$('roster').replaceChildren();setText('invite-feedback','');$('retry').classList.add('hide');notice();show('lobby');paintButtons();saveName(name);
  room=connectTrace({name,roomCode,saved,
    onIdentity:value=>{if(run===generation)identity=value;},
    onRoom:value=>{if(run!==generation)return;code=value;setText('room-code',value);history.replaceState(null,'',location.pathname+location.search+'#'+code);paintButtons();},
    onState:value=>{
      if(run!==generation)return;
      if(value.removed||identity&&value.players&&!value.players.some(player=>player.id===identity.id&&!player.left)){stopSession(false);if(code)clearTraceSession(code);code='';attempt=null;history.replaceState(null,'',location.pathname+location.search);closeDialogs();show('menu');notice('Sua participação nesta sala foi encerrada.',true);return;}
      model=value;if(Number.isFinite(value.now))serverOffset=value.now-Date.now();
      if(pendingConfig&&Object.keys(pendingConfig).every(key=>value.config[key]===pendingConfig[key])){pendingConfig=null;configSent=false;}
      reconcileDrawing();render();configureIfNeeded();
    },
    onConnection:value=>{if(run!==generation)return;connected=value;if(value){connectionRecovered();setText('connection-status','');}else{setText('connection-status',connectionError?'':connectionStatusText('Reconectando…',{confirmed:Boolean(model)}));endStroke();clearLiveDrawing();}paintButtons();if(model)render();configureIfNeeded();},
    onDrawing:frame=>{if(run===generation)receiveDrawing(frame);},
    onStatus:value=>{if(run===generation)setText('connection-status',connected?'':connectionStatusText(value,{confirmed:Boolean(model)}));},
    onError:(message,details={})=>{if(run!==generation)return;pendingGuesses=null;paintGuessFeedback();setText('connection-status','');connectionError=message;if(details.fatal===true){const previous=code;stopSession(false);if(previous)clearTraceSession(previous);code='';attempt=null;history.replaceState(null,'',location.pathname+location.search);closeDialogs();paintButtons();show('menu');$('retry').classList.add('hide');setText('connection-status','');notice(message,true);return;}notice(message,true);$('retry').classList.remove('hide');if(pendingConfig)configSent=false;if(/traço|quadro atingiu|rodada mudou/i.test(String(message))){pending=[];active=null;pointer=null;deferredAction=null;paintDrawing();}},
    onRecovered:()=>{if(run!==generation)return;connectionRecovered();for(const item of pending)item.sent=false;},
    onSession:record=>{if(run===generation&&attempt)attempt.saved=record;}
  });
}
function reconcileDrawing(){
  const key=model.matchId+':'+model.roundId;
  if(drawRound!==key){discardDrawing();drawRound=key;shownResult='';choiceKey=chatKey='';}
  if(liveArtist!==model.artistId||liveRevision!==(model.drawingRevision||0)||model.phase!=='drawing'){clearLiveDrawing();liveArtist=model.artistId;liveRevision=model.drawingRevision||0;}
  const copies=new Map();for(const stroke of model.strokes||[]){const key=signature(stroke);copies.set(key,(copies.get(key)||0)+1);}
  pending=pending.filter(item=>{const key=signature(item.stroke),count=copies.get(key)||0;if(count){copies.set(key,count-1);return false;}return true;});
  for(const [key,item] of remoteDrawing){if((model.strokes||[]).some(stroke=>containsPreview(stroke,item.stroke)))remoteDrawing.delete(key);}
  if(!isArtist()||model.phase!=='drawing'){active=null;pointer=null;pending=[];deferredAction=null;}
}
function containsPreview(stroke,preview){return stroke.id===preview.id&&stroke.color===preview.color&&stroke.width===preview.width&&stroke.points.length>=preview.points.length&&preview.points.every((point,index)=>point[0]===stroke.points[index][0]&&point[1]===stroke.points[index][1]);}
function queuePreview(stroke,final=false){
  if(!stroke||!connected||!isArtist()||model?.phase!=='drawing')return;
  const key=stroke.id+':'+liveSegment;
  liveQueue.set(key,{matchId:model.matchId,roundId:model.roundId,artistId:identity.id,version:model.version,drawingRevision:model.drawingRevision||0,segment:liveSegment,final,stroke:{...stroke,points:stroke.points.map(point=>[...point])}});
  while(liveQueue.size>32)liveQueue.delete(liveQueue.keys().next().value);
  flushPreview();
}
function flushPreview(){
  if(!canDraw()||!liveQueue.size||Date.now()-lastLiveSend<80)return;
  const [key,frame]=liveQueue.entries().next().value;
  if(room?.previewDrawing?.({...frame,seq:liveSequence+1})){liveSequence++;lastLiveSend=Date.now();liveQueue.delete(key);}
}
function receiveDrawing(frame){
  if(!connected||!model||isArtist()||model.phase!=='drawing'||now()>=model.deadline||frame?.matchId!==model.matchId||frame.roundId!==model.roundId||frame.artistId!==model.artistId||(frame.drawingRevision||0)!==(model.drawingRevision||0)||!Number.isSafeInteger(frame.seq)||!Number.isInteger(frame.segment)||frame.segment<0||frame.segment>1999)return;
  const stroke=frame.stroke;
  if(!stroke||typeof stroke.id!=='string'||stroke.id.length>128||!/^#[a-f0-9]{6}$/i.test(stroke.color)||![2,5,10,18].includes(stroke.width)||!Array.isArray(stroke.points)||!stroke.points.length||stroke.points.length>100||!stroke.points.every(point=>Array.isArray(point)&&point.length===2&&point.every(value=>Number.isFinite(value)&&value>=0&&value<=1)))return;
  if(typeof frame.streamId!=='string'||!frame.streamId||retiredStreams.has(frame.streamId))return;
  if(remoteStream!==frame.streamId){if(remoteStream)retiredStreams.add(remoteStream);remoteStream=frame.streamId;remoteSequence=-1;while(retiredStreams.size>16)retiredStreams.delete(retiredStreams.values().next().value);}
  if(frame.seq<=remoteSequence)return;remoteSequence=frame.seq;
  if(!(model.strokes||[]).some(saved=>containsPreview(saved,stroke)))remoteDrawing.set(stroke.id+':'+frame.segment,{stroke,received:Date.now()});
  while(remoteDrawing.size>200)remoteDrawing.delete(remoteDrawing.keys().next().value);
  paintDrawing();
}
function paintButtons(){
  const ready=connected&&Boolean(code);for(const id of ['copy-code','share-link','copy-link'])$(id).disabled=!ready;
  $('create-button').disabled=$('join-button').disabled=Boolean(room&&!model&&!connected);
  const players=model?.players.filter(player=>player.online&&!player.left)||[];
  $('start').disabled=!ready||!isLeader()||model?.phase!=='lobby'||players.length<2||Boolean(pendingConfig);
  setText('room-status',ready?'Sala pronta':connectionError?'Não conectado':model?'Reconectando…':'Conectando…');$('room-status').dataset.state=ready?'ready':connectionError?'error':'connecting';
}
function renderLobby(){
  if(!$('exit-dialog').open)closeDialogs();show('lobby');setText('leader-name',nameOf(model.leaderId)+(isLeader()?' · você é o líder':' · líder da sala'));
  const players=model.players.filter(player=>!player.left);setText('roster-title',lobbyParticipantSummary(players));
  $('roster').replaceChildren(...players.map((player,index)=>{
    const row=colorPlayer(make('li','lobby-player'),player.id,code),info=make('div','player-info'),avatar=make('span','player-avatar',String(index+1));avatar.setAttribute('aria-hidden','true');
    info.append(make('strong','player-name',player.name+(player.id===identity.id?' (você)':'')),make('span','player-presence',playerPresenceLabel(player)));
    if(player.id===model.leaderId)info.append(make('small','player-leader','Líder da sala'));row.append(avatar,info);return row;
  }));
  const online=players.filter(player=>player.online).length;
  setText('start-hint',!connected?(connectionError?'Confira a conexão e tente novamente.':connectionStatusText('Reconectando…',{confirmed:Boolean(model)})):pendingConfig?'Salvando configuração…':online<2?'Convide mais uma pessoa para iniciar.':isLeader()?'Todos chegaram. Inicie quando quiser.':'Aguardando o líder iniciar.');
  setText('rules-summary',model.config.rounds+' rodada(s) · '+model.config.turnSeconds+' segundos por desenho · '+({easy:'Fácil',medium:'Médio',hard:'Difícil'}[model.config.difficulty]||'Médio'));
}
function renderChoices(){
  const visible=model.phase==='choosing'&&isArtist();$('word-choice').classList.toggle('hide',!visible);
  const unavailable=!connected||Boolean(model.deadline&&now()>=model.deadline);
  const key=model.roundId+':'+JSON.stringify(model.choices);
  if(key===choiceKey){for(const button of $('choices').children)button.disabled=unavailable;return;}choiceKey=key;
  $('choices').replaceChildren(...(model.choices||[]).map((choice,index)=>{
    const button=make('button','',choice.word);button.type='button';button.disabled=unavailable;button.setAttribute('aria-describedby','turn-title');button.append(make('small','',choice.category));button.onclick=()=>{if(!button.disabled&&command('choose',{index}))button.disabled=true;};return button;
  }));
}
function renderScores(){
  const key=JSON.stringify([model.ranking,model.artistId,model.guessedIds]);if(key===scoreKey)return;scoreKey=key;
  $('scores').replaceChildren(...(model.ranking||[]).map(player=>{const row=make('li'),label=make('span','player-label'+(player.id===model.artistId?' artist':model.guessedIds.includes(player.id)?' correct':''),player.name+(player.id===identity.id?' · você':'')+(player.id===model.artistId?' · desenhando':model.guessedIds.includes(player.id)?' · acertou':''));row.append(label,make('strong','',player.score+' pts'));return row;}));
}
function renderChat(){
  const messages=model.chat||[],key=messages.map(item=>item.id).join('|');if(key===chatKey)return;chatKey=key;
  const list=$('chat'),nearBottom=list.scrollHeight-list.scrollTop-list.clientHeight<60;
  const oldIds=new Set([...list.children].map(node=>node.dataset.messageId));
  const keep=new Set(messages.map(message=>message.id));for(const node of [...list.children])if(!keep.has(node.dataset.messageId))node.remove();
  for(const message of messages){if(oldIds.has(message.id))continue;const row=make('li',message.kind);row.dataset.messageId=message.id;if(message.name)row.append(make('strong','',message.name));row.append(make('span','',message.text));list.append(row);}
  if(nearBottom)list.scrollTop=list.scrollHeight;
}
function renderResult(){
  const key=model.matchId+':'+model.roundId+':'+model.phase;
  const winners=(model.ranking||[]).filter(player=>player.rank===1);
  setText('result-title',model.phase==='finished'?(winners.length===1?winners[0].name+' venceu!':winners.length?'Empate no primeiro lugar':'Partida encerrada'):'Fim do desenho');setText('result-word',(model.outcome==='artist-left'?'Quem desenhava saiu. ':'')+(model.word?'A palavra era '+model.word:''));
  $('ranking').replaceChildren(...(model.ranking||[]).map(player=>{const row=make('li');row.append(make('span','',player.rank+'º'),make('span','name',player.name),make('strong','',player.score+' pts'));return row;}));
  setText('next',model.phase==='finished'?'Jogar novamente':'Próximo desenho');$('next').disabled=!connected||!isLeader();setText('next-hint',!connected?'Reconectando… Aguarde para continuar.':!isLeader()?'Aguarde o líder continuar.':model.phase==='finished'?'Comece outra partida.':'Continue quando a turma terminar de conferir.');$('see-result').classList.remove('hide');
  $('result-home').hidden=model.phase!=='finished';
  if(shownResult===key)return;shownResult=key;if(!document.hidden&&!$('exit-dialog').open)$('result-dialog').showModal();
}
function reconcileGuesses(){
  if(!pendingGuesses)return;
  if(pendingGuesses.matchId!==model.matchId||pendingGuesses.roundId!==model.roundId||model.phase!=='drawing'||model.guessedIds.includes(identity.id)){pendingGuesses=null;return;}
  for(const message of model.chat||[]){
    if(pendingGuesses.knownIds.has(message.id)||message.playerId!==identity.id||message.kind!=='guess')continue;
    const index=pendingGuesses.texts.indexOf(message.text);
    if(index>=0)pendingGuesses.texts.splice(index,1);
  }
  pendingGuesses.knownIds=new Set((model.chat||[]).map(message=>message.id));
  if(!pendingGuesses.texts.length)pendingGuesses=null;
}
function paintGuessFeedback(){
  if(!model||!identity)return;
  const expired=Boolean(model.deadline&&now()>=model.deadline);
  setText('guess-hint',ended()?'Desenho encerrado. Confira os pontos.':!connected?'Reconectando… Aguarde para jogar.':expired?model.phase==='choosing'?'Tempo encerrado. Aguardando a palavra…':'Tempo encerrado. Aguarde o resultado.':model.phase==='choosing'?'Aguarde a escolha da palavra.':model.guessedIds.includes(identity.id)?'Você acertou! Aguarde o próximo desenho.':isArtist()?'Desenhe sem escrever a palavra.':pendingGuesses?'Enviando palpite…':'Envie seu palpite. Quanto antes acertar, mais pontos você ganha.');
}
function paintTurnFeedback(){
  if(!model||!identity)return;
  const artist=isArtist();
  setText('turn-title',ended()?'Desenho encerrado':!connected?'Reconectando…':model.deadline&&now()>=model.deadline?'Tempo encerrado':model.phase==='choosing'?(artist?'Sua vez. Escolha a palavra.':nameOf(model.artistId)+' está escolhendo…'):artist?'Sua vez de desenhar':nameOf(model.artistId)+' está desenhando');
  paintGuessFeedback();
}
function render(){
  paintButtons();if(!model||!identity)return;
  reconcileGuesses();
  if(model.phase==='lobby'){renderLobby();return;}
  show('game');setText('round-meta','Rodada '+model.round+' de '+model.config.rounds+' · Desenho '+model.turn+'/'+model.totalTurns);
  renderChoices();renderScores();renderChat();
  const artist=isArtist(),finished=ended(),correct=model.guessedIds.includes(identity.id);
  paintTurnFeedback();
  setText('word-hint',model.phase==='choosing'?'Três palavras para escolher.':artist||finished?model.word:(model.category?model.category+' · ':'')+(model.maskedWord||[]).map(letter=>letter??'_').join(' '));
  canvas.classList.toggle('drawable',canDraw());$('tools').classList.toggle('hide',!artist||model.phase!=='drawing');
  setText('canvas-message',model.phase==='choosing'?'Aguardando a escolha da palavra…':'');
  $('guess').disabled=$('guess-button').disabled=!connected||model.phase!=='drawing'||artist||correct||now()>=model.deadline;
  $('guess-form').classList.toggle('hide',artist||finished);
  for(const id of ['undo','clear','eraser','brush-width'])$(id).disabled=!canDraw();
  for(const button of $('colors').children)button.disabled=!canDraw();
  $('see-result').classList.toggle('hide',!finished);if(finished)renderResult();else if($('result-dialog').open)$('result-dialog').close();
  paintClock();paintDrawing();paintDrawingFeedback();
}
function paintClock(){
  if(!model)return;const seconds=Math.max(0,Math.ceil((model.deadline-now())/1000));setText('clock',model.deadline?Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0'):'—');$('clock').classList.toggle('warn',model.deadline>0&&seconds<=10);
  paintTurnFeedback();
  if(model.phase==='choosing')renderChoices();
  if(seconds===0&&model.deadline){canvas.classList.remove('drawable');$('guess').disabled=$('guess-button').disabled=true;for(const id of ['undo','clear','eraser','brush-width'])$(id).disabled=true;for(const button of $('colors').children)button.disabled=true;}
}
function paintDrawing(){
  const bounds=canvas.getBoundingClientRect();if(!bounds.width)return;
  const dpr=Math.min(window.devicePixelRatio||1,3),width=Math.max(1,Math.round(bounds.width*dpr)),height=Math.max(1,Math.round(bounds.width*.75*dpr));
  if(canvas.width!==width||canvas.height!==height){canvas.width=width;canvas.height=height;}
  ctx.setTransform(width/800,0,0,height/600,0,0);ctx.fillStyle='#ffffff';ctx.fillRect(0,0,800,600);ctx.lineCap=ctx.lineJoin='round';
  const draw=stroke=>{if(!stroke.points.length)return;ctx.strokeStyle=ctx.fillStyle=stroke.color;ctx.lineWidth=stroke.width;ctx.beginPath();ctx.moveTo(stroke.points[0][0]*800,stroke.points[0][1]*600);for(const [x,y]of stroke.points.slice(1))ctx.lineTo(x*800,y*600);if(stroke.points.length===1){ctx.arc(stroke.points[0][0]*800,stroke.points[0][1]*600,stroke.width/2,0,Math.PI*2);ctx.fill();}else ctx.stroke();};
  for(const stroke of model?.strokes||[])draw(stroke);
  for(const [key,item] of remoteDrawing){if(Date.now()-item.received>15000)remoteDrawing.delete(key);else draw(item.stroke);}
  for(const item of pending)draw(item.stroke);if(active)draw(active);
}
function point(event){const bounds=canvas.getBoundingClientRect();return [Math.max(0,Math.min(1,(event.clientX-bounds.left)/bounds.width)),Math.max(0,Math.min(1,(event.clientY-bounds.top)/bounds.height))].map(value=>Math.round(value*10000)/10000);}
function queueActive(continueStroke=false){if(!active?.points.length)return;const previous=active;queuePreview(previous,true);pending.push({stroke:{id:previous.id,color:previous.color,width:previous.width,points:previous.points.map(point=>[...point])},sent:false});active=continueStroke?{...previous,points:[[...previous.points.at(-1)]]}:null;if(continueStroke)liveSegment++;}
function endStroke(){if(pointer===null)return;queueActive();const id=pointer;pointer=null;try{canvas.releasePointerCapture(id);}catch{}paintDrawing();paintDrawingFeedback();}
function paintDrawingFeedback(){
  if(!isArtist()||model?.phase!=='drawing'){setText('drawing-feedback','');return;}
  setText('drawing-feedback',!connected?'Seus traços estão guardados aqui. Reconecte para enviar.':deferredAction?'Salvando os traços antes de '+(deferredAction==='clear'?'limpar…':'desfazer…'):pending.length?'Enviando desenho…':'Desenho sincronizado.');
}
function flush(){
  if(!connected||!model||model.phase!=='drawing'||!isArtist()||now()>=model.deadline)return;
  if(Date.now()-lastFlush<1200)return;
  const batch=[];let points=0;
  for(const item of pending){if(item.sent)continue;if(batch.length>=20||points+item.stroke.points.length>600)break;batch.push(item);points+=item.stroke.points.length;}
  if(batch.length){if(command('draw',{strokes:batch.map(item=>item.stroke)})){batch.forEach(item=>item.sent=true);lastFlush=Date.now();}}
  else if(!pending.length&&deferredAction){const action=deferredAction;deferredAction=null;if(command(action)){lastFlush=Date.now();}else deferredAction=action;render();}
  paintDrawingFeedback();
}
canvas.addEventListener('pointerdown',event=>{
  if(!canDraw()||event.button!==0||pointer!==null)return;
  if(pending.reduce((sum,item)=>sum+item.stroke.points.length,0)>=2400){notice('Aguarde o desenho sincronizar para continuar.',true);return;}
  event.preventDefault();pointer=event.pointerId;canvas.setPointerCapture(pointer);liveSegment=0;active={id:crypto.randomUUID(),color:eraser?'#ffffff':color,width:Number($('brush-width').value)||5,points:[point(event)]};queuePreview(active);paintDrawing();
});
canvas.addEventListener('pointermove',event=>{
  if(pointer!==event.pointerId||!active)return;if(!canDraw()){endStroke();return;}
  const value=point(event),last=active.points.at(-1);if(Math.hypot((value[0]-last[0])*800,(value[1]-last[1])*600)<2)return;
  if(pending.reduce((sum,item)=>sum+item.stroke.points.length,0)>=2400){endStroke();notice('Aguarde o desenho sincronizar para continuar.',true);return;}
  active.points.push(value);if(active.points.length>=100)queueActive(true);else queuePreview(active);paintDrawing();
});
for(const name of ['pointerup','pointercancel','lostpointercapture'])canvas.addEventListener(name,event=>{if(pointer===event.pointerId)endStroke();});
const swatches=[['#232321','Preto'],['#dc2626','Vermelho'],['#2563eb','Azul'],['#16a34a','Verde'],['#f59e0b','Amarelo'],['#9333ea','Roxo']];
function paintColors(){for(const button of $('colors').children)button.setAttribute('aria-pressed',String(!eraser&&button.dataset.color===color));$('eraser').setAttribute('aria-pressed',String(eraser));}
for(const [value,label]of swatches){const button=make('button');button.type='button';button.dataset.color=value;button.style.setProperty('--swatch',value);button.setAttribute('aria-label',label);button.title=label;button.onclick=()=>{endStroke();color=value;eraser=false;paintColors();};$('colors').append(button);}paintColors();
$('eraser').onclick=()=>{endStroke();eraser=!eraser;paintColors();};$('brush-width').onchange=endStroke;
$('undo').onclick=()=>{if(!canDraw())return;endStroke();deferredAction='undo';flush();render();};
$('clear').onclick=()=>{if(canDraw())$('clear-dialog').showModal();};$('cancel-clear').onclick=()=>$('clear-dialog').close();$('confirm-clear').onclick=()=>{if(!canDraw())return;endStroke();$('clear-dialog').close();deferredAction='clear';flush();render();};
$('online-menu').onclick=()=>{notice();paintButtons();show('setup');};
function openJoin(value=''){notice();$('join-code').value=value;$('code-field').classList.toggle('hide',Boolean(value));$('join-badge').classList.toggle('hide',!value);setText('join-badge',value);show('join');}
$('join-menu').onclick=()=>openJoin();document.querySelectorAll('.back-menu').forEach(button=>button.onclick=()=>{notice();show('menu');});
$('setup-form').onsubmit=event=>{event.preventDefault();const name=$('name').value.trim();if(!name)return;openRoom(name,'',null,{rounds:Number($('rounds').value),turnSeconds:Number($('turn-seconds').value),difficulty:$('difficulty').value});};
$('join-form').onsubmit=event=>{event.preventDefault();const roomCode=$('join-code').value.trim().toLowerCase(),name=$('join-name').value.trim();if(!validCode(roomCode)){notice('Confira o código: traco- seguido de sete letras ou números.',true);return;}if(name)openRoom(name,roomCode,readTraceSession(roomCode));};
$('start').onclick=()=>{if(!$('start').disabled)command('start');};
$('guess-form').onsubmit=event=>{
  event.preventDefault();const input=$('guess'),text=input.value.trim();if(!text||input.disabled)return;
  if(!pendingGuesses)pendingGuesses={matchId:model.matchId,roundId:model.roundId,knownIds:new Set((model.chat||[]).map(message=>message.id)),texts:[]};
  const normalized=text.normalize('NFC').replace(/\s+/g,' '),created=!pendingGuesses.texts.includes(normalized);
  if(created)pendingGuesses.texts.push(normalized);
  if(command('guess',{text}))input.value='';
  else{if(created&&pendingGuesses){const index=pendingGuesses.texts.indexOf(normalized);if(index>=0)pendingGuesses.texts.splice(index,1);}if(!pendingGuesses?.texts.length)pendingGuesses=null;}
  paintGuessFeedback();
};
$('next').onclick=()=>{if($('next').disabled)return;const type=model.phase==='finished'?'rematch':'next';if(command(type))$('next').disabled=true;};
$('see-drawing').onclick=()=>$('result-dialog').close();$('see-result').onclick=()=>{if(ended())$('result-dialog').showModal();};
$('result-home').onclick=chooseAnotherGame;
for(const button of document.querySelectorAll('.leave'))button.onclick=()=>{if(model&&(!['lobby','finished'].includes(model.phase)||(model.phase==='lobby'&&model.players.filter(player=>!player.left).length>1))){endStroke();$('exit-dialog').showModal();}else exit();};
$('confirm-exit').onclick=exit;$('cancel-exit').onclick=()=>$('exit-dialog').close();
$('retry').onclick=()=>{if(room)room.reconnect();else if(attempt)openRoom(attempt.name,attempt.roomCode,attempt.saved,attempt.config);};
async function copy(value,success){if(window.PrismaCopy)return window.PrismaCopy(value,{success});try{await navigator.clipboard.writeText(value);setText('invite-feedback',success);}catch{setText('invite-feedback','Não foi possível copiar. Copie o código mostrado acima.');}}
$('copy-code').onclick=()=>{if(connected&&code)void copy(code,'Código copiado!');};$('copy-link').onclick=()=>{if(connected&&code)void copy(link(),'Link copiado!');};
$('share-link').onclick=()=>{if(!connected||!code)return;void window.PrismaInvite?.share({url:link(),title:'Traço (Gartic) · Prisma',text:'Vamos desenhar e adivinhar? Entre na minha sala do Prisma.',copy:()=>copy(link(),'Link copiado!')});};
for(const button of document.querySelectorAll('.theme-toggle'))button.onclick=()=>{const dark=document.documentElement.dataset.theme==='dark'||!document.documentElement.dataset.theme&&matchMedia('(prefers-color-scheme:dark)').matches;document.documentElement.dataset.theme=dark?'light':'dark';try{localStorage.setItem('prisma_theme',dark?'light':'dark');}catch{}};
try{const name=localStorage.getItem('prisma_player_name')||'';$('name').value=$('join-name').value=name;}catch{}
const invitation=location.hash.slice(1).toLowerCase();if(validCode(invitation)){const saved=readTraceSession(invitation);if(saved)openRoom(saved.name||$('name').value,invitation,saved);else openJoin(invitation);}else show('menu');
setInterval(()=>{paintClock();flush();},200);
setInterval(flushPreview,40);
addEventListener('resize',paintDrawing);if(typeof ResizeObserver!=='undefined')new ResizeObserver(paintDrawing).observe(canvas);
addEventListener('online',()=>room?.resume());addEventListener('pageshow',()=>room?.resume());
document.addEventListener('visibilitychange',()=>{if(document.hidden)endStroke();else{room?.resume();paintDrawing();}});
addEventListener('pagehide',()=>endStroke());
