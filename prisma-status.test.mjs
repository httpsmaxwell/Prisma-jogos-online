import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
function fixture(){
 const updates=new Map(),nodes=new Map();
 class Node{constructor(id,text='',classes=[]){this.id=id;this.textContent=text;this.attrs={};this.classes=new Set(classes);this.classList={contains:c=>this.classes.has(c),toggle:(c,on)=>on?this.classes.add(c):this.classes.delete(c)};}setAttribute(k,v){this.attrs[k]=v;}getAttribute(k){return this.attrs[k]??null;}querySelector(s){return this.child?.id===s.slice(1)?this.child:null;}}
 for(const [id,text,classes]of [['connection-status','Conectando à sala…',[]],['invite-status','Confira o código da sala e tente novamente.',[]],['network-status','Aguardando seu amigo…',[]],['notice','−2 pontos por saída.',[]],['frame-loading','Carregando jogo…',[]],['room-status','Conectando…',['prisma-room-status']]])nodes.set(id,new Node(id,text,classes));
 const all=readFileSync(new URL('./prisma-invite.js',import.meta.url),'utf8');const start=all.indexOf('  function watchLoadingMessages()');const end=all.indexOf("  if (document.readyState",start);const code=all.slice(start,end)+'watchLoadingMessages();';
 vm.runInNewContext(code,{document:{getElementById:id=>nodes.get(id)},MutationObserver:class{constructor(fn){this.fn=fn;}observe(node){updates.set(node.id,this.fn);}}});
 return {nodes,update:id=>updates.get(id)?.()};
}
test('carregamento expõe ocupado e status acessível; espera por jogador não gira',()=>{const f=fixture();const loading=f.nodes.get('connection-status');assert.equal(loading.attrs['aria-busy'],'true');assert.equal(loading.attrs.role,'status');assert.equal(loading.attrs['aria-live'],'polite');assert.equal(f.nodes.get('network-status').attrs['aria-busy'],'false');assert.equal(f.nodes.get('frame-loading').attrs['aria-busy'],'true');});
test('erro final remove indicador ocupado e anuncia a ação necessária',()=>{const f=fixture(),node=f.nodes.get('connection-status');node.textContent='Não foi possível reconectar. Confira a internet e tente novamente.';f.update(node.id);assert.equal(node.attrs['aria-busy'],'false');assert.equal(node.classes.has('prisma-loading-status'),false);assert.equal(node.classes.has('prisma-feedback-error'),true);assert.equal(node.attrs.role,'alert');});
test('erro de código já existente recebe mesmo tratamento e texto não é alterado',()=>{const f=fixture(),node=f.nodes.get('invite-status');assert.equal(node.attrs.role,'alert');assert.equal(node.textContent,'Confira o código da sala e tente novamente.');assert.equal(node.attrs['aria-busy'],'false');});
test('novas tentativas e sucesso limpam apenas a apresentação do mesmo estado',()=>{const f=fixture(),node=f.nodes.get('invite-status');node.textContent='Reconectando… Sua sala continua salva.';f.update(node.id);assert.equal(node.attrs.role,'status');assert.equal(node.classes.has('prisma-feedback-error'),false);assert.equal(node.attrs['aria-busy'],'true');node.textContent='';f.update(node.id);assert.equal(node.attrs['aria-busy'],'false');assert.equal(f.nodes.get('notice').textContent,'−2 pontos por saída.');});
test('marcação explícita de erro vence texto de carregamento',()=>{const f=fixture(),node=f.nodes.get('room-status');node.attrs['data-state']='error';f.update(node.id);assert.equal(node.attrs['aria-busy'],'false');assert.equal(node.attrs.role,'alert');});
