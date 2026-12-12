import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

function memoryPage() {
  const html=fs.readFileSync(new URL('./index.html',import.meta.url),'utf8');
  const code=html.slice(html.indexOf('function startCloudMemory('),html.indexOf('/* Convite por link abre direto na entrada */'));
  const nodes=new Map(),states=[];let options;
  const node=id=>{if(!nodes.has(id))nodes.set(id,{value:id==='n1'?'Ana':'',textContent:'',disabled:false,classList:{add(){},remove(){}}});return nodes.get(id);};
  const ctx=vm.createContext({$:node,cleanupNetwork(){},cloudPeer:false,mode:'',me:null,isHost:false,G:null,size:4,rule:'classic',cardTheme:'animals',roomCode:'',cloud:null,conn:null,activeRoom:null,
    saveName(){},readCloudSession:()=>null,setLobbyStatus(message,state){node('lobby-status').textContent=message;node('lobby-status').state=state;},showScreen(){},
    history:{replaceState(){}},window:{PrismaParty:{connection:state=>states.push(state)}},
    connectCloudTable:value=>{options=value;return {connected:true};},render(){},names:[],scores:[],endShown:false,prevBy:null,prevF:0});
  vm.runInContext(code+'\nstartCloudMemory(true);',ctx);
  return {nodes,node,states,options,ctx};
}

test('lobby online sozinho aguarda o amigo em vez de afirmar conexão com ele',()=>{
  const p=memoryPage();
  p.options.onConnection(true);
  p.options.onStatus('');
  p.options.onState({seat:0,players:[{id:'me',online:true}],g:null});
  assert.equal(p.states.at(-1),'waiting');
  assert.equal(p.ctx.cloudPeer,false);
  assert.equal(p.node('lobby-status').textContent,'Sala pronta');
});

test('lobby distingue segundo jogador conectado e perda temporária da rede',()=>{
  const p=memoryPage();
  p.options.onState({seat:0,players:[{id:'me',online:true},{id:'other',online:true}],g:null});
  p.options.onConnection(true);
  assert.equal(p.states.at(-1),'connected');
  p.options.onConnection(false);
  assert.equal(p.states.at(-1),'reconnecting');
});
