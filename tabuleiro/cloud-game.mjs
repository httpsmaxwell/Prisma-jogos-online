import {createDamas} from './damas.mjs';
import {createXadrez} from './xadrez.mjs';
import {normalizeTimeControl,createClock,remainingClock,settleClock,switchClock,timeoutResult} from './chess-clock.mjs';

const clone = value => JSON.parse(JSON.stringify(value));
const factory = game => game === 'xadrez' ? createXadrez : createDamas;
const normalizedMove = move => ({from:move.from,path:move.path.slice(),promotion:move.promotion ?? null,victims:move.victims.slice(),...(move.captured?{captured:move.captured}:{})});
export function findBoardMove(engine, value) {
  if (!value || !Array.isArray(value.path)) return null;
  return engine.moves().find(move => move.from === value.from &&
    (move.promotion ?? null) === (value.promotion ?? null) &&
    move.path.length === value.path.length && move.path.every((step,i) => step === value.path[i])) || null;
}

export function createBoardRoom({game,leader,timeControl,now=Date.now()}) {
  return restoreBoardRoom({game,leaderId:leader.id,players:[{id:leader.id,name:leader.name,online:true,left:false}],phase:'lobby',moves:[],firstSide:1,score:[0,0],roundId:0,rematch:[],version:1,createdAt:now,...(game==='xadrez'?{timeControl:normalizeTimeControl(timeControl),clock:null,result:null,endReason:null}:{})});
}

export function restoreBoardRoom(checkpoint) {
  const state = clone(checkpoint);
  if (!['damas','xadrez'].includes(state.game) || !Array.isArray(state.players) || !Array.isArray(state.moves)) throw Error('Estado de sala inválido.');
  let engine = factory(state.game)();
  for (const entry of state.moves) {
    // Checkpoints vêm exclusivamente do serviço. Reaplicar a jogada canônica salva
    // evita recalcular toda a lista de lances legais a cada presença do jogador.
    if(!Number.isInteger(entry.from)||!Array.isArray(entry.path)||!Array.isArray(entry.victims))throw Error('Posição inválida.');
    engine.play(entry);
  }
  const changed = () => { state.version++; return {ok:true}; };
  const fail = error => ({ok:false,error});
  function finish(result, reason, time) {
    settleClock(state.clock,time);
    if(state.clock)state.clock.startedAt=null;
    state.phase='finished';state.result=result;state.endReason=reason;
    if(result===1)state.score[0]++;if(result===-1)state.score[1]++;
  }
  function tick(time=Date.now()) {
    if(state.phase!=='playing'||!state.clock)return false;
    if(remainingClock(state.clock,time)[state.clock.turn]>0)return false;
    finish(timeoutResult(engine,state.clock.turn),'timeout',time);changed();return true;
  }
  function dispatch(actor,command,time=Date.now()) {
    const self = state.players.find(player => player.id === actor);
    if (command.type === 'join') {
      if (self && !self.left) { self.name=String(command.name||self.name).slice(0,20);self.online=true;return changed(); }
      if (state.phase !== 'lobby' || state.players.length >= 2) return fail('A sala já tem dois jogadores.');
      state.players.push({id:actor,name:String(command.name||'Jogador').slice(0,20),online:true,left:false});
      state.phase='playing';
      if(state.game==='xadrez')state.clock=createClock(state.timeControl,time,engine.turn());
      return changed();
    }
    if (!self || self.left) return fail('Você não participa desta sala.');
    if (command.type === 'presence') { self.online=command.online === true;return changed(); }
    if (command.type === 'leave') { self.left=true;self.online=false;return changed(); }
    const index=state.players.indexOf(self),side=state.firstSide*(index===0?1:-1);
    if (command.type === 'move') {
      if(tick(time))return {ok:true,expired:true};
      if (state.phase !== 'playing' || engine.turn() !== side) return fail('Aguarde sua vez.');
      if (command.roundId !== state.roundId || command.ply !== state.moves.length) return fail('A posição mudou. Aguarde a sincronização e tente novamente.');
      if (state.players.some(player=>player.left)) return fail('O adversário saiu desta sala.');
      const move=findBoardMove(engine,command);
      if (!move) return fail('Jogada inválida.');
      engine.play(move);state.moves.push(normalizedMove(move));
      switchClock(state.clock,engine.turn(),time);
      const result=engine.result();
      if (result !== null) finish(result,null,time);
      return changed();
    }
    if (command.type === 'rematch') {
      if (state.phase !== 'finished' || state.players.some(player=>player.left)) return fail('A revanche não está disponível.');
      if (command.roundId !== state.roundId) return fail('Esta rodada já terminou.');
      if (!state.rematch.includes(actor)) state.rematch.push(actor);
      if (state.rematch.length === 2) {
        state.firstSide*=-1;state.score.reverse();state.roundId++;state.moves=[];state.rematch=[];state.phase='playing';engine=factory(state.game)();
        if(state.game==='xadrez'){state.clock=createClock(state.timeControl,time,engine.turn());state.result=null;state.endReason=null;}
      }
      return changed();
    }
    if (command.type === 'signal') {
      const packet=command.packet;
      if (!packet || typeof packet !== 'object' || JSON.stringify(packet).length>2000) return fail('Mensagem inválida.');
      // Sinais sociais nunca passam pelo fluxo de jogadas ou alteram a posição.
      if (packet.type !== 'prisma-emoji' && !['prisma-party-left','prisma-party-offer','prisma-party-cancel','prisma-party-busy','prisma-party-accept','prisma-party-go','prisma-party-ack','prisma-party-start'].includes(packet.type)) return fail('Mensagem não permitida.');
      const clean={type:packet.type};
      if(packet.type==='prisma-emoji') {
        if(!['👏','😂','😮','🔥','😎','🤔','😅','🤝'].includes(packet.emoji))return fail('Emoji inválido.');
        clean.emoji=packet.emoji;clean.from=self.name;
      } else {
        for(const key of ['protocol','round','id','target','code','at'])if(typeof packet[key]==='string'||typeof packet[key]==='number')clean[key]=packet[key];
      }
      state.signals=[...(state.signals||[]),{actor,packet:clean,id:crypto.randomUUID(),at:time}].slice(-24);return changed();
    }
    return fail('Ação não permitida.');
  }
  return {
    dispatch,
    tick,
    checkpoint:()=>clone(state),
    migrateLeader(id) { if(state.players.some(player=>player.id===id&&!player.left))state.leaderId=id; },
    view(id,now=Date.now()) {
      const index=state.players.findIndex(player=>player.id===id),host=index===0;
      return {...clone(state),selfId:id,side:state.firstSide*(host?1:-1),now,
        position:state.phase==='lobby'?null:{moves:clone(state.moves),roundId:state.roundId,hostSide:state.firstSide,score:state.score.slice(),hostName:state.players[0].name,guestName:state.players[1]?.name||'Adversário',...(state.game==='xadrez'?{clock:clone(state.clock??null),timeControl:normalizeTimeControl(state.timeControl),result:state.result??engine.result(),endReason:state.endReason??null,now}: {})},
        wantMine:state.rematch.includes(id),wantTheirs:state.rematch.some(actor=>actor!==id)};
    },
  };
}
