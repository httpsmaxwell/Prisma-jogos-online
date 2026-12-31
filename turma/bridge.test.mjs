import test from 'node:test';
import assert from 'node:assert/strict';
import {preparePartyGame,bindPartyFrame} from './bridge.mjs';
import {PARTY_GAMES} from './catalog.mjs';
import {readResumeCandidates} from '../prisma-resume.mjs';

const self='10000000-0000-4000-8000-000000000001';
function storage(){const data=new Map();return {get length(){return data.size;},key:i=>[...data.keys()][i],getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,String(v)),removeItem:k=>data.delete(k)};}
function view(game,participants=[self]){return {code:'turma-abc1234',players:[{id:self,name:'Ana'}],current:{game:game.id,code:game.prefix+'-abc1234',leaderId:self,participants}};}
test('all sixteen games receive a compatible saved identity before their frame is opened',()=>{
  const s=storage();assert.equal(PARTY_GAMES.length,16);
  for(const game of PARTY_GAMES){const result=preparePartyGame(view(game),{id:self},s);assert.equal(result.src,'../'+game.path+'?turma=turma-abc1234#'+game.prefix+'-abc1234');const saved=JSON.parse(s.getItem(result.key));assert.equal(saved.identity.id,self);assert.equal(saved.guest,true);assert.equal(saved.provider,'supabase');assert.equal(s.getItem(game.storageKeyPrefix+'last'),saved.code);}
});
test('unassigned arrivals and forged game paths cannot seed private game sessions',()=>{
  const game=PARTY_GAMES[0],s=storage();assert.equal(preparePartyGame(view(game,[]),{id:self},s),null);assert.equal(preparePartyGame({...view(game),current:{...view(game).current,game:'https://external.invalid'}},{id:self},s),null);assert.equal(preparePartyGame({...view(game),current:{...view(game).current,code:'traco-abc1234'}},{id:self},s),null);assert.equal(s.length,0);
});
test('the home resumes the stable party rather than a newer game nested inside it',()=>{
  const s=storage(),game=PARTY_GAMES[0];s.setItem('prisma_turma_cloud_turma-abc1234',JSON.stringify({provider:'supabase',code:'turma-abc1234',identity:{id:self},savedAt:1}));
  preparePartyGame(view(game),{id:self},s);
  const candidates=readResumeCandidates(s,{turmaEnabled:true,unoEnabled:true});assert.equal(candidates.length,1);assert.equal(candidates[0].url,'/turma/index.html#turma-abc1234');
  s.removeItem('prisma_turma_cloud_turma-abc1234');assert.equal(readResumeCandidates(s,{unoEnabled:true})[0].game,'uno');
});

for(const [gameId,prefix,flag] of [['ludo','ludo','ludoEnabled'],['sinuca','sinuca','sinucaEnabled'],['sinal-duplo','sinal','sinalDuploEnabled']]) test(gameId+' resumes inside the stable party and saves a session its client can read',()=>{
  const s=storage(),game=PARTY_GAMES.find(game=>game.id===gameId);
  s.setItem('prisma_turma_cloud_turma-abc1234',JSON.stringify({provider:'supabase',code:'turma-abc1234',identity:{id:self},savedAt:1}));
  const frame=preparePartyGame(view(game),{id:self},s);
  assert.equal(frame.key,'prisma_cloud_'+prefix+'_'+prefix+'-abc1234');
  assert.equal(frame.src,'../'+gameId+'/index.html?turma=turma-abc1234#'+prefix+'-abc1234');
  assert.deepEqual(readResumeCandidates(s,{turmaEnabled:true,[flag]:true}).map(candidate=>candidate.game),['turma']);
});

test('embedded result navigation stays in the party and exits through the party confirmation',()=>{
 const restore=new Map();for(const key of ['location','navigator','MutationObserver','requestAnimationFrame','cancelAnimationFrame'])restore.set(key,Object.getOwnPropertyDescriptor(globalThis,key));
 const events=new Map(),docEvents=new Map();let returns=0,exits=0,removed=false,mutation;
 const target=(tag,text,href='')=>({tagName:tag,textContent:text,href,dataset:{},setAttribute(){},matches(selector){return selector.split(',').some(value=>value.trim().toLowerCase()===tag.toLowerCase());},closest(selector){return this.matches(selector)?this:null;}});
 const home=target('a','Escolher outro jogo','http://localhost/index.html'),leave=target('button','Sair da partida');
 const style={remove(){removed=true;}},main={getBoundingClientRect:()=>({height:300})};
 const doc={body:{},head:{append(){}},createElement:()=>style,querySelector:()=>main,querySelectorAll:()=>[home,leave],addEventListener:(name,fn)=>docEvents.set(name,fn),removeEventListener:name=>docEvents.delete(name)};
 const win={getComputedStyle:()=>({paddingTop:'0',paddingBottom:'0'}),addEventListener:(name,fn)=>events.set(name,fn),removeEventListener:name=>events.delete(name)};
 const frame={contentWindow:win,contentDocument:doc,events:new Map(),addEventListener(name,fn){this.events.set(name,fn);},removeEventListener(name){this.events.delete(name);}};
 try{
  Object.defineProperty(globalThis,'location',{configurable:true,value:{href:'http://localhost/turma/index.html',origin:'http://localhost'}});
  Object.defineProperty(globalThis,'navigator',{configurable:true,value:{clipboard:{writeText:async()=>{}}}});
  globalThis.MutationObserver=class{constructor(callback){mutation=callback;}observe(){}disconnect(){}};globalThis.requestAnimationFrame=fn=>{fn();return 0;};globalThis.cancelAnimationFrame=()=>{};
  const unbind=bindPartyFrame(frame,{code:'turma-abc1234',onReturn:()=>returns++,onExit:()=>exits++});frame.events.get('load')();
  assert.equal(leave.textContent,'Sair da turma');
  const click=node=>{let prevented=false,stopped=false;const event={target:node,preventDefault(){prevented=true;},stopImmediatePropagation(){stopped=true;}};(events.get('click')||docEvents.get('click'))(event);assert(prevented);assert(stopped);};
  click(home);assert.equal(returns,1);assert.equal(exits,0);click(leave);assert.equal(exits,1);assert.equal(returns,1);
  leave.textContent='Sair da partida';mutation();assert.equal(leave.textContent,'Sair da turma','game rerenders cannot restore an ambiguous exit label');
  unbind();assert.equal(frame.events.has('load'),false);assert(removed);assert.equal(events.has('click'),false);
 }finally{for(const [key,descriptor]of restore){if(descriptor)Object.defineProperty(globalThis,key,descriptor);else delete globalThis[key];}}
});
