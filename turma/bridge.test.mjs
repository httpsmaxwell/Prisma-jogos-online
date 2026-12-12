import test from 'node:test';
import assert from 'node:assert/strict';
import {preparePartyGame} from './bridge.mjs';
import {PARTY_GAMES} from './catalog.mjs';
import {readResumeCandidates} from '../prisma-resume.mjs';

const self='10000000-0000-4000-8000-000000000001';
function storage(){const data=new Map();return {get length(){return data.size;},key:i=>[...data.keys()][i],getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,String(v)),removeItem:k=>data.delete(k)};}
function view(game,participants=[self]){return {code:'turma-abc1234',players:[{id:self,name:'Ana'}],current:{game:game.id,code:game.prefix+'-abc1234',leaderId:self,participants}};}
test('all twelve games receive a compatible saved identity before their frame is opened',()=>{
  const s=storage();assert.equal(PARTY_GAMES.length,12);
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
