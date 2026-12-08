/* Partidas: ações finais em popup; estado e regras continuam em cada jogo. */
(() => {
  let current, panel, notice, title, endNode, reopen, exitOnly, started=0,elapsed=0,ended=false,knownStart=false;
  let historyRound=crypto.randomUUID(),remembered=false,presented=false;
  let mine=false,theirs=false,launching=false;
  const clock=()=>performance.now();
  function reset(known=true){historyRound=crypto.randomUUID();remembered=false;knownStart=known;started=clock();elapsed=0;ended=mine=theirs=launching=presented=false;if(panel?.open)panel.close();}
  function paintRequest(){
    if(!current?.over||!current.online||!current.send||!current.again)return;
    const button=document.getElementById(current.again);if(!button)return;
    button.disabled=mine||current.lost;
    button.textContent=mine?'Aguardando seu amigo…':theirs?'Aceitar revanche':'Pedir revanche';
    notice.textContent=mine?'Pedido enviado. Aguardando seu amigo aceitar.':theirs?'Seu amigo pediu revanche. Quer jogar mais uma?':'';
  }
  function launch(){if(!mine||!theirs||launching||!current.host)return;launching=true;current.restart();}
  function create(){
    if(panel)return;
    panel=document.createElement('dialog');panel.className='pm-dialog';panel.setAttribute('aria-labelledby','pm-result-title');
    title=document.createElement('h2');title.id='pm-result-title';
    notice=document.createElement('p');notice.className='pm-notice';notice.setAttribute('role','status');
    const back=document.createElement('button');back.type='button';back.className='ghost pm-board';back.textContent='Ver tabuleiro';back.onclick=()=>panel.close();
    exitOnly=document.createElement('button');exitOnly.type='button';exitOnly.className='sec';exitOnly.textContent='Sair da partida';exitOnly.hidden=true;exitOnly.onclick=()=>{const target=endNode?.querySelector('.back-menu,#menu-btn,#back-home-btn')||document.querySelector('#exit-game,#exit-btn');panel.close();if(target){target.dataset.confirm='1';target.click();}};
    panel.append(title,notice,exitOnly,back);document.body.append(panel);
    reopen=document.createElement('button');reopen.type='button';reopen.className='ghost pm-reopen';reopen.textContent='Resultado e revanche';reopen.hidden=true;reopen.onclick=()=>{reopen.hidden=true;panel.showModal();};
    panel.addEventListener('close',()=>{reopen.hidden=!(current&&(current.over||current.lost)&&active(current));});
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
      if(!remembered){window.PrismaJournal?.remember();remembered=true;}
      const message=document.getElementById(config.message);if(!message)return;
      message.classList.remove('pm-status','pm-playing');delete message.dataset.turn;
      create();
      if(!reopen.isConnected)message.insertAdjacentElement('beforebegin',reopen);
      if(!config.over&&!config.lost)reopen.hidden=true;
      const end=document.getElementById(config.end);
      if(end&&end!==endNode){endNode=end;const exit=end.querySelector('.back-menu,#menu-btn,#back-home-btn');if(exit)exit.textContent='Sair da partida';panel.insertBefore(end,notice);}
      exitOnly.hidden=!(config.lost&&!config.over);
      window.PrismaParty?.update(config,panel);
      if(config.over&&!ended){elapsed=Math.max(0,clock()-started);ended=true;}
      if(config.over){window.PrismaJournal?.record(config,elapsed,knownStart,config.key||historyRound);title.textContent=config.result||message.textContent;notice.textContent='';paintRequest();}
      else if(config.lost)title.textContent='Conexão interrompida';
      if(config.lost&&config.again){const button=document.getElementById(config.again);if(button)button.disabled=true;}
      if((config.over||config.lost)&&active(config)&&!presented){presented=true;reopen.hidden=true;panel.showModal();}
      else if(!config.over&&!config.lost){presented=false;if(panel.open)panel.close();}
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
    if(isExit&&current&&!current.over&&!current.lost&&active(current)){
      event.preventDefault();event.stopImmediatePropagation();
      const confirm=document.createElement('dialog');confirm.className='pm-dialog';
      const heading=document.createElement('h2');heading.textContent='Sair da partida?';
      const stay=document.createElement('button');stay.type='button';stay.className='sec';stay.textContent='Continuar jogando';stay.onclick=()=>confirm.close();
      const leave=document.createElement('button');leave.type='button';leave.textContent='Sair da partida';leave.onclick=()=>{confirm.close();allowingExit=true;exit.dataset.confirm='1';try{exit.click();}finally{allowingExit=false;}};
      confirm.append(heading,stay,leave);confirm.addEventListener('close',()=>confirm.remove(),{once:true});document.body.append(confirm);confirm.showModal();
    }else if(panel?.open&&(exit.closest('.end')||isExit)&&!replay){setTimeout(()=>{if(panel.open)panel.close();},0);}
  },true);
})();
