import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const html=fs.readFileSync(new URL('./index.html',import.meta.url),'utf8');
function fixture(mode='ai',conn=null,isHost=true,challenge='normal'){
 const timers=new Map();let next=0;
 const ctx={crypto,window:{PrismaMatch:{reset(){}},PrismaChallenges:{connectPosition:()=>Array.from({length:6},()=>Array(7).fill(0))}},$:()=>({value:challenge}),setTimeout(fn){timers.set(++next,fn);return next;},clearTimeout:id=>timers.delete(id)};
 const board=html.slice(html.indexOf('function blank()'),html.indexOf('/* ---------- Renderização ---------- */'));
 const rematch=html.slice(html.indexOf('function rematch()'),html.indexOf('/* ---------- Início de partida'));
 vm.runInNewContext(`const ROWS=6,COLS=7;let st=null,starter=1,thinking=false,aiTimer=null,endShown=false,lastCount=0,challengeActive=false,scores=[0,0],renders=0,sends=0;let mode=${JSON.stringify(mode)},conn=null,isHost=${isHost};function render(){renders++}function sendState(){sends++}function aiMove(){return 3}`+board+rematch+`
globalThis.ui={newGame,rematch,canPlay,setConnection(c){conn=c},get state(){return st},get thinking(){return thinking},get sends(){return sends}};`,ctx);
 ctx.ui.setConnection(conn);ctx.ui.newGame();
 return {ui:ctx.ui,timers,flush(){for(const [id,fn] of [...timers]){timers.delete(id);fn()}}};
}
test('AI starts the alternating rematch and gives the turn back after one move',()=>{
 const f=fixture();f.ui.rematch();assert.equal(f.ui.state.cur,2);assert.equal(f.ui.thinking,true);assert.equal(f.ui.canPlay(),false);assert.equal(f.timers.size,1);
 f.flush();assert.equal(f.ui.state.b[5][3],2);assert.equal(f.ui.state.cur,1);assert.equal(f.ui.canPlay(),true);assert.equal(f.timers.size,0);
 f.ui.rematch();assert.equal(f.ui.state.cur,1);assert.equal(f.timers.size,0);
});
test('a new round cancels an AI move pending from the previous round',()=>{
 const f=fixture();f.ui.rematch();assert.equal(f.timers.size,1);f.ui.rematch();f.flush();assert.equal(f.ui.state.b.flat().filter(Boolean).length,0);assert.equal(f.ui.thinking,false);
});
test('local and challenge rematches do not schedule an unwanted computer opening',()=>{
 for(const f of [fixture('pvp'),fixture('ai',null,true,'comeback')]){f.ui.rematch();assert.equal(f.timers.size,0);assert.equal(f.ui.canPlay(),true);}
});
test('online rematches keep their existing server and peer routes',()=>{
 const sent=[];const cloud=fixture('on',{cloud:true,send:msg=>sent.push(msg)});const state=cloud.ui.state;cloud.ui.rematch();assert.equal(cloud.ui.state,state);assert.equal(sent[0].type,'rematch');
 const guest=fixture('on',{send:msg=>sent.push(msg)},false);guest.ui.rematch();assert.equal(sent[1].t,'rematch');
 const host=fixture('on',{send(){}},true);host.ui.rematch();assert.equal(host.ui.sends,1);assert.equal(host.timers.size,0);
});
