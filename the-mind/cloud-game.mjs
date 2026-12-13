const TOTAL_ROUNDS = 6;
const MAX_MISTAKES = 3;
const NUMBER_LIMIT = 72;
const MIN_PLAYERS = 2;
const MAX_PLAYERS = 4;
const MODES = ['classic', 'hard', 'quick', 'duel', 'blind'];
const isAscending = mode => mode === 'classic' || mode === 'hard';
const errorLimit = mode => mode === 'hard' ? 1 : MAX_MISTAKES;

const directionFor = (round, mode) => !isAscending(mode) && round % 2 === 0 ? 'desc' : 'asc';
const pileFor = card => card % 2 === 0 ? 'desc' : 'asc';
const emptyPiles = () => ({ asc: null, desc: null });

function deal(round, playerCount, mode) {
  const count = 2 + Math.floor((round - 1) / 2);
  const deck = Array.from({ length: isAscending(mode) ? 100 : NUMBER_LIMIT }, (_, index) => index + 1);
  const cards = new Uint32Array(count * playerCount);
  crypto.getRandomValues(cards);
  for (const [index, random] of cards.entries()) {
    const next = index + Math.floor(random / 2 ** 32 * (deck.length - index));
    [deck[index], deck[next]] = [deck[next], deck[index]];
  }
  if (mode === 'duel' && deck.slice(0, cards.length).every(card => pileFor(card) === pileFor(deck[0]))) {
    const last = cards.length - 1;
    const opposite = deck.findIndex(card => pileFor(card) !== pileFor(deck[0]));
    [deck[last], deck[opposite]] = [deck[opposite], deck[last]];
  }
  return Array.from({ length: playerCount }, (_, seat) =>
    deck.slice(seat * count, (seat + 1) * count).sort((a, b) => a - b));
}

function startMindMatch(state, mode) {
  state.phase = 'game';
  state.data = {
    matchId: crypto.randomUUID(),
    round: 1,
    settings: state.data.settings,
    mode,
    hands: deal(1, state.players.length, mode),
    mistakes: 0,
    outcome: null,
    lastPlay: null,
    ...(mode === 'classic' ? { assist: {votes: [], used: false, discarded: []} } : {}),
    ...(mode === 'duel' ? { piles: emptyPiles() } : {}),
    ...(mode === 'blind' ? { blindPlays: [], revealCorrect: null } : {}),
  };
}

function advanceRound(state) {
  const data = state.data;
  data.round++;
  if (data.assist && !data.assist.used) data.assist.votes = [];
  data.hands = deal(data.round, state.players.length, data.mode);
  if (data.mode === 'duel') data.piles = emptyPiles();
  if (data.mode === 'blind') {
    data.blindPlays = [];
    data.revealCorrect = null;
  }
}

function playBlind(data, hand, index) {
  const [card] = hand.splice(index, 1);
  data.blindPlays.push(card);
  if (data.hands.some(cards => cards.length > 0)) return;

  const ascending = directionFor(data.round) === 'asc';
  data.revealCorrect = data.blindPlays.every((value, position, played) =>
    position === 0 || (ascending ? played[position - 1] < value : played[position - 1] > value));
  if (!data.revealCorrect) data.mistakes++;
  if (data.mistakes === MAX_MISTAKES) data.outcome = 'loss';
  else if (data.round === TOTAL_ROUNDS) data.outcome = 'win';
}

function completeRound(state) {
  if (state.data.hands.some(hand => hand.length > 0)) return;
  if (state.data.round === TOTAL_ROUNDS) state.data.outcome = 'win';
  else advanceRound(state);
}

function approveAssist(state, seat, matchId) {
  const {data, players} = state;
  const assist = data.assist;
  if (matchId !== data.matchId || !assist || assist.used)
    throw new Error('A ajuda em grupo está indisponível.');
  const id = players[seat].id;
  if (assist.votes.includes(id)) throw new Error('Seu voto já foi confirmado.');
  assist.votes.push(id);
  if (assist.votes.length !== players.length) return;

  const lowest = Math.min(...data.hands.flat());
  const hand = data.hands.find(cards => cards[0] === lowest);
  hand.shift();
  assist.discarded = [lowest];
  assist.used = true;
  completeRound(state);
}

export const mindAdapter = {
  game: 'the-mind',
  prefix: 'mind',
  maxPlayers: MAX_PLAYERS,
  capacity: state => state.data.settings?.capacity ?? MAX_PLAYERS,
  fields: { start: ['mode'], play: ['card'], next: [], assist: ['matchId'], rematch: [] },
  acceptPreviousRevision(state, seat, command) {
    // Votes commute and reveal no private information before everyone approves.
    return command.type === 'assist' && Number.isInteger(command.revision)
      && command.revision >= 0 && command.revision < state.revision
      && command.matchId === state.data.matchId && command.round === state.data.round;
  },
  create: config => ({
    settings: {
      mode: MODES.includes(config?.mode) ? config.mode : 'classic',
      capacity: [2, 3, 4].includes(config?.capacity) ? config.capacity : MAX_PLAYERS,
    },
    matchId: null,
    round: 0,
    hands: [],
    mistakes: 0,
    outcome: null,
    lastPlay: null,
  }),
  join() {},
  onLeave(state) {
    if (state.phase === 'game' && !state.data.outcome) state.data.outcome = 'abandoned';
  },
  command(state, seat, command) {
    const data = state.data;
    const mode = data.mode ?? 'quick';
    if (command.type === 'start') {
      if (state.phase !== 'lobby') throw new Error('A partida já começou.');
      if (state.players[seat].id !== state.leaderId)
        throw new Error('Somente o líder pode começar a partida.');
      const players = state.players.filter(player => !player.left);
      if (players.length < MIN_PLAYERS || players.length > MAX_PLAYERS)
        throw new Error('Reúna de 2 a 4 pessoas para começar.');
      if (players.some(player => !player.online))
        throw new Error('Aguarde todos se conectarem para começar.');
      const selectedMode = command.mode ?? data.settings?.mode ?? 'quick';
      if (!MODES.includes(selectedMode)) throw new Error('Escolha um modo de jogo válido.');
      state.players = players;
      startMindMatch(state, selectedMode);
      return;
    }
    if (command.type === 'rematch') {
      startMindMatch(state, mode);
      return;
    }
    if (!['play', 'next', 'assist'].includes(command.type) || state.phase !== 'game' || data.outcome)
      throw new Error('Esta partida não aceita jogadas agora.');
    if (state.players.some(player => !player.online || player.left))
      throw new Error('Aguarde a volta do grupo para jogar.');
    if (command.round !== data.round)
      throw new Error('A rodada mudou. Aguarde a atualização da partida.');

    if (command.type === 'assist') {
      approveAssist(state, seat, command.matchId);
      return;
    }

    if (command.type === 'next') {
      if (mode !== 'blind' || data.revealCorrect === null)
        throw new Error('Aguarde a revelação das cartas.');
      if (state.players[seat].id !== state.leaderId)
        throw new Error('Somente o líder pode avançar a rodada.');
      advanceRound(state);
      return;
    }

    const hand = data.hands[seat];
    const index = hand.indexOf(command.card);
    if (index < 0) throw new Error('Esta carta não está na sua mão.');

    if (mode === 'blind') {
      playBlind(data, hand, index);
      return;
    }

    let remaining = data.hands.flat();
    const direction = mode === 'duel' ? pileFor(command.card) : directionFor(data.round, mode);
    if (mode === 'duel') remaining = remaining.filter(card => pileFor(card) === direction);
    const expected = direction === 'asc' ? Math.min(...remaining) : Math.max(...remaining);
    const correct = command.card === expected;
    hand.splice(index, 1);
    data.lastPlay = { card: command.card, seat, correct, round: data.round };
    if (mode === 'duel') data.piles[direction] = data.lastPlay;
    if (!correct) data.mistakes++;

    if (data.mistakes >= errorLimit(mode)) data.outcome = 'loss';
    else completeRound(state);
  },
  over: state => ['win', 'loss'].includes(state.data.outcome),
  round: state => state.data.matchId,
  view({ data, players }, seat) {
    const cardCounts = players.map((_, index) => data.hands[index]?.length ?? 0);
    const mode = data.mode ?? 'quick';
    const revealCorrect = mode === 'blind' ? data.revealCorrect : null;
    const review = revealCorrect !== null;
    return {
      matchId: data.matchId,
      round: data.round,
      totalRounds: TOTAL_ROUNDS,
      mode,
      direction: directionFor(data.round, mode),
      settings: data.settings ?? {mode: 'quick', capacity: MAX_PLAYERS},
      hand: [...(data.hands[seat] || [])],
      cardCounts: mode === 'blind' && !review
        ? cardCounts.map((count, index) => index === seat ? count : null)
        : cardCounts,
      partnerCount: cardCounts.reduce((total, count) => total + count, 0) - cardCounts[seat],
      mistakes: data.mistakes,
      maxMistakes: errorLimit(mode),
      lives: mode === 'classic' ? Math.max(0, MAX_MISTAKES - data.mistakes) : null,
      assist: data.assist ? {
        available: !data.assist.used && !data.outcome,
        votes: [...data.assist.votes],
        used: data.assist.used,
        discarded: [...data.assist.discarded],
      } : null,
      outcome: data.outcome,
      lastPlay: data.lastPlay ? { ...data.lastPlay } : null,
      piles: data.piles ? structuredClone(data.piles) : emptyPiles(),
      blindCount: data.blindPlays?.length ?? 0,
      review,
      reveal: review ? [...data.blindPlays] : [],
      revealCorrect,
    };
  },
};
