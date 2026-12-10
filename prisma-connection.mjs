// Apresentação de presença; não muda a vez, a liderança ou as regras da partida.
export function playerPresenceLabel(player) {
  return player?.left ? 'Saiu da partida' : player?.online === false ? 'Ausente temporariamente' : 'Conectado';
}

export function withConnectionFeedback(options, {
  document: page = globalThis.document,
  schedule = setTimeout, cancel = clearTimeout, graceMs = 8000,
} = {}) {
  let closed = false, timer = null, pending = '', shown = false;
  let connected = false, ready = false, selfId = null, players = [];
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
    get statusText() {
      if (!connected && ready) return reconnecting;
      const others = players.filter(player => player.id !== selfId);
      if (others.some(player => player.left)) return 'Seu amigo saiu da partida.';
      if (others.some(player => player.online === false)) return 'Seu amigo está ausente temporariamente. A sala continua salva.';
      return '';
    },
    onIdentity(identity) { selfId = identity?.id; options.onIdentity?.(identity); },
    onState(view) {
      ready = true; players = view.players || [];
      if (!closed) globalThis.window?.PrismaParty?.presence?.(players, selfId);
      options.onState?.(view);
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
    disposeFeedback() { closed = true; clear(); page?.removeEventListener?.('visibilitychange', visible); },
  };
}
