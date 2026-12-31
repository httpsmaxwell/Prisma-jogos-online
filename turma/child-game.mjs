import {createUno} from '../uno/game.mjs';
import {createStop} from '../stop/game.mjs';
import {createHangman} from '../forca/game.mjs';
import {createTrace} from '../traco/game.mjs';
import {createDuel} from '../entre-pontos/cloud-engine.mjs';
import {createBoardRoom} from '../tabuleiro/cloud-game.mjs';
import {persistentEngine} from '../blackjack/server-common.mjs';
import {blackjackAdapter} from '../blackjack/cloud-game.mjs';
import {navalAdapter} from '../batalha-naval/cloud-game.mjs';
import {memoryAdapter} from '../jogo-da-memoria/cloud-game.mjs';
import {mindAdapter} from '../the-mind/cloud-game.mjs';
import {ludoAdapter} from '../ludo/cloud-game.mjs';
import {sinucaAdapter} from '../sinuca/cloud-game.mjs';
import {signalAdapter} from '../sinal-duplo/cloud-game.mjs';
import {getPartyGame} from './catalog.mjs';
export function createPartyChild({current,players,config,now=Date.now()}){
  const game=getPartyGame(current?.game),chosen=(current?.players||[]).map(id=>players.find(p=>p.id===id));
  if(!game||chosen.some(p=>!p||p.left)||chosen.length<game.min||chosen.length>game.max)throw Error('Participantes inválidos para este jogo.');
  const leader=chosen.find(p=>p.id===current.leaderId);if(!leader)throw Error('Líder inválido.');
  const options={leader:{id:leader.id,name:leader.name},now,config};
  const startAdapter=game.id==='ludo'?ludoAdapter:game.id==='sinuca'?sinucaAdapter:null;
  let engine;
  if(game.id==='uno')engine=createUno(options);
  else if(game.id==='stop')engine=createStop(options);
  else if(game.id==='forca')engine=createHangman({...options,config:{...config,mode:'online'}});
  else if(game.id==='traco')engine=createTrace(options);
  else if(['damas','xadrez'].includes(game.id))engine=createBoardRoom({...options,game:game.id});
  else if(['entre-pontos','connect-four','jogo-da-velha'].includes(game.id))engine=createDuel(game.id,options);
  else if(startAdapter)engine=persistentEngine(startAdapter).create({...options,config:{capacity:chosen.length,mode:current.mode}});
  else if(game.id==='sinal-duplo')engine=persistentEngine(signalAdapter).create({...options,config:{density:config?.density,seconds:config?.seconds,capacity:chosen.length}});
  else engine=persistentEngine({'blackjack':blackjackAdapter,'batalha-naval':navalAdapter,'jogo-da-memoria':memoryAdapter,'the-mind':mindAdapter}[game.id]).create(options);
  for(const player of chosen){if(player.id===leader.id)continue;const result=engine.dispatch(player.id,{type:'join',name:player.name},now);if(!result.ok)throw Error(result.error);}
  if(startAdapter){
    const command={type:'start',revision:engine.checkpoint().revision};
    if(game.id==='sinuca')command.tableTheme=config?.tableTheme;
    const result=engine.dispatch(leader.id,command,now);
    if(!result.ok)throw Error(result.error);
  }
  const state=engine.checkpoint(),seen=Object.fromEntries(chosen.map(p=>[p.id,now]));
  return {code:current.code,game:game.id,state,seen,views:chosen.map(p=>({user_id:p.id,view:engine.view(p.id,now)}))};
}
