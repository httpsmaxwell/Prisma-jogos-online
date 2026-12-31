export const SYMBOL_IDS = Object.freeze(Array.from({length: 18}, (_, index) => index));
const TOTAL_ROUNDS = 8;
const REVEAL_MS = 2000;
const FLOW_SECONDS = 60;
const FLOW_INPUT_DELAY = 350;
const RELAY_SECONDS = 20;
const RELAY_RETRY_DELAY = 600;

function shuffled(values, random) {
  const result = [...values];
  for (let index = result.length - 1; index > 0; index--) {
    const other = Math.floor(random() * (index + 1));
    [result[index], result[other]] = [result[other], result[index]];
  }
  return result;
}

export function createSignalPair(density, previous = [], random = Math.random, mode = 'classic') {
  if (density !== 4 && density !== 6) throw new Error('Escolha quatro ou seis símbolos.');
  const deck = shuffled(SYMBOL_IDS, random);
  const carry = mode === 'chain' ? previous.at(-1) ?? null : null;
  if (carry !== null) {
    deck.splice(deck.indexOf(carry), 1);
    const fresh = deck.findIndex(symbol => !previous.includes(symbol));
    const [next] = deck.splice(fresh, 1);
    deck.unshift(carry, next);
  } else if (previous.includes(deck[0]) && previous.includes(deck[1])) {
    [deck[1], deck[2]] = [deck[2], deck[1]];
  }
  const solution = deck.slice(0, 2);
  return {
    solution,
    carry,
    reference: shuffled(deck.slice(0, density), random),
    response: shuffled([...solution, ...deck.slice(density, 2 * density - 2)], random),
  };
}

function createTripleChallenge(density, previous, random) {
  const deck = shuffled(SYMBOL_IDS, random);
  if (deck[0] === previous?.[0]) [deck[0], deck[1]] = [deck[1], deck[0]];
  const [common, ab, ac, bc, ...extras] = deck;
  const perRow = density - 3;
  const references = [[ab, ac], [ab, bc], [ac, bc]].map((pair, index) =>
    shuffled([common, ...pair, ...extras.slice(index * perRow, (index + 1) * perRow)], random));
  return {
    reference: references[0], extraReferences: references.slice(1), solution: [common],
    response: shuffled([common, ab, ac, bc, ...extras.slice(0, density - 4)], random),
  };
}

export function createSignalRules({solo = false, random = Math.random} = {}) {
  const allowedSeconds = solo ? [0, 10, 20] : [10, 20];
  const modes = ['classic', 'chain', 'flow', 'triple', ...(solo ? [] : ['relay'])];
  const minimum = solo ? 1 : 2;

  function configFor(source) {
    const density = source?.density ?? 6;
    const mode = source?.mode ?? 'classic';
    const seconds = mode === 'flow' ? FLOW_SECONDS : mode === 'relay' ? RELAY_SECONDS : source?.seconds ?? (solo ? 0 : 10);
    if (![4, 6].includes(density) || mode !== 'flow' && !allowedSeconds.includes(seconds)) {
      throw new Error('Escolha a quantidade de símbolos e um tempo válido.');
    }
    if (!modes.includes(mode)) throw new Error('Escolha um modo de jogo válido.');
    return {density, seconds, mode};
  }

  function create(config) {
    return {
      config: configFor({
        density: [4, 6].includes(config?.density) ? config.density : 6,
        seconds: allowedSeconds.includes(config?.seconds) ? config.seconds : solo ? 0 : 10,
        mode: modes.includes(config?.mode) ? config.mode : 'classic',
      }),
      capacity: solo ? 1 : ([2, 3, 4].includes(config?.capacity) ? config.capacity : 4),
      matchId: null, roundId: null, round: 0, deadline: null,
      pair: null, scores: [], selections: [], roundScores: null, winners: [],
    };
  }

  function flowPair(data, index) {
    if (!data.flow.pairs[index]) {
      const previous = data.flow.pairs.at(-1)?.solution;
      data.flow.pairs.push({id: crypto.randomUUID(), ...createSignalPair(data.config.density, previous, random)});
    }
    return data.flow.pairs[index];
  }

  function openRound(state, time) {
    const data = state.data;
    state.phase = 'search';
    data.round++;
    data.roundId = crypto.randomUUID();
    data.pair = data.config.mode === 'triple'
      ? createTripleChallenge(data.config.density, data.pair?.solution, random)
      : createSignalPair(data.config.density, data.pair?.solution, random, data.config.mode);
    data.selections = state.players.map(() => null);
    data.roundScores = null;
    data.deadline = data.config.seconds ? time + data.config.seconds * 1000 : null;
    if (data.config.mode === 'relay') {
      const offset = (data.round - 1) % state.players.length;
      const candidates = [...state.players.slice(offset), ...state.players.slice(0, offset)];
      const holder = candidates.find(player => player.online && !player.left);
      data.relay = {holderId: holder?.id ?? null, unlockAt: 0, event: null};
    }
  }

  function start(state, time, config = state.data.config) {
    const players = state.players.filter(player => !player.left);
    if (players.length < minimum) throw new Error('Reúna pelo menos duas pessoas para jogar.');
    if (players.some(player => !player.online)) throw new Error('Aguarde todos se conectarem para começar.');
    state.players = players;
    const data = state.data;
    data.config = config;
    data.matchId = crypto.randomUUID();
    data.round = 0;
    data.pair = null;
    data.scores = players.map(() => 0);
    data.winners = [];
    delete data.flow;
    delete data.relay;
    if (config.mode === 'flow') {
      data.flow = {pairs: [], players: players.map(() => ({index: 0, earned: null, unlockAt: 0}))};
      flowPair(data, 0);
      data.deadline = time + FLOW_SECONDS * 1000;
      state.phase = 'search';
    } else {
      openRound(state, time);
    }
  }

  function reveal(state, time) {
    const data = state.data;
    data.roundScores = data.relay ? state.players.map(player => player.id === data.relay.holderId ? -1 : 0)
      : data.selections.map(selection =>
      selection?.filter(symbol => data.pair.solution.includes(symbol)).length ?? 0);
    data.scores = data.scores.map((score, seat) => score + data.roundScores[seat]);
    state.phase = 'reveal';
    data.deadline = data.config.seconds ? time + REVEAL_MS : null;
  }

  function advance(state, time) {
    if (state.data.round < TOTAL_ROUNDS) {
      openRound(state, time);
      return;
    }
    finish(state);
  }

  function finish(state) {
    state.phase = 'finished';
    const ranking = state.players.flatMap((player, seat) => player.left ? [] : [{id: player.id, score: state.data.scores[seat]}]);
    const best = Math.max(...ranking.map(entry => entry.score));
    state.data.winners = ranking.filter(entry => entry.score === best).map(entry => entry.id);
    state.data.deadline = null;
  }

  function tick(state, time) {
    const {deadline} = state.data;
    if (deadline === null || !state.players.some(player => player.online && !player.left)) return false;
    if (time < deadline) return replaceMissingHolder(state);
    if (state.phase === 'search' && state.data.flow) finish(state);
    else if (state.phase === 'search') reveal(state, time);
    else if (state.phase === 'reveal') advance(state, time);
    else return false;
    return true;
  }

  function canSubmit(state, seat, time) {
    const player = state.players[seat];
    const data = state.data;
    return state.phase === 'search' && player.online && !player.left
      && (!data.relay || (data.relay.holderId === player.id && time >= data.relay.unlockAt
        && state.players.some(other => other.id !== player.id && other.online && !other.left)))
      && (data.flow ? time >= data.flow.players[seat].unlockAt : data.selections[seat] === null)
      && (data.deadline === null || time < data.deadline);
  }

  function revealWhenReady(state, time) {
    if (state.data.flow || state.data.relay) return false;
    if (state.phase === 'search' && state.players.some(player => player.online && !player.left)
      && state.players.every((player, seat) => player.left || state.data.selections[seat] !== null)) {
      reveal(state, time);
      return true;
    }
    return false;
  }

  function renewRelayChallenge(data) {
    data.roundId = crypto.randomUUID();
    data.pair = createSignalPair(data.config.density, data.pair.solution, random);
  }

  function replaceMissingHolder(state) {
    const {data} = state;
    if (!data.relay || state.phase !== 'search') return false;
    const holder = state.players.find(player => player.id === data.relay.holderId);
    if (holder?.online && !holder.left) return false;
    const next = state.players.find(player => player.online && !player.left);
    if (!next) return false;
    data.relay = {holderId: next.id, unlockAt: 0, event: {type: 'absence'}};
    renewRelayChallenge(data);
    return true;
  }

  function onLeave(state, time) {
    if (state.data.relay && ['search', 'reveal'].includes(state.phase)
      && state.players.filter(player => !player.left).length === 1) {
      state.data.roundScores ??= state.players.map(() => 0);
      finish(state);
      return true;
    }
    return replaceMissingHolder(state) || revealWhenReady(state, time);
  }

  function submitRelay(state, seat, targetId, selection, time) {
    const {data} = state;
    const fromId = state.players[seat].id;
    const target = state.players.find(player => player.id === targetId && player.id !== fromId && player.online && !player.left);
    if (!target) throw new Error('Escolha outro jogador conectado para receber o desafio.');
    const correct = selection.every(symbol => data.pair.solution.includes(symbol));
    if (correct) {
      data.scores[seat]++;
      data.relay = {holderId: target.id, unlockAt: 0, event: {type: 'pass', fromId}};
    } else {
      data.relay.unlockAt = time + RELAY_RETRY_DELAY;
      data.relay.event = {type: 'miss'};
    }
    renewRelayChallenge(data);
  }

  function isCurrentRound(data, command, seat) {
    const roundId = data.flow ? data.flow.pairs[data.flow.players[seat]?.index]?.id : data.roundId;
    return command.matchId === data.matchId && command.roundId === roundId;
  }

  function command(state, seat, input, time) {
    const data = state.data;
    const {type} = input;
    if (['configure', 'start', 'rematch'].includes(type)) {
      if (state.players[seat].id !== state.leaderId) throw new Error('Apenas o líder pode fazer isso.');
      if (type === 'rematch') {
        if (state.phase !== 'finished') throw new Error('A partida ainda não terminou.');
        start(state, time);
        return;
      }
      if (state.phase !== 'lobby') throw new Error('A partida já começou.');
      const config = configFor({density: input.density ?? data.config.density, seconds: input.seconds ?? data.config.seconds,
        mode: input.mode ?? data.config.mode});
      if (type === 'start') start(state, time, config);
      else data.config = config;
      return;
    }
    if (!isCurrentRound(data, input, seat)) throw new Error('A rodada mudou. Aguarde a atualização.');
    if (type === 'next' && solo && state.phase === 'reveal' && data.config.seconds === 0) {
      advance(state, time);
      return;
    }
    if (type !== 'submit' || !canSubmit(state, seat, time)) throw new Error('O desafio já encerrou ou sua resposta já foi confirmada.');
    const progress = data.flow?.players[seat];
    const pair = progress ? data.flow.pairs[progress.index] : data.pair;
    const selection = input.selection;
    const triple = data.config.mode === 'triple';
    if (!Array.isArray(selection) || selection.length < (progress || data.relay ? 2 : 1) || selection.length > (triple ? 1 : 2)
      || new Set(selection).size !== selection.length || !selection.every(symbol => pair.response.includes(symbol))) {
      if (triple) throw new Error('Escolha um símbolo da barra de opções.');
      if (progress || data.relay) throw new Error('Escolha dois símbolos da barra de opções.');
      throw new Error('Escolha um ou dois símbolos do painel de resposta.');
    }
    if (data.relay) {
      submitRelay(state, seat, input.targetId, selection, time);
      return;
    }
    if (progress) {
      progress.earned = selection.filter(symbol => pair.solution.includes(symbol)).length;
      data.scores[seat] += progress.earned;
      progress.index++;
      progress.unlockAt = time + FLOW_INPUT_DELAY;
      flowPair(data, progress.index);
      return;
    }
    data.selections[seat] = [...selection];
    revealWhenReady(state, time);
  }

  function view(state, seat, time) {
    const data = state.data;
    const progress = data.flow?.players[seat];
    const pair = progress ? data.flow.pairs[progress.index] : data.pair;
    const revealed = !progress && (state.phase === 'reveal' || state.phase === 'finished');
    return {
      config: {...data.config}, matchId: data.matchId, roundId: progress ? pair.id : data.roundId, round: progress ? progress.index + 1 : data.round,
      totalRounds: TOTAL_ROUNDS, deadline: data.deadline, now: time,
      reference: [...(pair?.reference ?? [])], response: [...(pair?.response ?? [])],
      ...(pair?.extraReferences && {extraReferences: pair.extraReferences.map(symbols => [...symbols])}),
      carry: pair?.carry ?? null, earned: progress?.earned ?? null, unlockAt: progress?.unlockAt ?? data.relay?.unlockAt ?? 0,
      ...(data.relay && {relay: {holderId: data.relay.holderId, event: data.relay.event}}),
      selection: data.selections[seat] ? [...data.selections[seat]] : null,
      solution: revealed ? [...data.pair.solution] : null,
      scores: [...data.scores], roundScores: revealed ? [...data.roundScores] : null,
      winners: [...data.winners], submissions: data.selections.filter(Boolean).length,
      canSubmit: canSubmit(state, seat, Math.max(time, progress?.unlockAt ?? data.relay?.unlockAt ?? 0)),
    };
  }

  return {create, view, command, tick, onLeave, isCurrentRound};
}

function buildSolo(state, random) {
  const rules = createSignalRules({solo: true, random});
  function tick(now = Date.now()) {
    const changed = rules.tick(state, now);
    if (changed) state.revision++;
    return changed;
  }
  return {
    checkpoint: () => structuredClone(state),
    tick,
    dispatch(id, input, now = Date.now()) {
      tick(now);
      if (id !== state.leaderId) return {ok: false, error: 'Você não participa desta partida.'};
      try {
        rules.command(state, 0, input, now);
        state.revision++;
        return {ok: true};
      } catch (error) {
        return {ok: false, error: error.message};
      }
    },
    view(id, now = Date.now()) {
      if (id !== state.leaderId) return null;
      return {...rules.view(state, 0, now), seat: 0, revision: state.revision, phase: state.phase,
        leaderId: id, players: state.players.map(player => ({...player})), events: [], ready: []};
    },
  };
}

export function createSignal({leader, config, random = Math.random} = {}) {
  const player = {...leader, online: true, left: false};
  const data = createSignalRules({solo: true}).create(config);
  return buildSolo({players: [player], leaderId: player.id, phase: 'lobby', revision: 0, data}, random);
}

export function restoreSignal(checkpoint, {random = Math.random} = {}) {
  return buildSolo(structuredClone(checkpoint), random);
}
