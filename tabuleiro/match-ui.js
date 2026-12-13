/* Partidas: ações finais em popup; estado e regras continuam em cada jogo. */
(() => {
  let current, panel, notice, title, score, endNode, reopen, exitOnly, started=0,elapsed=0,ended=false,knownStart=false;
  let historyRound=crypto.randomUUID(),remembered=false,presented=false;
  let mine=false,theirs=false,launching=false;
  let endingTimer=null,popupTimer=null,celebration=null;
  function cancelEnding(){clearTimeout(endingTimer);clearTimeout(popupTimer);endingTimer=popupTimer=null;celebration?.remove();celebration=null;}
  function finishSequence(){
    if(current?.immediateResult){panel.showModal();return;}
    const token=historyRound;
    endingTimer=setTimeout(()=>{
      if(token!==historyRound||!current?.over||!active(current)){presented=false;return;}
      celebration=document.createElement('div');
      const outcome=['win','loss','draw'].includes(current.outcome)?current.outcome:'local';
      celebration.className='pm-celebration pm-'+outcome;celebration.setAttribute('role','status');
      const symbol=document.createElement('span');symbol.className='pm-emblem';symbol.setAttribute('aria-hidden','true');symbol.textContent={win:'★',loss:'◇',draw:'＝',local:'★'}[outcome];
      const label=document.createElement('strong');label.textContent={win:'Você venceu!',loss:'Você perdeu',draw:'Empate',local:current.result||'Fim de partida'}[outcome];
      celebration.append(symbol,label);document.body.append(celebration);
      popupTimer=setTimeout(()=>{celebration?.remove();celebration=null;if(token===historyRound&&current?.over&&active(current))panel.showModal();},window.PrismaFeedback?.celebrationMs??2000);
    },window.PrismaFeedback?.lastMoveMs??1400);
  }
  const clock=()=>performance.now();
  function reset(known=true){cancelEnding();historyRound=crypto.randomUUID();remembered=false;knownStart=known;started=clock();elapsed=0;ended=mine=theirs=launching=presented=false;if(panel?.open)panel.close();}
  function paintRequest(){
    if(!current?.over||!(current.online||current.mode==='online'))return;
    const button=document.getElementById(current.again)||endNode?.querySelector('#again,#rematch-btn');if(!button)return;
    const players=current.rematchPlayers;
    if(players?.length){
      mine ||= Boolean(players.find(player=>player.self)?.accepted);
      theirs ||= players.some(player=>!player.self&&player.accepted);
      const left=players.find(player=>player.left),explicitlyLeft=Boolean(left)||window.PrismaParty?.presenceState==='left',away=players.find(player=>player.online===false);
      button.disabled=mine||current.lost||explicitlyLeft||Boolean(away);
      button.textContent=mine?'Aguardando revanche…':theirs?'Aceitar revanche':'Pedir revanche';
      const accepted=players.filter(player=>player.accepted||(player.self?mine:theirs)),waiting=players.filter(player=>!accepted.includes(player));
      notice.textContent=explicitlyLeft?(left?.name||'Seu amigo')+' saiu da partida. Escolha outro jogo ou saia.':current.lost||away?'Reconectando… Aguarde para continuar a revanche.':accepted.length+' de '+players.length+' aceitaram'+(accepted.length?': '+accepted.map(player=>player.name).join(', '):'')+'.'+(waiting.length?' Falta: '+waiting.map(player=>player.name).join(', ')+'.':' Preparando a próxima partida…');
      return;
    }
    if(!current.send||!current.again)return;
    button.disabled=mine||current.lost;
    button.textContent=mine?'Aguardando seu amigo…':theirs?'Aceitar revanche':'Pedir revanche';
    notice.textContent=current.lost?'Reconectando… Aguarde para pedir revanche.':mine?'1 de 2 aceitaram. Falta seu amigo aceitar.':theirs?'Seu amigo aceitou. Falta você aceitar.':'0 de 2 aceitaram. Peça revanche para continuar.';
  }
  function launch(){if(!mine||!theirs||launching||!current.host||current.lost||!current.online||!current.restart||current.rematchPlayers?.some(player=>player.left||player.online===false))return;launching=true;current.restart();}
  function create(){
    if(panel)return;
    panel=document.createElement('dialog');panel.className='pm-dialog';panel.setAttribute('aria-labelledby','pm-result-title');
    title=document.createElement('h2');title.id='pm-result-title';
    score=document.createElement('p');score.className='pm-score';
    notice=document.createElement('p');notice.className='pm-notice';notice.setAttribute('role','status');
    const back=document.createElement('button');back.type='button';back.className='ghost pm-board';back.textContent='Ver partida';back.onclick=()=>panel.close();
    exitOnly=document.createElement('button');exitOnly.type='button';exitOnly.className='sec';exitOnly.textContent='Sair da partida';exitOnly.hidden=true;exitOnly.onclick=()=>{const target=endNode?.querySelector('.back-menu,#menu-btn,#back-home-btn')||document.querySelector('#exit-game,#exit-btn');panel.close();if(target){target.dataset.confirm='1';target.click();}};
    panel.append(title,score,notice,exitOnly,back);document.body.append(panel);
    reopen=document.createElement('button');reopen.type='button';reopen.className='ghost pm-reopen';reopen.textContent='Ver resultado';reopen.hidden=true;reopen.onclick=()=>{reopen.hidden=true;panel.showModal();};
    panel.addEventListener('close',()=>{reopen.hidden=!(current&&(current.over||current.lost)&&active(current));if(!reopen.hidden)reopen.focus();});
  }
  function active(config){const node=document.getElementById(config.message);return node&&!node.closest('.hide,[hidden]');}
  window.PrismaMatch={
    reset,
    receive(message){
      if(message?.type!=='prisma-rematch-ready')return false;
      if(current?.online&&current.over&&!current.lost&&current.send&&message.round===current.key&&active(current)){theirs=true;paintRequest();launch();}
      return true;
    },
    update(config){
      current=config;if(!started)reset(false);else if(ended&&!config.over)reset();

      const message=document.getElementById(config.message);if(!message)return;
      message.classList.remove('pm-status','pm-playing');delete message.dataset.turn;
      create();
      if(!reopen.isConnected)message.insertAdjacentElement('beforebegin',reopen);
      const transientLoss = config.lost && !config.over && window.PrismaParty?.persistent && window.PrismaParty.presenceState !== 'left';
      if(!config.over&&(!config.lost||transientLoss))reopen.hidden=true;
      const end=document.getElementById(config.end);
      if(end&&end!==endNode){endNode=end;const exit=end.querySelector('.back-menu,#menu-btn,#back-home-btn');if(exit)exit.textContent='Sair da partida';const choose=document.createElement('a');choose.href='../index.html';choose.className='pm-next-game';choose.textContent='Escolher outro jogo';choose.onclick=event=>{if(event.defaultPrevented||event.button>0||event.ctrlKey||event.metaKey||event.shiftKey||event.altKey)return;window.PrismaParty?.leave();if(exit){exit.dataset.confirm='1';exit.click();}};end.insertBefore(choose,exit);panel.insertBefore(end,exitOnly);}
      exitOnly.hidden=!(config.lost&&!config.over);
      window.PrismaParty?.update(config,panel);
      if(config.over&&!ended){elapsed=Math.max(0,clock()-started);ended=true;}
      score.textContent=config.over?config.score||'':'';score.hidden=!score.textContent;
      if(config.over){title.textContent=config.result||message.textContent;notice.textContent='';paintRequest();launch();}
      else if(config.lost) {
        title.textContent=window.PrismaParty?.presenceState==='left'?'Seu amigo saiu da partida':'Conexão interrompida';
        if(window.PrismaParty?.persistent)message.textContent=window.PrismaParty.connectionMessage;
      }
      if(config.lost&&config.again){const button=document.getElementById(config.again);if(button)button.disabled=true;}
      if((config.over||(config.lost&&!transientLoss))&&active(config)&&!presented){presented=true;reopen.hidden=true;if(config.over)finishSequence();else panel.showModal();}
      else if(!config.over&&(!config.lost||transientLoss)){cancelEnding();presented=false;if(panel.open)panel.close();if(transientLoss)reopen.hidden=true;}
    }
  };
  let allowingExit=false;
  document.addEventListener('click',event=>{
    const replayId=current?.again||endNode?.querySelector('#again,#rematch-btn')?.id;
    const replay=replayId&&event.target.closest('#'+replayId);
    if(replay&&current.again&&current.over&&current.online&&!current.lost&&current.send){event.preventDefault();event.stopImmediatePropagation();if(mine)return;if(current.send({type:'prisma-rematch-ready',round:current.key})===false)return;mine=true;paintRequest();launch();return;}
    const exit=event.target.closest('button');
    if(!exit||allowingExit)return;
    const isExit=exit.matches('#exit-game,#exit-btn')||(exit.classList.contains('back-menu')&&exit.textContent.includes('Sair'));
    if(isExit||exit.closest('.end'))cancelEnding();
    if(isExit&&current&&!current.over&&!current.lost&&active(current)){
      event.preventDefault();event.stopImmediatePropagation();
      const confirm=document.createElement('dialog');confirm.className='pm-dialog';confirm.setAttribute('aria-labelledby','pm-exit-title');confirm.setAttribute('aria-describedby','pm-exit-description');
      const heading=document.createElement('h2');heading.id='pm-exit-title';heading.textContent='Sair da partida?';
      const explanation=document.createElement('p');explanation.id='pm-exit-description';explanation.textContent=current.online?'A partida será encerrada para todos os jogadores.':'Esta partida será encerrada.';
      const stay=document.createElement('button');stay.type='button';stay.className='full';stay.textContent='Continuar jogando';stay.onclick=()=>confirm.close();
      const leave=document.createElement('button');leave.type='button';leave.className='sec full';leave.textContent='Sair da partida';leave.onclick=()=>{confirm.close();allowingExit=true;exit.dataset.confirm='1';try{exit.click();}finally{allowingExit=false;}};
      confirm.append(heading,explanation,stay,leave);confirm.addEventListener('close',()=>{confirm.remove();if(exit.isConnected)exit.focus();},{once:true});document.body.append(confirm);confirm.showModal();stay.focus();
    }else if(panel?.open&&(exit.closest('.end')||isExit)&&!replay){setTimeout(()=>{if(panel.open)panel.close();},0);}
  },true);
})();
