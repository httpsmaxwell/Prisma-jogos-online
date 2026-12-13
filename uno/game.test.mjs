import test from 'node:test';
import assert from 'node:assert/strict';
import {createUno, restoreUno, sortHand} from './game.mjs';
import {chooseBotMove, botColor} from './bot.mjs';

function seeded(seed = 1) {
  return () => { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296; };
}
const card = (color, value, id = color + value + Math.random()) => ({id, color, value});

function table(n = 3, random = seeded(7)) {
  const e = createUno({leader: {id: 'p1', name: 'Ana'}, random});
  for (let i = 2; i <= n; i++) e.dispatch('p' + i, {type: 'join', name: 'P' + i});
  assert.ok(e.dispatch('p1', {type: 'start'}).ok);
  return e;
}
// Monta uma situação específica a partir de uma partida já iniciada.
function setup(e, {hands, top, color, turn = 'p1', pending = 0, pendingType = null}) {
  const s = e.checkpoint();
  for (const [id, h] of Object.entries(hands)) s.hands[id] = h;
  s.discard = [top]; s.color = color ?? (top.color === 'wild' ? 'red' : top.color);
  s.turnId = turn; s.pending = pending; s.pendingType = pendingType; s.drawn = null; s.unoId = null; s.direction = 1;
  return restoreUno(s, {leaderId: 'p1'});
}
const base = e => { const v = e.view('p1'); return {matchId: v.matchId, roundId: v.roundId, round: v.round}; };

test('baralho tem 108 cartas e a mesa começa com sete por jogador e carta numérica', () => {
  const e = table(4), s = e.checkpoint();
  const all = [...s.deck, ...s.discard, ...Object.values(s.hands).flat()];
  assert.equal(all.length, 108);
  assert.equal(new Set(all.map(c => c.id)).size, 108);
  for (const id of ['p1', 'p2', 'p3', 'p4']) assert.equal(s.hands[id].length, 7);
  assert.match(s.discard[0].value, /^\d$/);
});

test('empilhamento: +2 sobre +2 e +4 sobre +2/+4 valem; +2 sobre +4 não', () => {
  const mk = (pendingType, pending) => setup(table(), {
    hands: {p1: [card('red', 'draw2', 'a'), card('wild', 'draw4', 'b'), card('red', '5', 'c')], p2: [card('red', '1', 'x')], p3: [card('red', '2', 'y')]},
    top: card(pendingType === 'draw4' ? 'wild' : 'red', pendingType, 't'), color: 'red', pending, pendingType
  });
  let e = mk('draw2', 2), v = e.view('p1');
  assert.deepEqual(v.playableIds.sort(), ['a', 'b']);
  e = mk('draw4', 4); v = e.view('p1');
  assert.deepEqual(v.playableIds, ['b']);
  const r = e.dispatch('p1', {...base(e), type: 'play', cardId: 'b', color: 'blue'});
  assert.ok(r.ok);
  assert.equal(e.view('p2').pending, 8);
});

test('comprar com compra acumulada entrega tudo de uma vez e pula a vez', () => {
  const e = setup(table(), {hands: {p1: [card('red', '5', 'c')], p2: [card('red', '1', 'x')], p3: [card('red', '2', 'y')]}, top: card('red', 'draw2', 't'), pending: 6, pendingType: 'draw2'});
  assert.ok(e.dispatch('p1', {...base(e), type: 'draw'}).ok);
  const v = e.view('p1');
  assert.equal(v.hand.length, 7);
  assert.equal(v.pending, 0);
  assert.equal(v.turnId, 'p2');
});

test('última carta encerra a partida, mesmo sendo +2', () => {
  const e = setup(table(), {hands: {p1: [card('red', 'draw2', 'a')], p2: [card('red', '1', 'x')], p3: [card('red', '2', 'y')]}, top: card('red', '7', 't')});
  e.dispatch('p1', {...base(e), type: 'play', cardId: 'a'});
  const v = e.view('p2');
  assert.equal(v.phase, 'finished');
  assert.equal(v.winnerId, 'p1');
  assert.equal(v.hand.length, 1);
});

test('UNO: esquecer permite denúncia (+2); chamar junto da jogada evita', () => {
  const hands = () => ({p1: [card('red', '5', 'a'), card('red', '6', 'b')], p2: [card('red', '1', 'x'), card('red', '3', 'z')], p3: [card('red', '2', 'y')]});
  let e = setup(table(), {hands: hands(), top: card('red', '7', 't')});
  e.dispatch('p1', {...base(e), type: 'play', cardId: 'a', uno: false});
  assert.equal(e.view('p2').unoId, 'p1');
  assert.ok(e.dispatch('p2', {...base(e), type: 'catch'}).ok);
  assert.equal(e.view('p1').hand.length, 3);
  e = setup(table(), {hands: hands(), top: card('red', '7', 't')});
  e.dispatch('p1', {...base(e), type: 'play', cardId: 'a', uno: true});
  assert.equal(e.view('p2').unoId, null);
  assert.equal(e.dispatch('p2', {...base(e), type: 'catch'}).ok, false);
});

test('quem sai na própria vez passa a vez para o próximo da fila', () => {
  const e = setup(table(4), {hands: {p1: [card('red', '5')], p2: [card('red', '1')], p3: [card('red', '2')], p4: [card('red', '3')]}, top: card('red', '7', 't'), turn: 'p2'});
  e.dispatch('p2', {type: 'leave'});
  assert.equal(e.view('p1').turnId, 'p3');
  assert.equal(e.view('p1').phase, 'playing');
  // sentido anti-horário
  const f = setup(table(4), {hands: {p1: [card('red', '5')], p2: [card('red', '1')], p3: [card('red', '2')], p4: [card('red', '3')]}, top: card('red', '7', 't'), turn: 'p3'});
  const s = f.checkpoint(); s.direction = -1;
  const g = restoreUno(s, {leaderId: 'p1'});
  g.dispatch('p3', {type: 'leave'});
  assert.equal(g.view('p1').turnId, 'p2');
});

test('sobrando um só jogador, ele vence', () => {
  const e = table(2);
  e.dispatch('p2', {type: 'leave'});
  const v = e.view('p1');
  assert.equal(v.phase, 'finished');
  assert.equal(v.winnerId, 'p1');
});

test('sortHand agrupa por cor e depois por valor, coringas por último', () => {
  const sorted = sortHand([card('wild', 'draw4'), card('blue', '3'), card('red', 'draw2'), card('red', '9'), card('red', '0'), card('green', 'skip'), card('wild', 'wild')]);
  assert.deepEqual(sorted.map(c => c.color + c.value), ['red0', 'red9', 'reddraw2', 'greenskip', 'blue3', 'wildwild', 'wilddraw4']);
});

test('botColor escolhe a cor mais frequente na mão', () => {
  const hand = [card('green', '1'), card('green', '2'), card('blue', '3'), card('wild', 'wild')];
  assert.equal(botColor(hand, () => 0), 'green');
});

test('bot guarda coringa quando há carta de cor e usa +4 contra ameaça de UNO', () => {
  const e = setup(table(3), {hands: {p1: [card('red', '5', 'a'), card('wild', 'draw4', 'w'), card('blue', '2', 'z')], p2: [card('red', '1', 'x'), card('red', '2', 'x2'), card('red', '3', 'x3')], p3: [card('red', '2', 'y'), card('red', '3', 'y2'), card('red', '4', 'y3')]}, top: card('red', '7', 't')});
  assert.equal(chooseBotMove(e.view('p1'), {random: () => 0.1}).cmd.cardId, 'a');
  const t = setup(table(3), {hands: {p1: [card('red', '5', 'a'), card('wild', 'draw4', 'w'), card('blue', '2', 'z')], p2: [card('red', '1', 'x'), card('red', '2', 'x2')], p3: [card('red', '2', 'y'), card('red', '3', 'y2'), card('red', '4', 'y3')]}, top: card('red', '7', 't')});
  assert.equal(chooseBotMove(t.view('p1'), {random: () => 0.1}).cmd.cardId, 'w');
});

test('partidas completas só com bots sempre terminam sem comandos inválidos', () => {
  for (let seed = 1; seed <= 40; seed++) {
    const random = seeded(seed), e = table(2 + seed % 5, random);
    let steps = 0;
    while (e.view('p1').phase === 'playing') {
      assert.ok(++steps < 3000, 'partida não terminou (seed ' + seed + ')');
      const turn = e.view('p1').turnId, v = e.view(turn), b = {matchId: v.matchId, roundId: v.roundId, round: v.round};
      const move = chooseBotMove(v, {random});
      if (move.catch) assert.ok(e.dispatch(turn, {...b, type: 'catch'}).ok);
      const r = e.dispatch(turn, {...b, ...move.cmd});
      assert.ok(r.ok, 'seed ' + seed + ': ' + r.error);
    }
    const total = Object.values(e.checkpoint().hands).flat().length + e.checkpoint().deck.length + e.checkpoint().discard.length;
    assert.equal(total, 108);
  }
});

test('duas pessoas empilham +2 e +4, bloqueiam +2 após +4 e compram o total correto', () => {
  const cases = [
    {pile:['draw2'], total:2},
    {pile:['draw4'], total:4},
    {pile:['draw2','draw2'], total:4},
    {pile:['draw2','draw4'], total:6},
    {pile:['draw4','draw4'], total:8},
  ];
  for(const {pile,total} of cases){
    const hands={
      p1:[card('red','3','p1-base'),card('red','draw2','p1-dois'),card('wild','draw4','p1-quatro')],
      p2:[card('red','5','p2-base'),card('red','draw2','p2-dois'),card('wild','draw4','p2-quatro')],
    };
    const e=setup(table(2),{hands,top:card('red','7','top')});
    const play=(id,cardId)=>e.dispatch(id,{...base(e),type:'play',cardId,color:'red',uno:true});
    for(const [i,type] of pile.entries()){
      const actor=i===0?'p1':'p2';
      assert.equal(play(actor,actor+(type==='draw2'?'-dois':'-quatro')).ok,true);
    }
    const buyer=pile.length===1?'p2':'p1';
    const other=buyer==='p1'?'p2':'p1';
    const before=e.view(buyer);
    const otherHand=e.view(other).hand;
    assert.equal(before.pending,total);
    assert.equal(before.turnId,buyer);
    assert.equal(play(buyer,buyer+'-base').ok,false);
    if(pile.at(-1)==='draw4')assert.equal(play(buyer,buyer+'-dois').ok,false);
    assert.equal(e.dispatch(buyer,{...base(e),type:'draw'}).ok,true);
    const after=e.view(buyer);
    assert.equal(after.hand.length-before.hand.length,total);
    assert.equal(before.deckCount-after.deckCount,total);
    assert.deepEqual(after.hand.slice(0,before.hand.length),before.hand);
    assert.deepEqual(e.view(other).hand,otherHand);
    assert.equal(after.pending,0);
    assert.equal(after.turnId,other);
  }
});