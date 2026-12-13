import assert from 'node:assert/strict';
import test from 'node:test';
import { persistentEngine } from '../blackjack/server-common.mjs';
import { mindAdapter } from './cloud-game.mjs';

const factory = persistentEngine(mindAdapter);
const players = ['ana', 'bia', 'caio', 'dani'];
const now = 1000;

function createRoom(config) {
  return factory.create({ leader: { id: players[0], name: 'Ana' }, now, config });
}

function start(room, id = players[0], mode) {
  return room.dispatch(id, { type: 'start', mode, revision: room.view(id, now).revision }, now);
}

function createMatch(mode, playerCount = 2) {
  const room = createRoom();
  for (const id of players.slice(1, playerCount)) {
    assert.ok(room.dispatch(id, { type: 'join', name: id }, now).ok);
  }
  assert.ok(start(room, players[0], mode).ok);
  return room;
}

function play(room, id, card, overrides = {}) {
  const { revision, round } = room.view(id, now);
  return room.dispatch(id, { type: 'play', revision, round, card, ...overrides }, now);
}

function allCards(room) {
  return room.view(players[0], now).players.flatMap(({ id }) =>
    room.view(id, now).hand.map(card => ({ id, card })));
}

function nextRound(room, id = players[0], overrides = {}) {
  const { revision, round } = room.view(id, now);
  return room.dispatch(id, { type: 'next', revision, round, ...overrides }, now);
}

for (const playerCount of [2, 3, 4]) test(`${playerCount} pessoas jogam seis rodadas alternadas com mãos privadas e aceitam revanche`, () => {
  const lobby = createRoom();
  assert.equal(lobby.view(players[0], now).phase, 'lobby');
  assert.deepEqual(lobby.view(players[0], now).hand, []);
  assert.equal(play(lobby, players[0], 1).ok, false);
  const participants = players.slice(0, playerCount);
  assert.equal(start(lobby).ok, false);
  for (const id of participants.slice(1)) {
    assert.ok(lobby.dispatch(id, { type: 'join', name: id }, now).ok);
    assert.equal(lobby.view(id, now).phase, 'lobby');
    assert.deepEqual(lobby.view(id, now).cardCounts, lobby.view(id, now).players.map(() => 0));
  }
  if (playerCount === 4) assert.equal(lobby.dispatch('quinto', { type: 'join' }, now).ok, false);
  assert.equal(start(lobby, participants[1]).ok, false);
  assert.ok(lobby.dispatch(participants[1], { type: 'presence', online: false }, now).ok);
  assert.equal(start(lobby).ok, false);
  assert.ok(lobby.dispatch(participants[1], { type: 'join' }, now).ok);
  assert.ok(start(lobby, players[0], 'quick').ok);
  assert.equal(lobby.dispatch('atrasado', { type: 'join' }, now).ok, false);

  let match = lobby;
  const originalMatchId = match.view(players[0], now).matchId;
  for (let round = 1; round <= 6; round++) {
    const cards = allCards(match);
    const count = 2 + Math.floor((round - 1) / 2);
    assert.equal(cards.length, count * playerCount);
    assert.equal(new Set(cards.map(({ card }) => card)).size, cards.length);
    assert.ok(cards.every(({ card }) => Number.isInteger(card) && card >= 1 && card <= 72));

    for (const id of participants) {
      const view = match.view(id, now);
      assert.equal(view.round, round);
      assert.deepEqual(view.cardCounts, Array(playerCount).fill(count));
      assert.equal(view.partnerCount, count * (playerCount - 1));
      assert.equal(view.hand.length, count);
      assert.equal(view.direction, round % 2 === 1 ? 'asc' : 'desc');
      assert.equal(Object.hasOwn(view, 'hands'), false);
      assert.equal(Object.hasOwn(view, 'data'), false);
    }

    cards.sort((a, b) => round % 2 === 1 ? a.card - b.card : b.card - a.card);
    for (const { id, card } of cards) {
      assert.ok(play(match, id, card).ok);
      assert.equal(match.view(id, now).lastPlay.correct, true);
      assert.equal(match.view(id, now).lastPlay.round, round);
      assert.equal(match.view(id, now).mistakes, 0);
      match = factory.restore(match.checkpoint());
    }
  }

  for (const id of participants) {
    const view = match.view(id, now);
    assert.equal(view.outcome, 'win');
    assert.equal(view.round, view.totalRounds);
    assert.equal(view.hand.length, 0);
    assert.deepEqual(view.cardCounts, Array(playerCount).fill(0));
  }

  const rematch = id => match.dispatch(id, { type: 'rematch', revision: match.view(id, now).revision }, now);
  const accept = id => match.dispatch(id, {
    type: 'message', message: { type: 'prisma-rematch-ready', round: originalMatchId },
  }, now);
  assert.ok(accept(players[0]).ok);
  assert.equal(rematch(players[0]).ok, false);
  for (const id of participants.slice(1)) assert.ok(accept(id).ok);
  assert.ok(rematch(players[1]).ok);
  const replay = match.view(players[0], now);
  assert.notEqual(replay.matchId, originalMatchId);
  assert.equal(replay.round, 1);
  assert.equal(replay.outcome, null);
  assert.equal(replay.lastPlay, null);
  assert.deepEqual(replay.ready, []);
});

test('jogadas incorretas removem apenas a carta jogada e três erros encerram a partida', () => {
  const match = createMatch();
  const wrong = allCards(match).sort((a, b) => b.card - a.card).slice(0, 3);
  for (const [{ id, card }, index] of wrong.map((entry, index) => [entry, index])) {
    const partner = players.slice(0, 2).find(other => other !== id);
    const partnerHand = match.view(partner, now).hand;
    assert.ok(play(match, id, card).ok);
    const view = match.view(id, now);
    assert.equal(view.mistakes, index + 1);
    assert.equal(view.lastPlay.correct, false);
    assert.ok(!view.hand.includes(card));
    assert.deepEqual(match.view(partner, now).hand, partnerHand);
    assert.equal(view.outcome, index === 2 ? 'loss' : null);
  }
  const [last] = allCards(match);
  assert.equal(play(match, last.id, last.card).ok, false);
});

test('o motor bloqueia carta alheia, comandos obsoletos e jogadas durante ausência', () => {
  const match = createMatch();
  const [{ id, card }, second] = allCards(match).sort((a, b) => a.card - b.card);
  const partner = players.slice(0, 2).find(other => other !== id);
  assert.equal(play(match, partner, card).ok, false);
  assert.equal(play(match, id, card, { round: 0 }).ok, false);
  assert.ok(match.dispatch(partner, { type: 'presence', online: false }, now).ok);
  assert.equal(play(match, id, card).ok, false);
  assert.ok(match.dispatch(partner, { type: 'join', name: 'Bia' }, now).ok);

  const revision = match.view(id, now).revision;
  assert.ok(play(match, id, card).ok);
  const saved = match.checkpoint();
  assert.equal(play(match, second.id, second.card, { revision }).ok, false);
  assert.deepEqual(match.checkpoint(), saved);
  assert.ok(play(match, second.id, second.card).ok);
});


test('saída antes do início libera vaga e saída definitiva encerra uma partida ativa', () => {
  const room = createRoom();
  for (const id of players.slice(1)) assert.ok(room.dispatch(id, { type: 'join', name: id }, now).ok);
  assert.ok(room.dispatch(players[1], { type: 'leave' }, now).ok);
  assert.equal(room.view(players[0], now).phase, 'lobby');
  const replacement = 'eli';
  assert.ok(room.dispatch(replacement, { type: 'join', name: replacement }, now).ok);
  assert.ok(start(room).ok);
  assert.deepEqual(room.view(players[0], now).cardCounts, [2, 2, 2, 2]);

  assert.ok(room.dispatch(players[0], { type: 'leave' }, now).ok);
  for (const id of [players[2], players[3], replacement]) {
    assert.equal(room.view(id, now).phase, 'game');
    assert.equal(room.view(id, now).outcome, 'abandoned');
  }
  const remainingCard = room.view(replacement, now).hand[0];
  assert.equal(play(room, replacement, remainingCard).ok, false);
});

for (const playerCount of [2, 3, 4]) {
  test(`Desafio com ${playerCount} pessoas resolve as duas pilhas de forma independente`, () => {
    const match = createMatch('duel', playerCount);
    for (let round = 1; round <= 6; round++) {
      const view = match.view(players[0], now);
      assert.equal(view.mode, 'duel');
      assert.deepEqual(view.piles, { asc: null, desc: null });
      const cards = allCards(match);
      const odd = cards.filter(({ card }) => card % 2 === 1).sort((a, b) => a.card - b.card);
      const even = cards.filter(({ card }) => card % 2 === 0).sort((a, b) => b.card - a.card);
      assert.ok(odd.length > 0 && even.length > 0);

      for (const { id, card } of [...even, ...odd]) {
        assert.ok(play(match, id, card).ok);
        const played = match.view(id, now);
        assert.equal(played.lastPlay.correct, true);
        assert.equal(played.mistakes, 0);
        if (played.round === round) {
          assert.equal(played.piles[card % 2 === 0 ? 'desc' : 'asc'].card, card);
          if (card % 2 === 1) assert.equal(played.piles.desc.card, even.at(-1).card);
        }
      }
    }
    assert.equal(match.view(players[1], now).outcome, 'win');
  });

  test(`Às cegas com ${playerCount} pessoas preserva o segredo até revelar a rodada`, () => {
    const participants = players.slice(0, playerCount);
    let match = createMatch('blind', playerCount);
    for (let round = 1; round <= 6; round++) {
      const cards = allCards(match).sort((a, b) => round % 2 === 1 ? a.card - b.card : b.card - a.card);
      assert.equal(nextRound(match).ok, false);
      for (const [index, { id, card }] of cards.entries()) {
        assert.ok(play(match, id, card).ok);
        match = factory.restore(match.checkpoint());
        const review = index === cards.length - 1;
        for (const participant of participants) {
          const view = match.view(participant, now);
          assert.equal(view.mode, 'blind');
          assert.equal(view.round, round);
          assert.equal(view.blindCount, index + 1);
          assert.equal(view.lastPlay, null);
          assert.equal(Object.hasOwn(view, 'blindPlays'), false);
          assert.deepEqual(view.cardCounts, participants.map(id => review ? 0 : id === participant ? view.hand.length : null));
          assert.equal(view.review, review);
          assert.equal(view.revealCorrect, review ? true : null);
          assert.deepEqual(view.reveal, review ? cards.map(entry => entry.card) : []);
        }
      }
      assert.equal(nextRound(match, players[1]).ok, false);
      assert.equal(nextRound(match, players[0], { round: round - 1 }).ok, false);
      if (round < 6) assert.ok(nextRound(match).ok);
    }
    const end = match.view(players[0], now);
    assert.equal(end.outcome, 'win');
    assert.equal(end.mistakes, 0);
    assert.equal(nextRound(match).ok, false);
    for (const id of participants) {
      assert.ok(match.dispatch(id, {
        type: 'message', message: { type: 'prisma-rematch-ready', round: end.matchId },
      }, now).ok);
    }
    assert.ok(match.dispatch(players[0], { type: 'rematch', revision: end.revision }, now).ok);
    const replay = match.view(players[0], now);
    assert.equal(replay.mode, 'blind');
    assert.equal(replay.round, 1);
    assert.equal(replay.review, false);
    assert.equal(replay.blindCount, 0);
  });
}

test('Às cegas desconta um erro por revelação e encerra no terceiro', () => {
  const match = createMatch('blind');
  for (let round = 1; round <= 3; round++) {
    const cards = allCards(match).sort((a, b) => round % 2 === 1 ? b.card - a.card : a.card - b.card);
    for (const [index, { id, card }] of cards.entries()) {
      assert.ok(play(match, id, card).ok);
      if (index < cards.length - 1) assert.equal(match.view(id, now).mistakes, round - 1);
    }
    const view = match.view(players[0], now);
    assert.equal(view.revealCorrect, false);
    assert.equal(view.mistakes, round);
    assert.equal(view.outcome, round === 3 ? 'loss' : null);
    if (round < 3) assert.ok(nextRound(match).ok);
  }
});

test('Às cegas retoma sem vazar a pilha e preserva o segredo após abandono', () => {
  const match = createMatch('blind');
  const first = allCards(match)[0];
  assert.ok(play(match, first.id, first.card).ok);
  assert.ok(match.dispatch(players[1], { type: 'presence', online: false }, now).ok);
  const second = allCards(match)[0];
  assert.equal(play(match, second.id, second.card).ok, false);
  assert.ok(match.dispatch(players[1], { type: 'join' }, now).ok);
  assert.ok(play(match, second.id, second.card).ok);
  assert.ok(match.dispatch(players[1], { type: 'leave' }, now).ok);
  const view = match.view(players[0], now);
  assert.equal(view.outcome, 'abandoned');
  assert.equal(view.blindCount, 2);
  assert.equal(view.revealCorrect, null);
  assert.deepEqual(view.reveal, []);
});

test('um modo inválido não inicia a partida e o modo padrão é Clássico e partidas antigas continuam no Rápido', () => {
  const room = createRoom();
  assert.ok(room.dispatch(players[1], { type: 'join' }, now).ok);
  assert.equal(start(room, players[0], 'invalid').ok, false);
  assert.equal(room.view(players[0], now).phase, 'lobby');
  assert.ok(start(room).ok);
  assert.equal(room.view(players[0], now).mode, 'classic');
  const saved = room.checkpoint();
  delete saved.data.mode;
  delete saved.data.settings;
  assert.equal(factory.restore(saved).view(players[0], now).mode, 'quick');
});

test('o limite de vagas é persistido e não impede a retomada de quem já entrou', () => {
  const room = createRoom({mode: 'hard', capacity: 2});
  assert.deepEqual(room.view(players[0], now).settings, {mode: 'hard', capacity: 2});
  assert.ok(room.dispatch(players[1], {type: 'join'}, now).ok);
  const restored = factory.restore(room.checkpoint());
  assert.equal(restored.dispatch(players[2], {type: 'join'}, now).ok, false);
  assert.ok(restored.dispatch(players[1], {type: 'join'}, now).ok);
  assert.ok(start(restored).ok);
  assert.equal(restored.view(players[0], now).mode, 'hard');
  const {id, card} = allCards(restored).sort((a, b) => b.card - a.card)[0];
  assert.ok(play(restored, id, card).ok);
  assert.equal(restored.view(id, now).outcome, 'loss');
});

test('o Clássico mantém ordem crescente nas seis rodadas da variante', () => {
  const room = createMatch('classic', 4);
  for (let round = 1; round <= 6; round++) {
    const before = room.view(players[0], now);
    assert.equal(before.direction, 'asc');
    assert.equal(before.round, round);
    assert.equal(before.maxMistakes, 3);
    const cards = allCards(room).sort((a, b) => a.card - b.card);
    assert.ok(cards.every(({card}) => card >= 1 && card <= 100));
    for (const {id, card} of cards) assert.ok(play(room, id, card).ok);
  }
  assert.equal(room.view(players[0], now).outcome, 'win');
});
