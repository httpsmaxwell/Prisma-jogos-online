import {PEER_CONFIG} from './peer-config.mjs';

export const roomCode = value => /^blackjack-[a-z0-9]{7}$/.test(value) ? value : '';
const PROTOCOL = 'prisma-blackjack-5';
const ATTEMPTS = 3;

export function connectTable({Peer, code, roomId = '', prefix = 'blackjack', protocol = PROTOCOL, config = PEER_CONFIG, guestKey, acceptGuest, onStatus, onRoom, onOpen, onMessage, onFailure, onDisconnect}) {
  const hosting = !code;
  let peer, channel, timer, healthTimer, appTimer, deadline, closed = false, started = false;
  let endChannel = null, lastActivity = Date.now(), heartbeat = false;
  let attempts = 0, collisions = 0, opened = false;
  function clearChannelTimers(){clearInterval(healthTimer);clearTimeout(appTimer);healthTimer=appTimer=null;}
  function armDeadline(){clearTimeout(deadline);if(!hosting)deadline=setTimeout(()=>fail('Não foi possível entrar na sala. Verifique o código e tente novamente.'),25000);}
  function resume(){
    if(closed)return;
    if(peer?.destroyed){fail('A conexão com as salas foi encerrada. Entre novamente pelo mesmo convite.');return;}
    if(peer?.disconnected)try{peer.reconnect();}catch{if(!channel?.open)onStatus('Reconectando ao servidor de salas…');}
    if(channel?.open){if(heartbeat && Date.now()-lastActivity>15000)endChannel?.();return;}
    if(peer?.open && !hosting && !timer){attempts=0;armDeadline();join();}
  }
  const visible=()=>{if(!globalThis.document?.hidden)resume();};
  globalThis.addEventListener?.('online',resume);globalThis.addEventListener?.('pageshow',resume);globalThis.document?.addEventListener?.('visibilitychange',visible);
  const transport = {
    get open() { return channel?.open === true; },
    send(message) {
      if (!channel?.open) return false;
      channel.send(message);
      return true;
    },
    resume,reconnect:resume,
    close() {
      closed = true;
      clearTimeout(timer);clearTimeout(deadline);clearChannelTimers();
      globalThis.removeEventListener?.('online',resume);globalThis.removeEventListener?.('pageshow',resume);globalThis.document?.removeEventListener?.('visibilitychange',visible);
      channel = null;
      peer?.destroy();
    },
  };

  function fail(message) {
    globalThis.window?.PrismaParty?.connection('left');
    transport.close();
    onFailure(message);
  }

  function attach(connection) {
    channel = connection;heartbeat=false;lastActivity=Date.now();clearChannelTimers();
    const end = () => {
      if (channel !== connection) return;
      channel = null;endChannel=null;clearChannelTimers();
      globalThis.window?.PrismaParty?.connection('reconnecting');
      clearTimeout(timer);
      connection.close();
      if (started) {
        started = false;
        onDisconnect();armDeadline();
        if (!hosting) {
          attempts = 0;
          timer = setTimeout(join,1500);
        }
      } else if (hosting) {
        onStatus('A conexão não abriu. A sala continua disponível.');
      } else {
        join();
      }
    };
    endChannel=end;
    let didOpen=false;
    const openedChannel = () => {
      if (closed || channel !== connection || didOpen) return;didOpen=true;
      clearTimeout(timer);timer=null;
      started = true;
      globalThis.window?.PrismaParty?.connection('connected');
      attempts = 0;
      onStatus('');
      appTimer=setTimeout(()=>{if(channel===connection)fail('A sala conectou, mas a partida não respondeu. Tente novamente pelo mesmo convite.');},10000);
      healthTimer=setInterval(()=>{if(channel!==connection || !connection.open)return;if(heartbeat && Date.now()-lastActivity>15000){end();return;}connection.send({_prismaTransport:protocol,type:'ping'});},5000);
      connection.send({_prismaTransport:protocol,type:'ping'});
      onOpen();
    };
    connection.on('open',openedChannel);
    connection.on('data', message => {
      if (closed || channel!==connection || !message || typeof message!=='object')return;
      if(message._prismaTransport===protocol){if(message.type==='ping')connection.send({_prismaTransport:protocol,type:'pong'});else if(message.type==='pong'){heartbeat=true;lastActivity=Date.now();}return;}
      lastActivity=Date.now();clearTimeout(appTimer);clearTimeout(deadline);onStatus('');onMessage(message);
    });
    connection.on('error',end);
    connection.on('close',end);
    timer = setTimeout(end,8000);
    if(connection.open)openedChannel();
  }

  function join() {
    if (closed || channel?.open) return;
    clearTimeout(timer);timer=null;
    if (attempts === ATTEMPTS) {
      fail('Não consegui entrar na sala. Confirme se seu amigo ainda está nela e tente o mesmo convite novamente. Se a sala foi encerrada, criem outra.');
      return;
    }
    attempts++;
    onStatus(attempts === 1 ? 'Conectando à sala…' : `Tentando novamente (${attempts}/${ATTEMPTS})…`);
    const connection = peer.connect(code,{reliable:true,metadata:{game:protocol,guestKey}});
    if (closed) return;
    if (connection) attach(connection);
    else fail('A conexão com as salas caiu. Confira a internet e tente novamente com o mesmo convite.');
  }

  function start() {
    globalThis.window?.PrismaParty?.connection(hosting ? 'waiting' : 'reconnecting');
    opened = false;
    onStatus(hosting ? 'Registrando sala…' : 'Conectando ao servidor…');
    const id = roomId || prefix + '-' + crypto.randomUUID().replaceAll('-','').slice(0,7);
    const current = peer = hosting ? new Peer(id,config) : new Peer(config);
    const active = () => !closed && peer === current;
    timer = setTimeout(() => fail('A conexão demorou a responder. Confira a internet e tente o mesmo convite novamente.'),9000);
    current.on('open', () => {
      if (!active() || started) return;
      if (opened) {if(!hosting && !channel)join();else onStatus(channel ? 'Conectando à sala…' : '');return;}
      opened = true;
      clearTimeout(timer);
      if (hosting) {
        onRoom(id);
        onStatus('');
      } else {
        join();
      }
    });
    current.on('connection', incoming => {
      if (!active() || !hosting || incoming.metadata?.game !== protocol ||
          (channel && channel.metadata?.guestKey !== incoming.metadata.guestKey) ||
          !acceptGuest(incoming.metadata.guestKey)) {
        incoming.close();
        return;
      }
      const previous = channel;
      channel = null;
      started = false;
      clearTimeout(timer);
      previous?.close();
      onStatus('Conectando com seu amigo…');
      attach(incoming);
    });
    current.on('error', error => {
      if (!active() || started) return;
      if (!hosting && error?.type === 'peer-unavailable' && attempts < ATTEMPTS) {
        clearTimeout(timer);
        const previous = channel;
        channel = null;
        previous?.close();
        timer = setTimeout(join,1500);
        return;
      }
      if (hosting && error?.type === 'unavailable-id' && collisions < 4) {
        collisions++;
        clearTimeout(timer);
        peer = null;
        current.destroy();
        if (roomId) timer = setTimeout(start,1500);
        else start();
        return;
      }
      fail(error?.type === 'peer-unavailable'
        ? 'Sala não encontrada ou encerrada. Peça um convite novo ao anfitrião.'
        : 'Não consegui conectar às salas. Confira a internet e tente novamente; se persistir, criem outra sala.');
    });
    current.on('disconnected', () => {
      if (!active() || current.destroyed) return;
      if (!started) onStatus('Reconectando ao servidor de salas…');
      try { current.reconnect(); }
      catch { if (!started) fail('A conexão com as salas caiu. Confira a internet e tente novamente com o mesmo convite.'); }
    });
  }

  armDeadline();start();
  return transport;
}
