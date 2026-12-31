import test from 'node:test';
import assert from 'node:assert/strict';
import {createParty,restoreParty} from './game.mjs';
import {PARTY_GAMES,getPartyGame} from './catalog.mjs';
import {createPartyChild} from './child-game.mjs';
const ids=Array.from({length:10},(_,i)=>'10000000-0000-4000-8000-'+String(i+1).padStart(12,'0'));
function group(count=2){const engine=createParty({leader:{id:ids[0],name:'Ana'},now:1000});for(let i=1;i<count;i++)assert(engine.dispatch(ids[i],{type:'join',name:'Pessoa '+i},1000).ok);return engine;}
const launch=(engine,game='uno')=>engine.dispatch(ids[0],{type:'launch',game},1000);
test('party validates leader, capacities and all connected members without silently dropping anyone',()=>{
  const alone=group(1);assert.equal(launch(alone).ok,false);
  const g=group(2);assert.equal(g.dispatch(ids[1],{type:'launch',game:'uno'}).ok,false);assert.equal(launch(g,'unknown').ok,false);
  g.dispatch(ids[1],{type:'presence',online:false});assert.equal(launch(g).ok,false);g.dispatch(ids[1],{type:'join',name:'Beto'});assert(launch(g).ok);
  const v=g.view(ids[0]);assert.deepEqual(v.current.participants,ids.slice(0,2));assert.equal(v.current.code.startsWith('uno-'),true);assert.equal(launch(g).ok,false);assert.equal(g.dispatch(ids[1],{type:'return'}).ok,false);assert(g.dispatch(ids[0],{type:'return'}).ok);
  const many=group(7);assert.equal(launch(many,'uno').ok,false);assert.equal(launch(many,'xadrez').ok,false);assert(launch(many,'traco').ok);
  const full=group(8);assert.equal(full.dispatch(ids[8],{type:'join',name:'Extra'}).ok,false);
});
test('stable party restores selection, transfers leadership and only removes absent lobby participants',()=>{
  const g=group(2);assert(launch(g,'stop').ok);const saved=g.checkpoint(),restored=restoreParty(saved);assert.deepEqual(restored.checkpoint().current,saved.current);
  assert(restored.dispatch(ids[2],{type:'join',name:'Depois'}).ok);assert(!restored.view(ids[2]).current.participants.includes(ids[2]));
  assert.equal(restored.dispatch(ids[0],{type:'remove',playerId:ids[1]}).ok,false);
  restored.dispatch(ids[0],{type:'leave'});assert.equal(restored.view(ids[1]).leaderId,ids[1]);assert(restored.dispatch(ids[1],{type:'return'}).ok);
  assert.equal(restored.dispatch(ids[1],{type:'remove',playerId:ids[2]}).ok,false);restored.dispatch(ids[2],{type:'presence',online:false});assert(restored.dispatch(ids[1],{type:'remove',playerId:ids[2]}).ok);assert.equal(restored.view(ids[2]).removed,true);
});
test('all sixteen child factories preserve real identities, player-specific views and game capacity',()=>{
  assert.equal(PARTY_GAMES.length,16);assert.equal(new Set(PARTY_GAMES.map(g=>g.id)).size,16);
  for(const game of PARTY_GAMES){
    const party=group(2);assert(launch(party,game.id).ok);const state=party.checkpoint(),child=createPartyChild({current:state.current,players:state.players,now:1000});
    assert.equal(child.game,game.id);assert.deepEqual(child.state.players.map(p=>p.id),ids.slice(0,2));assert.equal(child.state.leaderId,ids[0]);assert.equal(child.views.length,2);assert(child.views.every(v=>v.view));
    assert.equal(child.code.split('-').at(-1).length,7);assert.equal(game.path,game.id+'/index.html');assert(getPartyGame(game.id));
    assert.equal(['uno','stop','forca','traco','the-mind','sinal-duplo'].includes(game.id),child.state.phase==='lobby');
    const coordinator=JSON.stringify(party.view(ids[0]));for(const forbidden of ['"hands"','"deck"','"word"','"drafts"','"data"'])assert(!coordinator.includes(forbidden));
  }
});

test('Sinal Duplo prepares the chosen density and clock for groups of two to four',()=>{
  const larger=group(5);
  assert.match(launch(larger,'sinal-duplo').error,/até 4 pessoas/);
  assert.equal(larger.checkpoint().current,null);
  for(const count of [2,3,4]){
    const party=group(count);
    assert(launch(party,'sinal-duplo').ok);
    const {current,players}=party.checkpoint(),density=count===2?4:6,seconds=count===2?20:10;
    const child=createPartyChild({current,players,config:{density,seconds},now:1000});
    assert.match(child.code,/^sinal-[a-z0-9]{7}$/);
    assert.deepEqual(child.state.players.map(player=>player.id),ids.slice(0,count));
    assert(child.views.every(({view})=>view.phase==='lobby'&&view.config.density===density&&view.config.seconds===seconds));
  }
});

test('Sinuca starts with 2 to 4 members and a larger party stays in the lobby',()=>{
  const larger=group(5);
  assert.match(launch(larger,'sinuca').error,/até 4 pessoas/);
  assert.equal(larger.checkpoint().current,null);
  for(const count of [2,3,4]){
    const party=group(count);
    assert(launch(party,'sinuca').ok);
    const {current,players}=party.checkpoint();
    const child=createPartyChild({current,players,config:{capacity:2},now:1000});
    assert.equal(child.state.phase,'game');
    assert.equal(child.state.data.capacity,count);
    assert.equal(child.state.data.match.count,count);
    assert.deepEqual(child.state.players.map(player=>player.id),ids.slice(0,count));
    assert(child.views.every(({view})=>view.phase==='game'&&view.match.shot===0));
  }
});

test('Ludo accepts two to four members and rejects an invalid mode without changing the party',()=>{
  const tooLarge=group(5);
  const denied=launch(tooLarge,'ludo');
  assert.match(denied.error,/até 4 pessoas/);
  assert.equal(tooLarge.checkpoint().current,null);
  for(const count of [2,3,4]){
    const party=group(count);
    assert.equal(party.dispatch(ids[0],{type:'launch',game:'ludo',config:{mode:'survival'}}).ok,false);
    assert.equal(party.checkpoint().current,null);
    assert(launch(party,'ludo').ok);
    const {current,players}=party.checkpoint();
    const child=createPartyChild({current,players,now:1000});
    assert.equal(current.mode,'classic');
    assert.equal(child.state.phase,'game');
    assert.equal(child.state.data.match.mode,'classic');
    assert.equal(child.state.data.capacity,count);
    assert.deepEqual(child.state.players.map(player=>player.id),ids.slice(0,count));
  }
});
