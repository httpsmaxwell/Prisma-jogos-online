export const SYMBOL_IDS = Object.freeze(Array.from({length: 18}, (_, index) => index));
const TOTAL_ROUNDS = 8;
const REVEAL_MS = 2000;

function shuffled(values, random) {
  const result = [...values];
  for (let index = result.length - 1; index > 0; index--) {
    const other = Math.floor(random() * (index + 1));
    [result[index], result[other]] = [result[other], result[index]];
  }
  return result;
}

export function createSignalPair(density, previous = [], random = Math.random) {
  if (density !== 4 && density !== 6) throw new Error('Escolha quatro ou seis símbolos.');
  const deck = shuffled(SYMBOL_IDS, random);
  if (previous.includes(deck[0]) && previous.includes(deck[1])) {
    [deck[1], deck[2]] = [deck[2], deck[1]];
  }
  const solution = deck.slice(0, 2);
  return {
    solution,
    reference: shuffled(deck.slice(0, density), random),
    response: shuffled([...solution, ...deck.slice(density, 2 * density - 2)], random),
  };
}

export function createSignalRules({solo = false, random = Math.random} = {}) {
  const allowedSeconds = solo ? [0, 10, 20] : [10, 20];
  const minimum = solo ? 1 : 2;

  function configFor(source) {
    const density = source?.density ?? 6;
    const seconds = source?.seconds ?? (solo ? 0 : 10);
    if (![4, 6].includes(density) || !allowedSeconds.includes(seconds)) {
      throw new Error('Escolha a quantidade de símbolos e um tempo válido.');
    }
    return {density, seconds};
  }

  function create(config) {
    return {
      config: {
        density: [4, 6].includes(config?.density) ? config.density : 6,
        seconds: allowedSeconds.includes(config?.seconds) ? config.seconds : solo ? 0 : 10,
      },
      capacity: solo ? 1 : ([2, 3, 4].includes(config?.capacity) ? config.capacity : 4),
      matchId: null, roundId: null, round: 0, deadline: null,
      pair: null, scores: [], selections: [], roundScores: null, winners: [],
    };
  }

  function openRound(state, time) {
    const data = state.data;
    state.phase = 'search';
    data.round++;
    data.roundId = crypto.randomUUID();
    data.pair = createSignalPair(data.config.density, data.pair?.solution, random);
    data.selections = state.players.map(() => null);
    data.roundScores = null;
    data.deadline = data.config.seconds ? time + data.config.seconds * 1000 : null;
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
    openRound(state, time);
  }

  function reveal(state, time) {
    const data = state.data;
    data.roundScores = data.selections.map(selection =>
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
    state.phase = 'finished';
    const ranking = state.players.flatMap((player, seat) => player.left ? [] : [{id: player.id, score: state.data.scores[seat]}]);
    const best = Math.max(...ranking.map(entry => entry.score));
    state.data.winners = ranking.filter(entry => entry.score === best).map(entry => entry.id);
    state.data.deadline = null;
  }

  function tick(state, time) {
    const {deadline} = state.data;
    if (deadline === null || time < deadline || !state.players.some(player => player.online && !player.left)) return false;
    if (state.phase === 'search') reveal(state, time);
    else if (state.phase === 'reveal') advance(state, time);
    else return false;
    return true;
  }

  function canSubmit(state, seat, time) {
    const player = state.players[seat];
    const data = state.data;
    return state.phase === 'search' && player.online && !player.left && data.selections[seat] === null
      && (data.deadline === null || time < data.deadline);
  }

  function revealWhenReady(state, time) {
    if (state.phase === 'search' && state.players.some(player => player.online && !player.left)
      && state.players.every((player, seat) => player.left || state.data.selections[seat] !== null)) {
      reveal(state, time);
      return true;
    }
    return false;
  }

  function isCurrentRound(data, command) {
    return command.matchId === data.matchId && command.roundId === data.roundId;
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
      const config = configFor({density: input.density ?? data.config.density, seconds: input.seconds ?? data.config.seconds});
      if (type === 'start') start(state, time, config);
      else data.config = config;
      return;
    }
    if (!isCurrentRound(data, input)) throw new Error('A rodada mudou. Aguarde a atualização.');
    if (type === 'next' && solo && state.phase === 'reveal' && data.config.seconds === 0) {
      advance(state, time);
      return;
    }
    if (type !== 'submit' || !canSubmit(state, seat, time)) throw new Error('O desafio já encerrou ou sua resposta já foi confirmada.');
    const selection = input.selection;
    if (!Array.isArray(selection) || selection.length < 1 || selection.length > 2
      || new Set(selection).size !== selection.length || !selection.every(symbol => data.pair.response.includes(symbol))) {
      throw new Error('Escolha um ou dois símbolos do painel de resposta.');
    }
    data.selections[seat] = [...selection];
    revealWhenReady(state, time);
  }

  function view(state, seat, time) {
    const data = state.data;
    const revealed = state.phase === 'reveal' || state.phase === 'finished';
    return {
      config: {...data.config}, matchId: data.matchId, roundId: data.roundId, round: data.round,
      totalRounds: TOTAL_ROUNDS, deadline: data.deadline, now: time,
      reference: [...(data.pair?.reference ?? [])], response: [...(data.pair?.response ?? [])],
      selection: data.selections[seat] ? [...data.selections[seat]] : null,
      solution: revealed ? [...data.pair.solution] : null,
      scores: [...data.scores], roundScores: revealed ? [...data.roundScores] : null,
      winners: [...data.winners], submissions: data.selections.filter(Boolean).length,
      canSubmit: canSubmit(state, seat, time),
    };
  }

  return {create, view, command, tick, revealWhenReady, isCurrentRound};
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
