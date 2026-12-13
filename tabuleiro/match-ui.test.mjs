import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const code=readFileSync(new URL('./match-ui.js',import.meta.url),'utf8');
function fixture(){
 const nodes=new Map(),events=new Map(),timers=new Map();let n=0,now=100;
 class Node{
  constructor(tag='div'){this.tagName=tag;this.children=[];this.className='';this.hidden=false;this.open=false;this.dataset={};this.attrs={};this.listeners=new Map();this.textContent='';this.focused=false;this.classList={contains:c=>this.className.split(' ').includes(c),add:c=>this.className+=' '+c,remove:(...cs)=>{this.className=this.className.split(' ').filter(c=>!cs.includes(c)).join(' ');}};}
  set id(value){this._id=value;nodes.set(value,this);}get id(){return this._id;}
  get isConnected(){return this===body||Boolean(this.parentElement?.isConnected);}
  append(...children){children.forEach(c=>this.insertBefore(c,null));}
  insertBefore(child,before){child.remove();const index=this.children.indexOf(before);this.children.splice(index<0?this.children.length:index,0,child);child.parentElement=this;}
  insertAdjacentElement(where,node){this.parentElement.insertBefore(node,this);}
  remove(){if(this.parentElement){const list=this.parentElement.children;list.splice(list.indexOf(this),1);this.parentElement=null;}}
  setAttribute(k,v){this.attrs[k]=v;}
  addEventListener(k,fn){this.listeners.set(k,fn);}
  showModal(){this.open=true;}
  close(){if(!this.open)return;this.open=false;this.listeners.get('close')?.();}
  focus(){this.focused=true;}
  matches(selector){return selector.split(',').some(s=>s.startsWith('#')?this.id===s.slice(1):s.startsWith('.')?this.classList.contains(s.slice(1)):this.tagName===s);}
  closest(selector){for(let node=this;node;node=node.parentElement){if(node.matches(selector))return node;}return null;}
  querySelector(selector){for(const child of this.children){if(child.matches(selector))return child;const match=child.querySelector(selector);if(match)return match;}return null;}
 }
 const body=new Node('body'),game=new Node('section');body.append(game);const message=new Node('p');message.id='message';message.textContent='Ana venceu';const end=new Node();end.id='end';end.className='end';const again=new Node('button');again.id='again';again.textContent='Jogar novamente';const exit=new Node('button');exit.className='sec back-menu';exit.textContent='Menu inicial';end.append(again,exit);game.append(message,end);
 const ctx={document:{body,createElement:t=>new Node(t),getElementById:id=>nodes.get(id),querySelector:s=>body.querySelector(s),addEventListener:(e,fn)=>events.set(e,fn)},crypto:{randomUUID:()=>String(++n)},performance:{now:()=>now},setTimeout:(fn,delay)=>{timers.set(++n,{fn,at:now+delay});return n;},clearTimeout:id=>timers.delete(id)};ctx.window=ctx;vm.runInNewContext(code,ctx);
 const config={mode:'ai',over:true,immediateResult:true,message:'message',end:'end',again:'again',result:'Ana venceu',key:'r1',restart(){}};
 const update=extra=>{Object.assign(config,extra);ctx.PrismaMatch.update(config);};
 const click=target=>events.get('click')({target,preventDefault(){},stopImmediatePropagation(){}});
 const tick=ms=>{const end=now+ms;for(;;){const next=[...timers].filter(([,t])=>t.at<=end).sort((a,b)=>a[1].at-b[1].at)[0];if(!next)break;timers.delete(next[0]);now=next[1].at;next[1].fn();}now=end;};
 return {update,click,tick,body,end,message,again,exit,api:ctx.PrismaMatch,get panel(){return body.children.find(n=>n.tagName==='dialog');},get reopen(){return game.children.find(n=>n.classList.contains('pm-reopen'));}};
}

test('resultado mantém título, aviso, ações e consulta da partida nesta ordem',()=>{
 const f=fixture();f.update();const p=f.panel;assert(p.open);assert.equal(p.children[0].tagName,'h2');assert.equal(p.children[1].className,'pm-score');assert.equal(p.children[2].className,'pm-notice');assert.equal(p.children[3],f.end);assert.equal(p.children.at(-1).textContent,'Ver partida');
});
test('fechar o resultado devolve foco à ação visível e reabrir a oculta',()=>{
 const f=fixture();f.update();f.panel.close();assert.equal(f.reopen.hidden,false);assert.equal(f.reopen.focused,true);f.reopen.onclick();assert.equal(f.panel.open,true);assert.equal(f.reopen.hidden,true);
});
test('confirmação de saída possui título acessível, foco seguro e retorno ao cancelar',()=>{
 const f=fixture();f.update({over:false});f.exit.textContent='Sair da partida';f.click(f.exit);const p=f.body.children.filter(n=>n.tagName==='dialog').at(-1);assert.equal(p.attrs['aria-labelledby'],'pm-exit-title');const stay=p.children.find(n=>n.textContent==='Continuar jogando');assert.equal(stay.focused,true);assert.equal(stay.className,'full');assert.equal(p.children.find(n=>n.textContent==='Sair da partida').className,'sec full');stay.onclick();assert.equal(f.exit.focused,true);
});
test('revanche online continua exigindo os dois participantes, apenas anfitrião reinicia',()=>{
 const f=fixture();let sent=0,restarted=0;f.update({online:true,host:true,send:()=>{sent++;},restart:()=>restarted++});f.click(f.again);assert.equal(sent,1);assert.equal(restarted,0);f.click(f.again);assert.equal(sent,1);f.api.receive({type:'prisma-rematch-ready',round:'r1'});assert.equal(restarted,1);
});
test('sequência de resultado preserva os tempos existentes',()=>{
 const f=fixture();f.update({immediateResult:false});assert.equal(f.panel.open,false);f.tick(1399);assert.equal(f.panel.open,false);f.tick(1);assert.equal(f.panel.open,false);f.tick(1999);assert.equal(f.panel.open,false);f.tick(1);assert.equal(f.panel.open,true);
});

test('resultado mostra o placar e oferece outro jogo antes da saída',()=>{
 const f=fixture();f.update({score:'Série: Ana 2 × Beto 1'});
 const summary=f.panel.children.find(node=>node.className==='pm-score');assert.equal(summary?.textContent,'Série: Ana 2 × Beto 1');
 const next=f.end.children.find(node=>node.tagName==='a');assert.equal(next?.textContent,'Escolher outro jogo');
 assert(f.end.children.indexOf(next)>f.end.children.indexOf(f.again));assert(f.end.children.indexOf(next)<f.end.children.indexOf(f.exit));
});

test('revanche restaurada identifica quem aceitou e continua indisponível se alguém saiu',()=>{
 const f=fixture();f.update({mode:'online',rematchPlayers:[{name:'Ana',self:true,accepted:true,online:true},{name:'Beto',accepted:false,online:true}]});
 const notice=f.panel.children.find(node=>node.className==='pm-notice');assert.match(notice.textContent,/1 de 2/);assert.match(notice.textContent,/Ana/);assert.match(notice.textContent,/Falta: Beto/);assert.equal(f.again.disabled,true);
 f.update({lost:true,rematchPlayers:[{name:'Ana',self:true,accepted:true,online:true},{name:'Beto',accepted:false,online:false,left:true}]});
 assert.match(notice.textContent,/Beto saiu/);assert.doesNotMatch(notice.textContent,/aceitar|Reconectando/);assert.equal(f.again.disabled,true);
});

test('outro jogo encerra a sessão atual apenas na navegação normal da mesma aba',()=>{
 const f=fixture();let exits=0;f.exit.click=()=>exits++;f.update();
 const link=f.end.children.find(node=>node.tagName==='a');
 for(const event of [{defaultPrevented:true},{ctrlKey:true},{metaKey:true},{shiftKey:true},{altKey:true},{button:1}])link.onclick({button:0,...event});
 assert.equal(exits,0);link.onclick({button:0});assert.equal(exits,1);assert.equal(f.exit.dataset.confirm,'1');
});

test('aceites nativos atualizam o aviso sem disparar outro protocolo de reinício',()=>{
 const f=fixture();let restarts=0;
 f.update({mode:'online',host:true,restart:()=>restarts++,rematchPlayers:[{name:'Ana',self:true,accepted:true,online:true},{name:'Beto',accepted:true,online:true}]});
 assert.equal(restarts,0);assert.match(f.panel.children.find(node=>node.className==='pm-notice').textContent,/2 de 2/);
});
