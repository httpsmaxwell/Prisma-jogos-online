import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

const source=readFileSync(new URL('./prisma-party.js',import.meta.url),'utf8');
function fixture(host=false){
 class Node{
  children=[];dataset={};hidden=false;disabled=false;textContent='';
  append(...children){for(const child of children){child.parentElement=this;this.children.push(child);}}
  setAttribute(){}closest(){return null;}
 }
 const main=new Node(),summary=new Node(),message=new Node(),store=new Map(),sent=[],timers=[],navigations=[];
 let rejected='';
 const context=vm.createContext({URL,URLSearchParams,Date,Object,crypto,location:{pathname:'/xadrez/index.html',href:'https://prisma.test/xadrez/index.html',search:'',hash:'',assign:url=>navigations.push(url)},
  document:{getElementById:()=>message,querySelector:()=>main,createElement:()=>new Node()},
  sessionStorage:{setItem:(key,value)=>store.set(key,value),getItem:key=>store.get(key),removeItem:key=>store.delete(key)},
  setTimeout:(fn,delay)=>{timers.push({fn,delay});return timers.length;},clearTimeout(){},history:{replaceState(){}}
 });context.window=context;vm.runInContext(source,context);
 const api=context.PrismaParty;api.connection('connected');
 api.update({over:true,lost:false,message:'message',party:{host,connected:true,round:'round-1',name:host?'Ana':'Beto',send:packet=>{sent.push(packet);return packet.type!==rejected;}}},summary);
 const box=summary.children[0],button=text=>box.children.find(node=>node.textContent===text),notice=box.children.at(-1);
 return {api,sent,timers,navigations,notice,button,select:box.children[2],reject(type){rejected=type;}};
}
const packet=(type,extra={})=>({type,protocol:1,round:'round-1',id:'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee',...extra});

test('failed acceptance stays retryable instead of claiming the next room is opening',()=>{
 const f=fixture();f.api.receive(packet('prisma-party-offer',{target:'damas',code:'damas-abc1234',at:Date.now()}));
 f.reject('prisma-party-accept');f.button('Aceitar e continuar').onclick();
 assert.match(f.notice.textContent,/Não.*confirmar/);assert.equal(f.navigations.length,0);
 f.reject('');f.button('Aceitar e continuar').onclick();
 assert.equal(f.sent.filter(p=>p.type==='prisma-party-accept').length,2);
});

test('host never changes game if the final start confirmation cannot be sent',()=>{
 const f=fixture(true);f.select.value='damas';f.button('Convidar para outro jogo').onclick();const id=f.sent[0].id;
 f.api.receive(packet('prisma-party-accept',{id}));f.reject('prisma-party-start');f.api.receive(packet('prisma-party-ack',{id}));
 assert.equal(f.timers.some(timer=>timer.delay===150),false);assert.equal(f.navigations.length,0);
 assert.match(f.notice.textContent,/Não.*troca/);
});

test('two players change game only after both consent and exchange confirmations',()=>{
 const host=fixture(true),guest=fixture(false);host.select.value='damas';host.button('Convidar para outro jogo').onclick();
 guest.api.receive(host.sent.at(-1));assert.equal(guest.navigations.length,0);assert.equal(host.navigations.length,0);
 guest.button('Aceitar e continuar').onclick();host.api.receive(guest.sent.at(-1));guest.api.receive(host.sent.at(-1));
 host.api.receive(guest.sent.at(-1));guest.api.receive(host.sent.at(-1));
 assert.equal(host.navigations.length,0);assert.equal(guest.navigations.length,0);
 host.timers.find(timer=>timer.delay===150).fn();guest.timers.find(timer=>timer.delay===1200).fn();
 const hostUrl=new URL(host.navigations[0]),guestUrl=new URL(guest.navigations[0]);
 assert.equal(hostUrl.pathname,'/damas/index.html');assert.equal(hostUrl.hash,guestUrl.hash);assert.equal(hostUrl.searchParams.get('party'),'host');assert.equal(guestUrl.searchParams.get('party'),'guest');
});

test('failed preparation and acknowledgement explain the failure without navigating',()=>{
 const host=fixture(true);host.select.value='damas';host.button('Convidar para outro jogo').onclick();host.reject('prisma-party-go');host.api.receive(packet('prisma-party-accept',{id:host.sent[0].id}));
 assert.match(host.notice.textContent,/Não.*preparar/);assert.equal(host.navigations.length,0);
 const guest=fixture();guest.api.receive(packet('prisma-party-offer',{target:'damas',code:'damas-abc1234',at:Date.now()}));guest.button('Aceitar e continuar').onclick();guest.reject('prisma-party-ack');guest.api.receive(packet('prisma-party-go'));
 assert.match(guest.notice.textContent,/Não.*confirmar/);assert.equal(guest.navigations.length,0);
});
