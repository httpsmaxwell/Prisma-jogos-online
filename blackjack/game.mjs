export const SUITS = {S:'espadas', H:'copas', D:'ouros', C:'paus'};
const RANKS = ['A','2','3','4','5','6','7','8','9','10','J','Q','K'];

export function shuffledDeck(random = Math.random) {
  const cards = Object.keys(SUITS).flatMap(suit => RANKS.map(rank => rank + suit));
  for (let i = cards.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [cards[i],cards[j]] = [cards[j],cards[i]];
  }
  return cards;
}

export function handValue(cards) {
  let total = 0, aces = 0;
  for (const card of cards) {
    const rank = card.slice(0,-1);
    if (rank === 'A') aces++;
    total += rank === 'A' ? 1 : Number(rank) || 10;
  }
  return total + (aces && total <= 11 ? 10 : 0);
}

const isBlackjack = cards => cards.length === 2 && handValue(cards) === 21;

function rankHand(cards) {
  const total = handValue(cards);
  if (total > 21) return 0;
  return isBlackjack(cards) ? 22 : total;
}

export function createRound(playerNames, deck = shuffledDeck()) {
  const players = playerNames.map(name => ({name,cards:[],result:null}));
  const dealer = [];
  const remaining = deck.slice();
  const draw = cards => cards.push(remaining.pop());
  for (let pass = 0; pass < 2; pass++) {
    players.forEach(({cards}) => draw(cards));
    draw(dealer);
  }
  let turn = -1, done = false, duelWinner = null;
  function finish() {
    if (players.some(({cards}) => rankHand(cards) > 0 && !isBlackjack(cards))) {
      while (handValue(dealer) < 17) draw(dealer);
    }
    const house = rankHand(dealer);
    players.forEach(player => {
      const rank = rankHand(player.cards);
      player.result = !rank || rank < house ? 'loss' : rank === house ? 'tie' : 'win';
    });
    if (players.length === 2) {
      const [left,right] = players.map(({cards}) => rankHand(cards));
      if (left !== right) duelWinner = left > right ? 0 : 1;
    }
    turn = -1;
    done = true;
  }
  function advance() {
    for (let i = turn + 1; i < players.length; i++) {
      if (handValue(players[i].cards) < 21) {
        turn = i;
        return;
      }
    }
    finish();
  }
  if (isBlackjack(dealer)) finish();
  else advance();

  return {
    play(seat, action) {
      if (done || seat !== turn || !['hit','stand'].includes(action)) return false;
      const {cards} = players[seat];
      if (action === 'hit') draw(cards);
      if (action === 'stand' || handValue(cards) >= 21) advance();
      return true;
    },
    snapshot() {
      return {
        turn, done, duelWinner,
        players:players.map(player => ({...player,cards:player.cards.slice()})),
        dealer:done ? dealer.slice() : [dealer[0],null],
      };
    },
  };
}

export function createMatch(names, deal = shuffledDeck) {
  let round = createRound(names,deal());
  let version = 0;
  return {
    state: () => ({...round.snapshot(),version}),
    act(seat, {action,version:expected}) {
      if (expected !== version) return false;
      if (action === 'again' && round.snapshot().done) round = createRound(names,deal());
      else if (!round.play(seat,action)) return false;
      version++;
      return true;
    },
  };
}
