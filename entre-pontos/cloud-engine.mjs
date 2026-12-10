// Estado autoritativo dos três duelos públicos. Nenhum snapshot enviado pelo cliente é aceito.
import {replay, starterOf} from '../jogo-da-velha/game.mjs';
const clone=value=>structuredClone(value);
const id=()=>crypto.randomUUID();
const prefixes={'entre-pontos':'pontinhos','connect-four':'connect','jogo-da-velha':'velha'};
export const duelPrefix=game=>prefixes[game];
export function createDuel(game,{leader,config={},now=Date.now()}={}){
  const n=[4,5,7,10].includes(Number(config.n))?Number(config.n):5;
  return restoreDuel({game,leaderId:leader.id,players:[{...leader,online:true,left:false}],config:{n,turnLimit:config.turnLimit===30?30:0,hostSymbol:config.hostSymbol==='O'?'O':'X'},phase:'lobby',round:1,scores:[0,0],draws:0,ready:[],version:1,createdAt:now,roundKey:id(),data:null,event:null});
}
export function restoreDuel(saved){
  const s=clone(saved);
  const pos=actor=>s.players.findIndex(p=>p.id===actor);
  function reset(now){
    s.phase='playing';s.roundKey=id();s.ready=[];
    if(s.game==='connect-four')s.data={roundKey:s.roundKey,b:Array.from({length:6},()=>Array(7).fill(0)),cur:s.round%2?1:2,over:false,draw:false,winner:0,win:null,last:null};
    else if(s.game==='jogo-da-velha')s.data={moves:[]};
    else {const n=s.config.n;s.data={h:Array.from({length:n},()=>Array(n-1).fill(0)),v:Array.from({length:n-1},()=>Array(n).fill(0)),own:Array.from({length:n-1},()=>Array(n-1).fill(-1)),turn:(s.round-1)%2,score:[0,0],over:false,last:null,lastBy:0,streak:0,best:[0,0],moves:0,deadline:s.config.turnLimit?now+30000:0};}
  }
  const symbol=i=>i===0?s.config.hostSymbol:(s.config.hostSymbol==='X'?'O':'X');
  function validEdge(e){const n=s.config.n;return e&&['h','v'].includes(e.t)&&Number.isInteger(e.r)&&Number.isInteger(e.c)&&e.r>=0&&e.c>=0&&(e.t==='h'?e.r<n&&e.c<n-1:e.r<n-1&&e.c<n);}
  function edgeMove(e,now){
    const d=s.data,n=s.config.n;if(!validEdge(e)||d[e.t][e.r][e.c])return false;
    const who=d.turn;d[e.t][e.r][e.c]=who+1;d.moves++;d.last=clone(e);d.lastBy=who;
    const adj=e.t==='h'?[[e.r-1,e.c],[e.r,e.c]]:[[e.r,e.c-1],[e.r,e.c]];let got=0;
    for(const [r,c]of adj)if(r>=0&&r<n-1&&c>=0&&c<n-1&&d.own[r][c]<0&&d.h[r][c]&&d.h[r+1][c]&&d.v[r][c]&&d.v[r][c+1]){d.own[r][c]=who;d.score[who]++;got++;}
    if(got){d.streak+=got;d.best[who]=Math.max(d.best[who],d.streak);}else{d.streak=0;d.turn=1-who;}
    d.over=d.score[0]+d.score[1]===(n-1)**2;d.deadline=d.over||!s.config.turnLimit?0:now+30000;
    if(d.over){s.phase='result';if(d.score[0]!==d.score[1])s.scores[d.score[0]>d.score[1]?0:1]++;else s.draws++;}return true;
  }
  function tick(now){if(s.game!=='entre-pontos'||s.phase!=='playing'||!s.data.deadline||s.data.deadline>now)return;const d=s.data;for(const t of ['h','v'])for(let r=0;r<d[t].length;r++)for(let c=0;c<d[t][r].length;c++)if(!d[t][r][c]){edgeMove({t,r,c},now);s.version++;return;}}
  const api={
    checkpoint:()=>clone(s),migrateLeader(actor){if(s.players.some(p=>p.id===actor&&!p.left))s.leaderId=actor;},
    dispatch(actor,c,now=Date.now()){
      const ok=()=>{s.version++;return {ok:true};},bad=error=>({ok:false,error});
      let i=pos(actor),p=s.players[i];
      if(c.type==='join'){
        if(p){if(p.left)return bad('Você saiu desta sala. Peça um novo convite.');p.online=true;p.name=String(c.name||p.name).slice(0,20);return ok();}
        if(s.players.length>=2||s.phase!=='lobby')return bad('Esta sala já está completa.');
        s.players.push({id:actor,name:String(c.name||'Jogador 2').slice(0,20),online:true,left:false});reset(now);return ok();
      }
      if(!p||p.left)return bad('Você não participa desta sala.');
      if(c.type==='presence'){p.online=Boolean(c.online);return ok();}
      if(c.type==='leave'){p.left=true;p.online=false;s.phase='closed';return ok();}
      tick(now);
      if(c.type==='tick')return ok();
      if(c.type==='signal'){
        const packet=c.packet,allowed=packet?.type==='prisma-emoji'||/^prisma-party-(offer|accept|ack|start|go|cancel|busy|left)$/.test(packet?.type||'');
        if(!allowed||JSON.stringify(packet).length>1800)return bad('Mensagem inválida.');
        if(packet.type==='prisma-emoji'&&!['👏','😂','😮','🔥','😎','🤔','😅','🤝'].includes(packet.emoji))return bad('Reação inválida.');
        s.event={id:id(),actor,at:now,packet:{...clone(packet),from:p.name}};return ok();
      }
      if(c.type==='rematch'){
        if(s.phase!=='result'||c.roundKey!==s.roundKey)return bad('A rodada ainda não terminou.');
        if(!s.ready.includes(actor))s.ready.push(actor);if(s.ready.length===2){s.round++;reset(now);}return ok();
      }
      if(c.type!=='move'||s.phase!=='playing'||c.roundKey!==s.roundKey)return bad('A rodada mudou. Aguarde a sincronização.');
      if(s.game==='jogo-da-velha'){
        const d=s.data,current=replay(d.moves,starterOf(s.round));if(current.turn!==symbol(i)||current.outcome)return bad('Aguarde sua vez.');
        const next=replay([...d.moves,c.index],starterOf(s.round));if(!next)return bad('Escolha uma casa livre.');d.moves.push(c.index);
        if(next.outcome){s.phase='result';if(next.outcome.winner)s.scores[symbol(0)===next.outcome.winner?0:1]++;else s.draws++;}return ok();
      }
      if(s.game==='entre-pontos'){if(s.data.turn!==i)return bad('Aguarde sua vez.');return edgeMove(c.e,now)?ok():bad('Escolha uma linha livre.');}
      const d=s.data,col=c.c;if(d.cur!==i+1)return bad('Aguarde sua vez.');if(!Number.isInteger(col)||col<0||col>6)return bad('Coluna inválida.');
      let r=5;while(r>=0&&d.b[r][col])r--;if(r<0)return bad('Esta coluna está cheia.');d.b[r][col]=i+1;d.last=[r,col];
      for(const [dr,dc]of [[0,1],[1,0],[1,1],[1,-1]]){const cells=[[r,col]];for(const sign of [-1,1])for(let k=1;k<7;k++){const rr=r+dr*k*sign,cc=col+dc*k*sign;if(rr<0||rr>5||cc<0||cc>6||d.b[rr][cc]!==i+1)break;cells.push([rr,cc]);}if(cells.length>=4){d.win=cells;d.winner=i+1;d.over=true;break;}}
      if(d.over){s.scores[i]++;s.phase='result';}else if(d.b[0].every(Boolean)){d.over=d.draw=true;s.draws++;s.phase='result';}else d.cur=2-i;return ok();
    },
    view(actor,now=Date.now()){
      const i=pos(actor),names=s.players.map(p=>p.name),v={game:s.game,phase:s.phase,players:clone(s.players),leaderId:s.leaderId,slot:i,round:s.round,roundKey:s.roundKey,ready:clone(s.ready),scores:clone(s.scores),draws:s.draws,config:clone(s.config),data:clone(s.data),event:clone(s.event),now};
      if(s.game==='jogo-da-velha')v.series={names:{[symbol(0)]:names[0],[symbol(1)]:names[1]||'Jogador 2'},wins:{[symbol(0)]:s.scores[0],[symbol(1)]:s.scores[1]},draws:s.draws,moves:s.data?.moves||[],round:s.round};
      return v;
    }
  };return api;
}
