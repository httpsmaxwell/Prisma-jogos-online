(() => {
  async function share({url, title, text, copy}) {
    if (typeof navigator.share === 'function') {
      try {
        await navigator.share({url, title, text});
        return;
      } catch (error) {
        if (error?.name === 'AbortError') return;
      }
    }
    return copy(url);
  }

  window.PrismaInvite = {share};

  function watchLoadingMessages() {
    const messages = ['connection-status', 'invite-status', 'network-status', 'lobby-status-join', 'lobby-status', 'room-status', 'room-badge', 'frame-loading', 'notice', 'join-error'];
    const pending = /^(Abrindo|Carregando|Criando|Conectando|Entrando|Reconectando|Registrando sala|Restaurando (sua sala|a sala)|Preparando (a conexão|a sala)|Recuperando (a sala|sua sala|sala|a turma|sua identificação)|Tentando novamente|Salvando as regras)/i;
    const failed = /^(Não (foi possível|consegui|conectado)|Sala não (encontrada|existe)|Sala (expirada|encerrada)|Confira (o código|a internet)|Digite seu nome|Código (inválido|incorreto)|A conexão demorou|Falha (ao|de))/i;
    for (const id of messages) {
      const message = document.getElementById(id);
      if (!message) continue;
      // Um estado pode conter outro estado. Apresentar e anunciar somente o interno.
      if (messages.some(other => other !== id && message.querySelector('#' + other))) continue;
      const set = (key, value) => { if (message.getAttribute(key) !== value) message.setAttribute(key, value); };
      const update = () => {
        const text = message.textContent.trim();
        const explicitError = message.getAttribute('data-state') === 'error' || ['error','err','warning'].some(name => message.classList.contains(name));
        const error = Boolean(text) && (explicitError || failed.test(text));
        const loading = Boolean(text) && !error && pending.test(text);
        message.classList.toggle('prisma-feedback-status', true);
        message.classList.toggle('prisma-feedback-error', error);
        message.classList.toggle('prisma-loading-status', loading);
        set('aria-busy', String(loading));
        set('role', error ? 'alert' : 'status');
        set('aria-live', error ? 'assertive' : 'polite');
        set('aria-atomic', 'true');
      };
      new MutationObserver(update).observe(message, {childList:true,characterData:true,subtree:true,attributes:true,attributeFilter:['class','data-state']});
      update();
    }
  }
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', watchLoadingMessages, {once: true});
  } else {
    watchLoadingMessages();
  }

  const prefix = document.currentScript?.dataset.roomPrefix;
  if (!prefix || !new RegExp(`^#${prefix}-[a-z0-9]{7}$`, 'i').test(location.hash)) return;

  const root = document.documentElement;
  root.classList.add('prisma-invite-loading');
  let loader;
  let finished = false;

  function finish() {
    if (finished) return;
    finished = true;
    clearTimeout(showTimer);
    clearTimeout(deadline);
    root.classList.remove('prisma-invite-loading');
    loader?.remove();
  }

  const showTimer = setTimeout(() => {
    if (finished || !document.body) return;
    loader = document.createElement('div');
    loader.className = 'prisma-invite-loader';
    loader.setAttribute('role', 'status');
    loader.innerHTML = '<div class="prisma-loading-orbit" aria-hidden="true"><span></span><span></span><span></span></div><span>Abrindo convite…</span>';
    document.body.append(loader);
  }, 160);
  const deadline = setTimeout(finish, 6000);

  // Os scripts do jogo selecionam a tela de destino antes deste evento.
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', finish, {once: true});
  } else {
    finish();
  }
})();

/* Reutiliza o controle de áudio real nos menus, sem criar outra preferência. */
(() => {
  function initAudioControls() {
    if(window.PrismaControls)return;
    const source=document.querySelector('#sound,#sound-btn,#snd-btn,button.sound');
    if(!source)return;
    const controls=[source];
    for(const menu of document.querySelectorAll('.prisma-menu')) {
      const nav=menu.querySelector('.nav-row');
      if(!nav||nav.contains(source))continue;
      const button=document.createElement('button');button.type='button';button.className='sec prisma-menu-sound';
      button.addEventListener('click',()=>{source.click();sync();});
      nav.insertBefore(button,nav.querySelector('.theme-toggle'));controls.push(button);
    }
    function sync(){
      const muted=source.textContent.includes('🔇');
      for(const button of controls){
        if(button!==source)button.textContent=muted?'🔇':'🔊';
        const label=(muted?'Ativar':'Desativar')+' som do jogo';
        if(button.getAttribute('aria-label')!==label)button.setAttribute('aria-label',label);
        button.title='Som do jogo';button.setAttribute('aria-pressed',String(!muted));
      }
    }
    sync();new MutationObserver(sync).observe(source,{childList:true,subtree:true,characterData:true});
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',initAudioControls,{once:true});else initAudioControls();
})();
