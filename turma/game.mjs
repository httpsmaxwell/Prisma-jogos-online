import {getPartyGame} from './catalog.mjs';
const copy=value=>structuredClone(value),validId=value=>typeof value==='string'&&/^[a-f0-9-]{36}$/i.test(value);
const clean=value=>String(value||'Jogador').trim().slice(0,20)||'Jogador';
export function createParty({leader,now=Date.now()}={}){
  if(!validId(leader?.id))throw Error('Identificação inválida.');
  return restoreParty({schema:1,game:'turma',version:0,phase:'lobby',leaderId:leader.id,players:[{id:leader.id,name:clean(leader.name),online:true,left:false}],current:null,createdAt:now});
}
export function restoreParty(saved){
  if(saved?.schema!==1||saved.game!=='turma'||!['lobby','playing','closed'].includes(saved.phase)||!Array.isArray(saved.players)||!saved.players.length||saved.players.length>8||saved.players.some(p=>!validId(p.id))||new Set(saved.players.map(p=>p.id)).size!==saved.players.length||!saved.players.some(p=>p.id===saved.leaderId))throw Error('Sala da turma inválida.');
  const state=copy(saved),available=()=>state.players.filter(p=>!p.left&&p.online);
  function elect(){if(!state.players.some(p=>p.id===state.leaderId&&p.online&&!p.left)){const next=available()[0];if(next)state.leaderId=next.id;}}
  return {
    checkpoint:()=>copy(state),
    view(id,now=Date.now()){
      const self=state.players.find(p=>p.id===id);
      if(!self||self.left)return {game:'turma',removed:true,phase:state.phase,players:[],leaderId:state.leaderId,version:state.version,now};
      return copy({...state,now});
    },
    dispatch(actor,command,now=Date.now()){
      const bad=error=>({ok:false,error}),ok=()=>{state.version++;return {ok:true};};
      if(!validId(actor)||!command||typeof command.type!=='string')return bad('Ação inválida.');
      let self=state.players.find(p=>p.id===actor);
      if(command.type==='join'){
        if(state.phase==='closed')return bad('Esta sala foi encerrada.');
        if(self){self.left=false;self.online=true;self.name=clean(command.name||self.name);elect();return ok();}
        if(state.players.filter(p=>!p.left).length>=8)return bad('A sala está cheia. São até oito pessoas.');
        state.players=state.players.filter(p=>!p.left);state.players.push({id:actor,name:clean(command.name),online:true,left:false});elect();return ok();
      }
      if(!self||self.left)return bad('Você não participa desta sala.');
      if(command.type==='presence'){self.online=command.online===true;elect();return ok();}
      if(command.type==='leave'){
        self.left=true;self.online=false;elect();
        // Revogar a turma também encerra a filha: a identificação antiga não
        // deve continuar recebendo mãos ou palavras por uma aba já aberta.
        if(state.current?.participants?.includes(actor)||state.current?.players?.includes(actor)){state.current=null;state.phase='lobby';}
        if(state.players.every(p=>p.left)){state.phase='closed';state.current=null;}return ok();
      }
      if(!self.online)return bad('Reconecte para continuar.');
      if(actor!==state.leaderId)return bad('Somente o líder pode escolher o jogo.');
      if(command.type==='remove'){
        const target=state.players.find(p=>p.id===command.playerId&&!p.left);
        if(state.phase!=='lobby'||!target||target.id===actor||target.online)return bad('Só é possível remover uma pessoa ausente antes da partida.');
        target.left=true;target.online=false;return ok();
      }
      if(command.type==='return'){state.current=null;state.phase='lobby';return ok();}
      if(command.type==='launch'){
        if(state.current)return bad('Volte à sala da turma antes de escolher outro jogo.');
        const game=getPartyGame(command.game),players=state.players.filter(p=>!p.left);
        if(!game)return bad('Escolha um jogo disponível.');
        if(players.length<game.min)return bad('Convide mais uma pessoa para jogar.');
        if(players.length>game.max)return bad(game.max===2?'Este jogo é para duas pessoas. Escolha um jogo para a turma.':'Este jogo aceita até '+game.max+' pessoas.');
        if(players.some(p=>!p.online))return bad('Aguarde a turma reconectar antes de escolher o jogo.');
        const mode=game.id==='ludo'?command.config?.mode??'classic':null;
        if(game.id==='ludo'&&mode!=='classic'&&mode!=='quick')return bad('Escolha Clássico ou Rápido para jogar Ludo.');
        const code=game.prefix+'-'+crypto.randomUUID().replaceAll('-','').slice(0,7);
        state.current={game:game.id,code,leaderId:state.leaderId,players:players.map(p=>p.id),participants:players.map(p=>p.id),revision:crypto.randomUUID(),createdAt:now};
        if(mode)state.current.mode=mode;
        state.phase='playing';return ok();
      }
      return bad('Ação não permitida.');
    }
  };
}
