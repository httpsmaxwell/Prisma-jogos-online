import {createGame, placeCue, shoot} from './game.mjs';

const participants = state => state.players.filter(player => !player.left);

export const sinucaAdapter = {
  game:'sinuca', prefix:'sinuca', maxPlayers:4,
  capacity:state => state.data.capacity,
  fields:{start:['tableTheme'],rematch:[],place:['x','y'],shoot:['angle','power','spinX','spinY']},
  create:config => ({
    capacity:[2,3,4].includes(config?.capacity) ? config.capacity : 4,
    match:null, matchId:null, outcome:null,
  }),
  join() {},
  onLeave(state) {
    if (state.phase !== 'game') return false;
    state.data.outcome = 'abandoned';
    state.phase = participants(state).length ? 'result' : 'closed';
    return true;
  },
  command(state, seat, command) {
    const {data} = state;
    if (command.type === 'start' || command.type === 'rematch') {
      const players = participants(state);
      if (command.type === 'start' && (state.phase !== 'lobby' || state.players[seat].id !== state.leaderId))
        throw Error('Somente o líder pode começar a partida.');
      if (command.type === 'rematch' && (state.phase !== 'result' || command.round !== data.matchId))
        throw Error('Confira a rodada antes de começar a revanche.');
      if (players.length < 2 || players.some(player => !player.online))
        throw Error('Reúna a turma e aguarde todos se conectarem.');
      const tableChoice = (command.type === 'start' ? command.tableTheme : data.tableChoice) ?? 'random';
      const match = createGame(players.length,{tableChoice});
      state.players = players;
      state.phase = 'game';
      data.match = match;
      data.tableChoice = tableChoice;
      data.matchId = crypto.randomUUID();
      data.outcome = null;
      return;
    }
    if (state.phase !== 'game' || command.round !== data.matchId) throw Error('Esta rodada não aceita tacadas.');
    if (state.players.some(player => player.left || !player.online)) throw Error('Aguarde todos se reconectarem.');
    if (data.match.turn !== seat) throw Error('Aguarde sua vez.');
    const next = command.type === 'place' ? placeCue(data.match,command.x,command.y)
      : command.type === 'shoot' ? shoot(data.match,command.angle,command.power,command.spinX,command.spinY) : null;
    if (!next) throw Error('Ação inválida para a situação da mesa.');
    data.match = next;
    if (next.phase === 'finished') {
      state.phase = 'result';
      data.outcome = 'win';
    }
  },
  over:state => state.phase === 'result',
  round:state => state.data.matchId,
  rematchPlayers:participants,
  view:({data}) => ({...data,spinSupported:true}),
};
