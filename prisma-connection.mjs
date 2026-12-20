import {createDuelPauseDialog} from './prisma-duel-pause.mjs';
// Apresentação de presença; não muda a vez, a liderança ou as regras da partida.
export function playerPresenceLabel(player) {
  return player?.left ? 'Saiu da partida' : player?.online === false ? 'Ausente temporariamente' : 'Conectado';
}

// Normaliza apenas fases técnicas conhecidas; erros e avisos de jogo não são reescritos.
export function connectionStatusText(message, {confirmed = false} = {}) {
  const text = String(message ?? '');
  const pending = /^(?:Conectando(?:\b|…|\.)|Reconectando(?:\b|…|\.)|Criando sala|Registrando sala|Entrando na sala|Preparando a conexão|Recuperando (?:sua identificação|a identificação|a sala|sua sala|sala|a turma)|Restaurando (?:sua sala|a sala)|Tentando novamente)/iu;
  return pending.test(text.trim()) ? (confirmed ? 'Reconectando… Sua sala continua salva.' : 'Conectando à sala…') : text;
}

export function withConnectionFeedback(options, {
  document: page = globalThis.document,
  schedule = setTimeout, cancel = clearTimeout, graceMs = 8000,
} = {}) {
  let closed = false, timer = null, pending = '', shown = false;
  let connected = false, ready = false, selfId = null, players = [];
  let pause = null;
  const pauseDialog = createDuelPauseDialog(page, {group: options.pauseGroup});
  const reconnecting = 'Reconectando… Sua sala continua salva.';
  const clear = () => { if (timer !== null) cancel(timer); timer = null; pending = ''; };
  const arm = () => {
    if (closed || !pending || shown || page?.hidden || timer !== null) return;
    timer = schedule(() => {
      timer = null;
      if (closed || !pending || page?.hidden) return;
      shown = true; options.onError?.(pending);
    }, graceMs);
  };
  const visible = () => {
    if (page?.hidden) { if (timer !== null) cancel(timer); timer = null; }
    else if (pending) { options.onStatus?.(reconnecting); arm(); }
  };
  page?.addEventListener?.('visibilitychange', visible);
  return {
    ...options,
    get pause() { return pause; },
    bindPauseActions(send) { pauseDialog.bind(send); },
    get statusText() {
      if (!connected && ready) return reconnecting;
      if (pause?.active) return 'Partida pausada. Aguardando seu amigo voltar.';
      const others = players.filter(player => player.id !== selfId);
      if (others.some(player => player.left)) return 'Seu amigo saiu da partida.';
      if (others.some(player => player.online === false)) return 'Seu amigo está ausente temporariamente. A sala continua salva.';
      return '';
    },
    onIdentity(identity) { selfId = identity?.id; options.onIdentity?.(identity); },
    onState(view) {
      const wasPaused = Boolean(pause?.active);
      ready = true; players = view.players || []; pause = view.pause || null;
      pauseDialog.update(pause, selfId);
      if (!closed) globalThis.window?.PrismaParty?.presence?.(players, selfId);
      options.onState?.(view);
      if (!closed && connected && wasPaused !== Boolean(pause?.active)) options.onConnection?.(connected);
    },
    onConnection(value) { connected = Boolean(value); options.onConnection?.(value); },
    onError(message, {transient = false} = {}) {
      if (closed) return;
      // Erros de código, identidade ou jogada continuam imediatos. Só a falha
      // temporária de uma sala já confirmada recebe um período de recuperação.
      if (!transient || !ready) { clear(); shown = true; options.onError?.(message); return; }
      pending = 'Não foi possível reconectar. A sala continua salva; confira a internet e tente novamente.';
      options.onStatus?.(reconnecting); arm();
    },
    onRecovered() { if (closed) return; clear(); shown = false; options.onRecovered?.(); },
    disposeFeedback() { closed = true; clear(); pauseDialog.dispose(); page?.removeEventListener?.('visibilitychange', visible); },
  };
}
