import {createMatch} from './game.mjs';
export const blackjackAdapter={
 game:'blackjack',prefix:'blackjack',fields:{move:['move'],rematch:[]},
 create:()=>({match:null,wins:[0,0],counted:-1}),
 join(s){s.phase='game';s.data.match=createMatch(s.players.map(p=>p.name),undefined,{againstDealer:false}).checkpoint();this.count(s);},
 count(s){const d=s.data,m=createMatch(s.players.map(p=>p.name),undefined,{againstDealer:false,saved:d.match}),v=m.state();if(v.done&&d.counted!==v.version){d.counted=v.version;if(v.duelWinner!==null)d.wins[v.duelWinner]++;}},
 command(s,seat,c){const d=s.data;if(!d.match)throw Error('Aguarde seu amigo entrar.');const m=createMatch(s.players.map(p=>p.name),undefined,{againstDealer:false,saved:d.match});const move=c.type==='rematch'?{action:'again',version:m.state().version}:c.move;if(c.type==='move'&&(!move||!['hit','stand'].includes(move.action)))throw Error('Jogada inválida.');if(!m.act(seat,move))throw Error('Não é sua vez ou esta jogada já foi aplicada.');d.match=m.checkpoint();this.count(s);},
 over:s=>Boolean(s.data.match?.round.done),round:s=>String(s.data.match?.version),
 view(s,seat){const d=s.data;if(!d.match)return {snapshot:null,wins:d.wins};const v=createMatch(s.players.map(p=>p.name),undefined,{againstDealer:false,saved:d.match}).state();return {snapshot:{...v,players:v.players.map((p,i)=>({...p,cards:v.done||i===seat?p.cards:p.cards.map(()=>null)}))},wins:d.wins};}
};
