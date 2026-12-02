import {PEER_CONFIG} from '../tabuleiro/peer-config.mjs';

export const roomCode = value => /^blackjack-[a-z0-9]{7}$/.test(value) ? value : '';
const PROTOCOL = 'prisma-blackjack-1';
const ATTEMPTS = 3;

export function connectTable({Peer, code, onStatus, onRoom, onOpen, onMessage, onFailure, onDisconnect}) {
  const hosting = !code;
  let peer, channel, timer, closed = false, started = false;
  let attempts = 0, collisions = 0, opened = false;
  const transport = {
    send(message) {
      if (channel?.open) channel.send(message);
    },
    close() {
      closed = true;
      clearTimeout(timer);
      channel = null;
      peer?.destroy();
    },
  };

  function fail(message) {
    transport.close();
    onFailure(message);
  }

  function attach(connection) {
    channel = connection;
    const end = () => {
      if (channel !== connection) return;
      channel = null;
      clearTimeout(timer);
      connection.close();
      if (started) {
        transport.close();
        onDisconnect();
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
    if (attempts === ATTEMPTS) {
      fail('Não foi possível entrar. Confira se a sala está aberta.');
      return;
    }
    attempts++;
    onStatus(attempts === 1 ? 'Conectando à sala…' : `Tentando novamente (${attempts}/${ATTEMPTS})…`);
    const connection = peer.connect(code,{reliable:true,metadata:{game:PROTOCOL}});
    if (closed) return;
    if (connection) attach(connection);
    else fail('Conexão com o servidor perdida. Tente novamente.');
  }

  function start() {
    opened = false;
    onStatus(hosting ? 'Registrando sala…' : 'Conectando ao servidor…');
    const id = 'blackjack-' + crypto.randomUUID().replaceAll('-','').slice(0,7);
    const current = peer = hosting ? new Peer(id,PEER_CONFIG) : new Peer(PEER_CONFIG);
    const active = () => !closed && peer === current;
    timer = setTimeout(() => fail('Tempo esgotado ao conectar. Verifique sua internet.'),9000);
    current.on('open', () => {
      if (!active() || started) return;
      if (opened) {
        onStatus(channel ? 'Conectando à sala…' : 'Sala pronta.');
        return;
      }
      opened = true;
      clearTimeout(timer);
      if (hosting) {
        onRoom(id);
        onStatus('Sala pronta. Aguardando seu amigo.');
      } else {
        join();
      }
    });
    current.on('connection', incoming => {
      if (!active() || !hosting || started || incoming.metadata?.game !== PROTOCOL ||
          (channel && channel.peer !== incoming.peer)) {
        incoming.close();
        return;
      }
      const previous = channel;
      channel = null;
      clearTimeout(timer);
      previous?.close();
      onStatus('Conectando com seu amigo…');
      attach(incoming);
    });
    current.on('error', error => {
      if (!active() || started) return;
      if (hosting && error?.type === 'unavailable-id' && collisions < 4) {
        collisions++;
        clearTimeout(timer);
        peer = null;
        current.destroy();
        start();
        return;
      }
      fail(error?.type === 'peer-unavailable' ? 'Sala não encontrada ou encerrada.' : 'Não foi possível conectar ao servidor de salas.');
    });
    current.on('disconnected', () => {
      if (!active() || current.destroyed) return;
      if (!started) onStatus('Reconectando ao servidor de salas…');
      try { current.reconnect(); }
      catch { if (!started) fail('Conexão com o servidor perdida.'); }
    });
  }

  start();
  return transport;
}
