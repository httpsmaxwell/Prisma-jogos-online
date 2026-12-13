const TOTAL_ROUNDS = 6;
const MAX_MISTAKES = 3;
const NUMBER_LIMIT = 72;

function deal(round) {
  const count = 2 + Math.floor((round - 1) / 2);
  const deck = Array.from({ length: NUMBER_LIMIT }, (_, index) => index + 1);
  const cards = new Uint32Array(count * 2);
  crypto.getRandomValues(cards);
  for (const [index, random] of cards.entries()) {
    const next = index + Math.floor(random / 2 ** 32 * (deck.length - index));
    [deck[index], deck[next]] = [deck[next], deck[index]];
  }
  return [
    deck.slice(0, count).sort((a, b) => a - b),
    deck.slice(count, count * 2).sort((a, b) => a - b),
  ];
}

function startMindMatch(state) {
  state.phase = 'game';
  state.data = {
    matchId: crypto.randomUUID(),
    round: 1,
    hands: deal(1),
    mistakes: 0,
    outcome: null,
    lastPlay: null,
  };
}

export const mindAdapter = {
  game: 'the-mind',
  prefix: 'mind',
  fields: { play: ['card'], rematch: [] },
  create: () => ({
    matchId: null,
    round: 0,
    hands: [[], []],
    mistakes: 0,
    outcome: null,
    lastPlay: null,
  }),
  join: startMindMatch,
  command(state, seat, command) {
    const data = state.data;
    if (command.type === 'rematch') {
      startMindMatch(state);
      return;
    }
    if (command.type !== 'play' || state.phase !== 'game' || data.outcome)
      throw new Error('Esta partida não aceita jogadas agora.');
    if (state.players.some(player => !player.online || player.left))
      throw new Error('Aguarde a volta da dupla para jogar.');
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
        data.hands = deal(data.round);
      }
    }
  },
  over: state => state.data.outcome !== null,
  round: state => state.data.matchId,
  view({ data }, seat) {
    return {
      matchId: data.matchId,
      round: data.round,
      totalRounds: TOTAL_ROUNDS,
      direction: data.round % 2 === 0 ? 'desc' : 'asc',
      hand: [...data.hands[seat]],
      partnerCount: data.hands[1 - seat].length,
      mistakes: data.mistakes,
      maxMistakes: MAX_MISTAKES,
      outcome: data.outcome,
      lastPlay: data.lastPlay ? { ...data.lastPlay } : null,
    };
  },
};
