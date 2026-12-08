import {PEER_CONFIG} from './peer-config.mjs';

export const roomCode = value => /^blackjack-[a-z0-9]{7}$/.test(value) ? value : '';
const PROTOCOL = 'prisma-blackjack-5';
const ATTEMPTS = 3;

export function connectTable({Peer, code, roomId = '', prefix = 'blackjack', protocol = PROTOCOL, config = PEER_CONFIG, guestKey, acceptGuest, onStatus, onRoom, onOpen, onMessage, onFailure, onDisconnect}) {
  const hosting = !code;
  let peer, channel, timer, closed = false, started = false;
  let attempts = 0, collisions = 0, opened = false;
  const transport = {
    get open() { return channel?.open === true; },
    send(message) {
      if (!channel?.open) return false;
      channel.send(message);
      return true;
    },
    close() {
      closed = true;
      clearTimeout(timer);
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
    channel = connection;
    const end = () => {
      if (channel !== connection) return;
      channel = null;
      globalThis.window?.PrismaParty?.connection('reconnecting');
      clearTimeout(timer);
      connection.close();
      if (started) {
        started = false;
        onDisconnect();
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
    connection.on('open', () => {
      if (channel !== connection) return;
      clearTimeout(timer);
      started = true;
      globalThis.window?.PrismaParty?.connection('connected');
      attempts = 0;
      onStatus('');
      onOpen();
    });
    connection.on('data', message => {
      if (channel === connection && message && typeof message === 'object') onMessage(message);
    });
    connection.on('error',end);
    connection.on('close',end);
    timer = setTimeout(end,8000);
  }

  function join() {
    if (closed) return;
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
      if (opened) {
        onStatus(channel ? 'Conectando à sala…' : '');
        return;
      }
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

  start();
  return transport;
}
