import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

const source=game=>readFileSync(new URL('../'+game,import.meta.url),'utf8');
function fn(text,name){const start=text.indexOf('function '+name+'('),open=text.indexOf('{',start);let depth=0,end=open;for(;end<text.length;end++){if(text[end]==='{')depth++;if(text[end]==='}'&&!--depth)break;}return text.slice(start,end+1);}
function message(game,values={}){
 const text=source(game),nodes=new Map(),$=id=>{if(!nodes.has(id))nodes.set(id,{textContent:''});return nodes.get(id);};
 const context={$,window:{},mode:'on',names:['Ana','Beto'],me:1,conn:{open:true},cloud:null,thinking:false,st:{cur:1,over:false},G:{turn:1,over:false,locked:false,flipped:[],cards:[]},online:false,vsPC:false,room:null,over:false,score:[0,0],turn:0,autoFilling:false,awaitingSync:false,confirmTap:false,hover:null,...values};
 let code;
 if(game.includes('connect-four')||game.includes('jogo-da-memoria'))code=fn(text,'renderMsg')+';renderMsg();';
 else if(game.includes('entre-pontos'))code=fn(text,'updateMsg')+';updateMsg();';
 else if(game.includes('batalha-naval'))code=text.slice(text.indexOf('  let newMsg;'),text.indexOf("  $('msg').textContent = newMsg;")+"  $('msg').textContent = newMsg;".length);
 else if(game==='tabuleiro/ui.mjs'){
  Object.assign(context,{chess:true,endReason:null,playerName:()=>'',...values});
  code=fn(text,'resultSummary')+';'+fn(text,'boardMessage')+";$('message').textContent=boardMessage(resultSummary());";
 }
 else code=text.slice(text.indexOf('  const winner = outcome?.winner;'),text.indexOf("  $('message').classList.toggle('result'"));
 vm.runInNewContext(code,context);return nodes.get(game.endsWith('ui.mjs')?'message':'msg').textContent;
}

for(const game of ['connect-four/index.html','jogo-da-memoria/index.html']){
 test(game+': unavailable connection and pause override own turn',()=>{
  assert.match(message(game,{conn:{open:false}}),/Reconectando/);
  assert.match(message(game,{cloud:{pause:{active:true}},conn:{open:false,pause:{active:true}}}),/Partida pausada/);
 });
 test(game+': computer mode identifies own turn and local mode names its player',()=>{
  assert.match(message(game,{mode:'ai',me:null}),/^Sua vez/);
  assert.match(message(game,{mode:'pvp',me:null}),/^Vez de Ana/);
 });
}
test('Memória does not ask the observer to choose the second card',()=>{
 const G={turn:2,over:false,locked:false,flipped:[0],cards:[{name:'Gato'}]};
 assert.match(message('jogo-da-memoria/index.html',{G}),/^Vez de Beto/);
 assert.doesNotMatch(message('jogo-da-memoria/index.html',{G}),/Escolha/);
});
test('Entre Pontos names availability before automatic fill and uses own turn against computer',()=>{
 assert.match(message('entre-pontos/index.html',{online:true,conn:{open:false},autoFilling:true}),/Reconectando/);
 assert.match(message('entre-pontos/index.html',{online:true,conn:{open:false,pause:{active:true}}}),/Partida pausada/);
 assert.match(message('entre-pontos/index.html',{vsPC:true}),/^Sua vez/);
});
test('Batalha Naval distinguishes connection, pause and pending shot',()=>{
 const values={over:false,turn:0,me:0,winner:-1,awaitingFire:false,cloud:null};
 assert.match(message('batalha-naval/index.html',{...values,conn:{open:false}}),/Reconectando/);
 assert.match(message('batalha-naval/index.html',{...values,cloud:{pause:{active:true}},conn:{open:false}}),/Partida pausada/);
 assert.match(message('batalha-naval/index.html',{...values,awaitingFire:true}),/Enviando disparo/);
});
test('Tabuleiro pause has priority over an otherwise playable turn',()=>{
 const values={mode:'online',lost:false,finished:null,thinking:false,path:[],own:1,rules:{turn:()=>1},label:side=>side===1?'Brancas':'Pretas',cloudConnection:{pause:{active:true}}};
 assert.match(message('tabuleiro/ui.mjs',values),/Partida pausada/);
});
test('resultado do tabuleiro explica xeque-mate, falta de lances e fim de tempo',()=>{
 const values={mode:'local',lost:false,finished:-1,own:1,label:side=>side===1?'Brancas':'Pretas',playerName:()=> 'Beto'};
 assert.equal(message('tabuleiro/ui.mjs',values),'Beto venceu. Xeque-mate.');
 assert.equal(message('tabuleiro/ui.mjs',{...values,chess:false}),'Beto venceu. Brancas ficaram sem jogadas.');
 assert.equal(message('tabuleiro/ui.mjs',{...values,finished:0,endReason:'timeout'}),'Empate. Tempo esgotado. Material insuficiente para dar mate.');
});
test('Velha explains a pending move instead of inviting another move',()=>{
 const values={mode:'online',lost:false,outcome:null,turn:'X',perspective:'X',series:{names:{X:'Ana',O:'Beto'}},pending:true,connection:null};
 assert.match(message('jogo-da-velha/ui.mjs',values),/Enviando jogada/);
});
test('completed classic rounds keep the result instead of a turn invitation',()=>{
 assert.doesNotMatch(message('connect-four/index.html',{st:{over:true,draw:true},conn:{open:false}}),/Sua vez|Reconectando/);
 assert.doesNotMatch(message('jogo-da-memoria/index.html',{G:{over:true,draw:true},conn:{open:false}}),/Sua vez|Reconectando/);
 assert.doesNotMatch(message('entre-pontos/index.html',{over:true,online:true,conn:{open:false}}),/Sua vez|Reconectando/);
 assert.doesNotMatch(message('batalha-naval/index.html',{over:true,winner:0,conn:{open:false}}),/Sua vez|Reconectando/);
});
test('Memória blocks the disconnected host and paused state without changing local play',()=>{
 const context={mode:'on',me:1,isHost:true,G:{over:false,locked:false,turn:1,cards:[{rev:false,by:0}]},conn:{open:false},cloud:null};
 vm.runInNewContext(fn(source('jogo-da-memoria/index.html'),'canClick')+';globalThis.allowed=canClick(0);',context);
 assert.equal(context.allowed,false);
 context.conn.open=true;context.cloud={pause:{active:true}};
 vm.runInNewContext('allowed=canClick(0)',context);assert.equal(context.allowed,false);
 context.mode='pvp';vm.runInNewContext('allowed=canClick(0)',context);assert.equal(context.allowed,true);
});
test('Damas and Xadrez keep local side labels when an old online session was paused',()=>{
 const values={mode:'local',lost:false,finished:null,thinking:false,path:[],own:1,rules:{turn:()=>2},label:side=>side===1?'Brancas':'Pretas',cloudConnection:{pause:{active:true}}};
 assert.match(message('tabuleiro/ui.mjs',values),/^Vez das pretas/);
 const declaration=source('tabuleiro/ui.mjs').match(/const canPlay = .*;/)[0];
 const context={...values};vm.runInNewContext(declaration+';globalThis.allowed=canPlay();',context);assert.equal(context.allowed,true);
 context.mode='online';vm.runInNewContext('allowed=canPlay()',context);assert.equal(context.allowed,false);
});
