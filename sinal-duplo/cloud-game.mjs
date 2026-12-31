import {createSignalRules} from './game.mjs';

const rules = createSignalRules();
const settings = ['density', 'seconds', 'mode'];

export const signalAdapter = {
  game: 'sinal-duplo',
  prefix: 'sinal',
  maxPlayers: 4,
  capacity: state => state.data.capacity,
  fields: {configure: settings, start: settings, submit: ['matchId', 'roundId', 'selection', 'targetId'], rematch: []},
  create: rules.create,
  join() {},
  tick: rules.tick,
  onLeave: (state, _seat, time) => rules.onLeave(state, time),
  command: rules.command,
  view: rules.view,
  over: state => state.phase === 'finished',
  round: state => state.data.matchId,
  rematchPlayers: state => state.players.filter(player => !player.left),
  // A queda individual não congela o relógio de uma disputa por precisão.
  pauseParticipants: () => [],
  acceptPreviousRevision(state, seat, command) {
    return command.type === 'submit' && state.phase === 'search'
      && Number.isInteger(command.revision) && command.revision >= 0 && command.revision < state.revision
      && rules.isCurrentRound(state.data, command, seat);
  },
};
