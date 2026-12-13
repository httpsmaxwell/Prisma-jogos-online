const TOTAL_ROUNDS = 6;
const MAX_MISTAKES = 3;
const NUMBER_LIMIT = 72;
const MIN_PLAYERS = 2;
const MAX_PLAYERS = 4;

function deal(round, playerCount) {
  const count = 2 + Math.floor((round - 1) / 2);
  const deck = Array.from({ length: NUMBER_LIMIT }, (_, index) => index + 1);
  const cards = new Uint32Array(count * playerCount);
  crypto.getRandomValues(cards);
  for (const [index, random] of cards.entries()) {
    const next = index + Math.floor(random / 2 ** 32 * (deck.length - index));
    [deck[index], deck[next]] = [deck[next], deck[index]];
  }
  return Array.from({ length: playerCount }, (_, seat) =>
    deck.slice(seat * count, (seat + 1) * count).sort((a, b) => a - b));
}

function startMindMatch(state) {
  state.phase = 'game';
  state.data = {
    matchId: crypto.randomUUID(),
    round: 1,
    hands: deal(1, state.players.length),
    mistakes: 0,
    outcome: null,
    lastPlay: null,
  };
}

export const mindAdapter = {
  game: 'the-mind',
  prefix: 'mind',
  maxPlayers: MAX_PLAYERS,
  fields: { start: [], play: ['card'], rematch: [] },
  create: () => ({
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
    if (command.type === 'start') {
      if (state.phase !== 'lobby') throw new Error('A partida já começou.');
      if (state.players[seat].id !== state.leaderId)
        throw new Error('Somente o líder pode começar a partida.');
      const players = state.players.filter(player => !player.left);
      if (players.length < MIN_PLAYERS || players.length > MAX_PLAYERS)
        throw new Error('Reúna de 2 a 4 pessoas para começar.');
      if (players.some(player => !player.online))
        throw new Error('Aguarde todos se conectarem para começar.');
      state.players = players;
      startMindMatch(state);
      return;
    }
    if (command.type === 'rematch') {
      startMindMatch(state);
      return;
    }
    if (command.type !== 'play' || state.phase !== 'game' || data.outcome)
      throw new Error('Esta partida não aceita jogadas agora.');
    if (state.players.some(player => !player.online || player.left))
      throw new Error('Aguarde a volta do grupo para jogar.');
    if (command.round !== data.round)
      throw new Error('A rodada mudou. Aguarde a atualização da partida.');

    const hand = data.hands[seat];
    const index = hand.indexOf(command.card);
    if (index < 0) throw new Error('Esta carta não está na sua mão.');

    const remaining = data.hands.flat();
    const expected = data.round % 2 === 1 ? Math.min(...remaining) : Math.max(...remaining);
    const correct = command.card === expected;
    hand.splice(index, 1);
    data.lastPlay = { card: command.card, seat, correct, round: data.round };
    if (!correct) data.mistakes++;

    if (data.mistakes === MAX_MISTAKES) {
      data.outcome = 'loss';
    } else if (data.hands.every(cards => cards.length === 0)) {
      if (data.round === TOTAL_ROUNDS) {
        data.outcome = 'win';
      } else {
        data.round++;
        data.hands = deal(data.round, state.players.length);
      }
    }
  },
  over: state => ['win', 'loss'].includes(state.data.outcome),
  round: state => state.data.matchId,
  view({ data, players }, seat) {
    const cardCounts = players.map((_, index) => data.hands[index]?.length ?? 0);
    return {
      matchId: data.matchId,
      round: data.round,
      totalRounds: TOTAL_ROUNDS,
      direction: data.round % 2 === 0 ? 'desc' : 'asc',
      hand: [...(data.hands[seat] || [])],
      cardCounts,
      partnerCount: cardCounts.reduce((total, count) => total + count, 0) - cardCounts[seat],
      mistakes: data.mistakes,
      maxMistakes: MAX_MISTAKES,
      outcome: data.outcome,
      lastPlay: data.lastPlay ? { ...data.lastPlay } : null,
    };
  },
};
