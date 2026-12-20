import {createGame, move, pass, roll} from './game.mjs';

const participants = state => state.players.filter(player => !player.left);

function startMatch(state) {
  const players = participants(state);
  if (players.length < 2 || players.length > state.data.capacity)
    throw Error('Reúna de 2 a 4 jogadores para começar.');
  if (players.some(player => !player.online)) throw Error('Aguarde todos se conectarem.');
  state.players = players;
  state.phase = 'game';
  state.data.match = createGame(players.length, state.data.mode);
  state.data.matchId = crypto.randomUUID();
  state.data.outcome = null;
  state.data.lastMove = null;
}

function rollDie() {
  const value = new Uint8Array(1);
  do { crypto.getRandomValues(value); } while (value[0] >= 252);
  return (value[0] % 6) + 1;
}

export const ludoAdapter = {
  game: 'ludo',
  prefix: 'ludo',
  maxPlayers: 4,
  capacity: state => state.data.capacity,
  fields: {start: [], roll: [], move: ['piece'], pass: [], rematch: []},
  create: config => ({
    capacity: [2, 3, 4].includes(config?.capacity) ? config.capacity : 4,
    mode: config?.mode === 'quick' ? 'quick' : 'classic',
    match: null, matchId: null, outcome: null, lastMove: null,
  }),
  join() {},
  onLeave(state) {
    if (state.phase !== 'game') return false;
    state.data.outcome = 'abandoned';
    if (state.players.every(player => player.left)) state.phase = 'closed';
    else state.phase = 'result';
    return true;
  },
  command(state, seat, command) {
    const {data} = state;
    if (command.type === 'start' || command.type === 'rematch') {
      if (command.type === 'start') {
        if (state.phase !== 'lobby') throw Error('A partida já começou.');
        if (state.players[seat].id !== state.leaderId) throw Error('Somente o líder pode começar a partida.');
      } else if (command.round !== data.matchId || state.phase !== 'result') {
        throw Error('Confira a rodada antes de começar a revanche.');
      }
      startMatch(state);
      return;
    }
    if (state.phase !== 'game' || command.round !== data.matchId) throw Error('Esta partida não aceita jogadas agora.');
    if (state.players.some(player => player.left || !player.online)) throw Error('Aguarde todos se reconectarem.');
    if (seat !== data.match.turn) throw Error('Aguarde sua vez.');
    if (command.type === 'roll' && data.match.phase === 'roll') {
      data.match = roll(data.match, rollDie());
      data.lastMove = null;
    } else if (command.type === 'pass' && data.match.phase === 'pass') {
      data.match = pass(data.match);
      data.lastMove = null;
    } else if (command.type === 'move') {
      const result = move(data.match, command.piece);
      if (!result) throw Error('Escolha uma peça que possa avançar.');
      data.match = result.game;
      data.lastMove = {seat, captures: result.captures, extra: result.extra, to: result.to};
      if (result.game.winner !== null) {
        data.outcome = 'win';
        state.phase = 'result';
      }
    } else {
      throw Error('Ação indisponível nesta etapa.');
    }
  },
  over: state => state.phase === 'result',
  round: state => state.data.matchId,
  rematchPlayers: participants,
  view: ({data}) => ({...data}),
};
