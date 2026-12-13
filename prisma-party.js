/* Staying with the same friend requires consent from both ends of the current channel. */
(() => {
  const GAMES = {
    'entre-pontos':['Entre Pontos','pontinhos'], 'connect-four':['Connect Four','connect'],
    'jogo-da-memoria':['Jogo da Memória','memoria'], 'batalha-naval':['Batalha Naval','naval'],
    damas:['Damas','damas'], xadrez:['Xadrez','xadrez'], blackjack:['Blackjack','blackjack'],
    'jogo-da-velha':['Jogo da Velha','velha']
  };
  const game = location.pathname.split('/').filter(Boolean).find(part => Object.hasOwn(GAMES,part));
  const TICKET = 'prisma_party_transfer';
  const MAX_AGE = 120000;
  let config, box, select, offerButton, acceptButton, cancelButton, notice, indicator;
  let onlineActive = false, peerPresence = null, persistentRoom = false;
  let pending = null, state = 'left', explicitlyLeft = false, timeout, reconnectTimer;
  const cleanName = value => String(value || '').trim().slice(0,20) || 'Jogador';
  const validId = value => typeof value === 'string' && /^[a-f0-9-]{36}$/.test(value);
  const validTarget = value => Object.hasOwn(GAMES,value) && value !== game;
  const codeFor = (target,code) => Object.hasOwn(GAMES,target) &&
    typeof code === 'string' && new RegExp('^'+GAMES[target][1]+'-[a-z0-9]{7}$').test(code);
  const visible = () => !document.getElementById(config?.message)?.closest('.hide,[hidden]');
  const eligible = () => Boolean(peerPresence !== 'away' && peerPresence !== 'left' && config?.party && config.over && !config.lost &&
    config.party.connected && state === 'connected' && visible());
  function storageWorks() {
    try { sessionStorage.setItem(TICKET+'-check','1'); sessionStorage.removeItem(TICKET+'-check'); return true; }
    catch { return false; }
  }
  function send(type,extra = {}) {
    if (!config?.party?.send) return false;
    try { return config.party.send({type,protocol:1,round:String(config.party.round),...extra}) !== false; }
    catch { return false; }
  }
  function clear(text = '') {
    clearTimeout(timeout);
    pending = null;
    if (notice) notice.textContent = text;
    paint();
  }
  function wait() {
    clearTimeout(timeout);
    timeout = setTimeout(() => clear('O convite expirou. Você pode escolher outro jogo novamente.'),MAX_AGE);
  }
  function paint() {
    if (!box) return;
    box.hidden = !eligible();
    select.disabled = Boolean(pending);
    offerButton.disabled = Boolean(pending);
    acceptButton.hidden = !pending || pending.local;
    cancelButton.hidden = !pending;
    if (pending) {
      const name = GAMES[pending.target][0];
      notice.textContent = pending.error || (pending.stage === 'opening' ? 'Preparando a próxima sala…'
        : pending.local ? `Convite para ${name} enviado. Aguardando seu amigo aceitar.`
        : `Seu amigo quer jogar ${name}. Aceita continuar juntos?`);
    }
  }
  function mount(summary) {
    if (box) { if (summary && box.parentElement !== summary) summary.append(box); return; }
    box = document.createElement('section');
    box.className = 'pp-party';
    box.setAttribute('aria-label','Jogar outro com o mesmo amigo');
    const title = document.createElement('h3'); title.textContent = 'Continuar com seu amigo';
    const label = document.createElement('label'); label.htmlFor = 'pp-next-game'; label.textContent = 'Próximo jogo';
    select = document.createElement('select'); select.id = 'pp-next-game';
    for (const [slug,[name]] of Object.entries(GAMES)) {
      if (slug === game) continue;
      const option = document.createElement('option'); option.value = slug; option.textContent = name; select.append(option);
    }
    offerButton = document.createElement('button'); offerButton.type = 'button'; offerButton.textContent = 'Convidar para outro jogo';
    acceptButton = document.createElement('button'); acceptButton.type = 'button'; acceptButton.textContent = 'Aceitar e continuar';
    cancelButton = document.createElement('button'); cancelButton.type = 'button'; cancelButton.className = 'sec'; cancelButton.textContent = 'Cancelar convite';
    notice = document.createElement('p'); notice.setAttribute('role','status');
    box.append(title,label,select,offerButton,acceptButton,cancelButton,notice);
    summary?.append(box);
    offerButton.onclick = () => {
      if (!eligible() || pending || !validTarget(select.value)) return;
      if (!storageWorks()) { clear('Seu navegador bloqueou a troca automática. Compartilhe um novo convite pelo menu.'); return; }
      const target = select.value;
      pending = {id:crypto.randomUUID(),target,code:GAMES[target][1]+'-'+crypto.randomUUID().replaceAll('-','').slice(0,7),local:true,accepted:true,stage:'offer',at:Date.now()};
      if (!send('prisma-party-offer',pending)) { clear('Não consegui enviar o convite. Confira a conexão.'); return; }
      wait(); paint();
    };
    acceptButton.onclick = () => {
      if (!eligible() || !pending || pending.local || pending.accepted) return;
      if (!storageWorks()) { clear('Seu navegador bloqueou a troca automática. Compartilhe um novo convite pelo menu.'); return; }
      pending.error = '';
      pending.accepted = true;
      if (config.party.host) begin();
      else {
        if (!send('prisma-party-accept',{id:pending.id})) {
          pending.accepted = false;pending.error = 'Não consegui confirmar o convite. Confira a conexão e tente aceitar novamente.';paint();return;
        }
        pending.stage = 'opening';paint();
      }
    };
    cancelButton.onclick = () => { if (pending) send('prisma-party-cancel',{id:pending.id}); clear('Convite cancelado.'); };
    paint();
  }
  function begin() {
    if (!eligible() || !pending?.accepted || !config.party.host) return;
    if (!send('prisma-party-go',{id:pending.id})) { clear('Não consegui preparar a troca. Confira a conexão e convide novamente.');return; }
    pending.stage = 'opening';
    paint();
  }
  function navigate() {
    if (!eligible() || !pending?.accepted || pending.committed || !validTarget(pending.target) || !codeFor(pending.target,pending.code)) return;
    const ticket = {id:pending.id,target:pending.target,code:pending.code,host:Boolean(config.party.host),name:cleanName(config.party.name),at:Date.now()};
    try { sessionStorage.setItem(TICKET,JSON.stringify(ticket)); }
    catch { clear('Não consegui preparar a troca. Crie um novo convite pelo menu.'); return; }
    const target = new URL('../'+ticket.target+'/index.html',location.href);
    target.hash = ticket.code;
    target.searchParams.set('party',ticket.host ? 'host' : 'guest');
    target.searchParams.set('party-id',ticket.id);
    pending.committed = true;
    pending.stage = 'opening';
    acceptButton.disabled = cancelButton.disabled = true;
    const active = pending;
    setTimeout(() => {
      if (pending === active && active.committed) location.assign(target.href);
    },ticket.host ? 150 : 1200);
  }
  function showConnection() {
    if (!indicator) {
      const main = document.querySelector('main'); if (!main) return;
      indicator = document.createElement('p'); indicator.className = 'pp-connection';
      indicator.setAttribute('role','status'); main.append(indicator);
    }
    const hide=!onlineActive || Boolean(config && !visible());
    if(indicator.hidden!==hide)indicator.hidden=hide;
    const shownState = state === 'connected' && peerPresence === 'away' ? 'waiting' : state === 'connected' && peerPresence === 'left' ? 'left' : state;
    if(indicator.dataset.state!==shownState)indicator.dataset.state=shownState;
    const label = state === 'connected' && peerPresence === 'left' ? '○ Seu amigo saiu da partida'
      : state === 'connected' && peerPresence === 'away' ? '○ Seu amigo está ausente temporariamente'
      : state === 'connected' ? '● Conectado com seu amigo'
      : state === 'reconnecting' ? (persistentRoom ? '↻ Reconectando… A sala continua salva' : '↻ Reconectando com seu amigo…')
      : state === 'waiting' ? '○ Aguardando seu amigo se conectar'
      : explicitlyLeft || peerPresence === 'left' ? '○ Seu amigo saiu da partida' : persistentRoom ? '○ Aguardando reconexão · sala salva' : '○ Sem conexão com seu amigo';
    if(indicator.textContent!==label)indicator.textContent=label;
  }
  window.PrismaParty = {
    get persistent() { return persistentRoom; },
    get presenceState() { return explicitlyLeft ? 'left' : peerPresence; },
    get connectionMessage() {
      return !persistentRoom ? '' : explicitlyLeft || peerPresence === 'left' ? 'Seu amigo saiu da partida.'
        : peerPresence === 'away' ? 'Seu amigo está ausente temporariamente. A sala continua salva.'
        : 'Reconectando… Sua sala continua salva.';
    },
    presence(players,selfId) {
      if (!game || !selfId || !Array.isArray(players)) return;
      persistentRoom = true;
      const others = players.filter(player=>player.id!==selfId);
      peerPresence = others.some(player=>player.left) ? 'left' : others.some(player=>player.online===false) ? 'away' : null;
      showConnection(); paint();
    },
    connection(next) {
      if (!['connected','reconnecting','left','waiting'].includes(next)) return;
      onlineActive = true;
      if (next === 'waiting') peerPresence = null;
      clearTimeout(reconnectTimer);
      if (next === 'connected' || next === 'waiting') explicitlyLeft = false;
      state = explicitlyLeft ? 'left' : next;
      if (state !== 'connected') {
        if (pending && !pending.committed) clear('A troca foi cancelada porque a conexão foi interrompida.');
        if (state === 'reconnecting') reconnectTimer = setTimeout(() => {
          state = 'left'; showConnection(); paint();
        },15000);
      }
      showConnection(); paint();
    },
    leave() {
      if (config?.party && state === 'connected') send('prisma-party-left');
      clear(); config = null; onlineActive = false; peerPresence = null; persistentRoom = false; state = 'left'; showConnection();
    },
    update(next,summary) {
      if (pending && !pending.committed && (!next.over || next.lost || String(next.party?.round) !== String(config?.party?.round))) clear();
      config = next;
      if (config.party && config.party.connected && state !== 'connected' && !explicitlyLeft) state = 'connected';
      if (config.party && summary) mount(summary);
      if (!config.party && pending && !pending.committed) clear();
      showConnection(); paint();
    },
    receive(packet) {
      if (typeof packet?.type !== 'string' || !packet.type.startsWith('prisma-party-')) return false;
      if (packet.protocol !== 1 || !config?.party || packet.round !== String(config.party.round)) return true;
      if (packet.type === 'prisma-party-left') {
        explicitlyLeft = true; this.connection('left'); return true;
      }
      if (!eligible()) return true;
      if (packet.type === 'prisma-party-offer') {
        if (!validId(packet.id) || !validTarget(packet.target) || !codeFor(packet.target,packet.code) ||
            !Number.isFinite(packet.at) || Date.now()-packet.at > MAX_AGE || packet.at-Date.now() > 30000) return true;
        if (pending) { send('prisma-party-busy',{id:packet.id}); return true; }
        pending = {id:packet.id,target:packet.target,code:packet.code,local:false,accepted:false,stage:'offer',at:packet.at};
        wait(); paint(); return true;
      }
      if (!pending || packet.id !== pending.id) return true;
      if (['prisma-party-cancel','prisma-party-busy'].includes(packet.type)) { clear('O convite foi cancelado. Escolha novamente quando os dois estiverem prontos.'); return true; }
      if (packet.type === 'prisma-party-accept' && pending.local && config.party.host) { pending.accepted = true; begin(); }
      else if (packet.type === 'prisma-party-go' && !config.party.host && pending.accepted) {
        if (!send('prisma-party-ack',{id:pending.id})) { clear('Não consegui confirmar a troca. Confira a conexão e peça outro convite.');return true; }
        pending.stage = 'opening';paint();
      } else if (packet.type === 'prisma-party-ack' && config.party.host && pending.accepted && pending.stage === 'opening') {
        if (!send('prisma-party-start',{id:pending.id})) { clear('Não consegui confirmar a troca. Confira a conexão e convide novamente.');return true; }
        navigate();
      } else if (packet.type === 'prisma-party-start' && !config.party.host && pending.accepted && pending.stage === 'opening') navigate();
      return true;
    },
    bootstrap(target,start) {
      if (target !== game) return false;
      let ticket;
      try { ticket = JSON.parse(sessionStorage.getItem(TICKET) || 'null'); } catch { return false; }
      const params = new URLSearchParams(location.search);
      if (!ticket || ticket.target !== target || !validId(ticket.id) || !codeFor(target,ticket.code) ||
          typeof ticket.host !== 'boolean' || !Number.isFinite(ticket.at) || Date.now()-ticket.at > MAX_AGE || ticket.at > Date.now()+30000 ||
          location.hash.slice(1) !== ticket.code || params.get('party-id') !== ticket.id ||
          params.get('party') !== (ticket.host ? 'host' : 'guest')) return false;
      try { sessionStorage.removeItem(TICKET); } catch {}
      params.delete('party'); params.delete('party-id');
      history.replaceState(history.state,'',location.pathname+(params.size ? '?'+params : '')+location.hash);
      ticket.name = cleanName(ticket.name);
      let attempts = 0;
      const open = () => {
        if (!window.Peer && attempts++ < 40) { setTimeout(open,250); return; }
        start(ticket);
      };
      setTimeout(open,ticket.host ? 0 : 600);
      return true;
    }
  };
})();
