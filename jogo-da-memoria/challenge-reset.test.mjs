import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

const html=readFileSync(new URL('./index.html',import.meta.url),'utf8');
function functionSource(name){
  const start=html.indexOf('function '+name+'(');assert(start>=0,name);
  const open=html.indexOf('{',start);let depth=0,end=open;
  for(;end<html.length;end++){if(html[end]==='{')depth++;else if(html[end]==='}'&&!--depth)break;}
  return html.slice(start,end+1);
}
function fixture({mode='ai',challenge='pairs'}={}){
  const context=vm.createContext({
    window:{PrismaMatch:{reset(){}}},mode,scores:[5,3],timer:null,size:6,rule:'risk',starter:2,
    cardTheme:'animals',names:['Ana','Beto'],memoryChallenge:{attempts:9,result:'won'},crypto,
    clearTimeout(){},document:{querySelectorAll:()=>[]},$:()=>({value:challenge})
  });
  vm.runInContext(readFileSync(new URL('../prisma-challenges.js',import.meta.url),'utf8'),context);
  vm.runInContext(['newGame','pick','settleMemoryChallenge'].map(functionSource).join('\n')+`
    globalThis.ui={
      start:newGame,
      pair(){const first=G.cards.findIndex(card=>!card.by);const second=G.cards.findIndex((card,index)=>index!==first&&!card.by&&card.key===G.cards[first].key);pick(first);pick(second);},
      get state(){return {scores,challenge:memoryChallenge,size,rule,starter,over:G.over};}
    };`,context);
  return context.ui;
}

test('reiniciar o desafio zera pontos e tentativas; primeiro par não herda a vitória anterior',()=>{
  const ui=fixture();ui.start();
  assert.deepEqual(Array.from(ui.state.scores),[0,0]);
  assert.equal(ui.state.challenge.attempts,0);assert.equal(ui.state.challenge.result,null);
  assert.equal(ui.state.size,4);assert.equal(ui.state.rule,'classic');assert.equal(ui.state.starter,1);
  ui.pair();assert.equal(ui.state.scores[0],1);assert.equal(ui.state.challenge.attempts,1);
  assert.equal(ui.state.challenge.result,null);assert.equal(ui.state.over,false);
});

test('revanche normal mantém o placar acumulado e as escolhas competitivas',()=>{
  const ui=fixture({challenge:'normal'});ui.start();
  assert.deepEqual(Array.from(ui.state.scores),[5,3]);assert.equal(ui.state.challenge,null);
  assert.equal(ui.state.size,6);assert.equal(ui.state.rule,'risk');assert.equal(ui.state.starter,2);
});

test('modo online não recebe reset de desafio mesmo com o seletor local ainda marcado',()=>{
  const ui=fixture({mode:'on'});ui.start();
  assert.deepEqual(Array.from(ui.state.scores),[5,3]);assert.equal(ui.state.challenge,null);
  assert.equal(ui.state.size,6);assert.equal(ui.state.rule,'risk');assert.equal(ui.state.starter,2);
});
