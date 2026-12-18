export const DUEL_SILENCE_MS = 30000;
export const DUEL_WAIT_MS = 60000;

// Metadados opcionais no mesmo checkpoint: funciona também em salas já abertas.
export function withDuelPause(original, {restore, saved, seen = {}, actor, action, now, maxParticipants = 2,
  participantsFor = state => state.players.filter(player => !player.left), deadlineFor = data => data?.deadline}) {
  let engine = original;
  const metadata = structuredClone(saved || {});
  metadata.away = Array.isArray(metadata.away) ? metadata.away : [];
  if (action === 'away') { if (!metadata.away.includes(actor)) metadata.away.push(actor); }
  else if (action === 'join' || action === 'sync') metadata.away = metadata.away.filter(id => id !== actor);
  const contact = {...seen};
  if (action !== 'leave' && action !== 'away') contact[actor] = now;
  let state = engine.checkpoint();
  const participants = participantsFor(state);
  const active = participants.length >= 2 && participants.length <= maxParticipants && !['lobby','result','finished','closed'].includes(state.phase) &&
    !state.data?.over && !(maxParticipants > 2 && state.data?.outcome) && !state.data?.g?.over &&
    !state.data?.match?.round?.done && state.data?.arena?.outcome == null;
  const missing = active ? participants.filter(player => metadata.away.includes(player.id) ||
    (Number.isFinite(contact[player.id]) && now - contact[player.id] >= DUEL_SILENCE_MS)) : [];
  const clockKeys = ['deadline','unlockAt'];
  const clockDeadline = value => value.clock && Number.isFinite(value.clock.startedAt)
    ? value.clock.startedAt + value.clock.remaining[value.clock.turn] : deadlineFor(value.data);
  if (missing.length) {
    if (!metadata.active) {
      let since = Math.min(...missing.map(player => metadata.away.includes(player.id) ? now : contact[player.id] + DUEL_SILENCE_MS));
      // Um relógio vencido sem confirmação do outro navegador não pode disparar
      // uma jogada automática antes de a ausência ser detectada.
      if (clockDeadline(state) > 0 && clockDeadline(state) <= since)
        since = Math.min(since, ...missing.map(player => contact[player.id] ?? since));
      metadata.since = since;
    }
    metadata.active = true; metadata.missingIds = missing.map(player => player.id);
  } else {
    if (metadata.active && active) {
      const delay = Math.max(0, now - metadata.since);
      for (const key of clockKeys) if (state.data?.[key] > 0) state.data[key] += delay;
      if (state.clock && Number.isFinite(state.clock.startedAt)) state.clock.startedAt += delay;
      engine = restore(state);
    }
    metadata.active = false; metadata.missingIds = [];
  }
  const effectiveTime = time => {
    if (metadata.active) return Math.min(time, metadata.since);
    const deadline = clockDeadline(engine.checkpoint());
    if (active && deadline > 0 && deadline <= time && participants.some(player => (contact[player.id] ?? 0) < deadline)) return deadline - 1;
    return time;
  };
  return {
    checkpoint: () => ({...engine.checkpoint(), duelPause: structuredClone(metadata)}),
    migrateLeader: (...args) => engine.migrateLeader(...args),
    tick(time) { engine.tick?.(effectiveTime(time)); },
    dispatch(id, command, time = now) {
      if (command.type === 'finish-wait') {
        const self = engine.checkpoint().players.find(player => player.id === id && !player.left);
        if (!self || !metadata.active || metadata.missingIds.includes(id) || time < metadata.since + DUEL_WAIT_MS)
          return {ok:false,error:'Aguarde o prazo de reconexão antes de encerrar a partida.'};
        const ended = engine.checkpoint(); ended.phase = 'closed';
        ended.players.forEach(player => { player.left = true; player.online = false; });
        engine = restore(ended); metadata.active = false; metadata.finished = true;
        return {ok:true};
      }
      if (metadata.active && !['join','presence','leave','signal','message','tick'].includes(command.type))
        return {ok:false,error:participants.length > 2 ? 'Partida pausada. Aguarde a reconexão.' : 'Partida pausada. Aguarde seu amigo voltar.'};
      // No Arco, aguardar a presença do rival pode adiar a passagem automática,
      // mas nunca deve retroceder o instante de uma ação do jogador.
      const arenaInput = state.data?.arena && ['charge', 'cancelCharge', 'fire', 'pass'].includes(command.type);
      return engine.dispatch(id, command, arenaInput ? time : effectiveTime(time));
    },
    view(id, time = now) {
      const view = engine.view(id, effectiveTime(time));
      return {...view, pause: {active:Boolean(metadata.active), finished:Boolean(metadata.finished),
        since:metadata.since || null, waitUntil:metadata.active ? metadata.since + DUEL_WAIT_MS : null,
        remainingMs:metadata.active ? Math.max(0, (deadlineFor(engine.checkpoint().data) || 0) - metadata.since) : null,
        missingIds:metadata.missingIds || [], now:time}};
    },
  };
}
