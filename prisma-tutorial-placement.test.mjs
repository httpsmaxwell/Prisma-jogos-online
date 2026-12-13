import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

test('tutorial nas configurações fica após título e formulário, sem duplicar controle',()=>{
 const code=readFileSync(new URL('./prisma-tutorial.js',import.meta.url),'utf8');
 const setup=code.slice(code.indexOf('  const triggers ='),code.indexOf('  const [name, steps]'));
 const first={dataset:{tutorial:'damas'}};
 const screen={children:[],querySelector(selector){return selector==='.pt-trigger'?this.children.find(x=>x.className==='pt-trigger'):selector==='.nav-row'?nav:null;},append(node){this.children.push(node);},insertAdjacentElement(where,node){assert.equal(where,'afterbegin');this.children.unshift(node);}};
 const nav={id:'nav',insertAdjacentElement(where,node){assert.equal(where,'afterend');screen.children.splice(screen.children.indexOf(nav)+1,0,node);}};
 const title={id:'title'},form={id:'form'};screen.children=[nav,title,form];
 const doc={querySelectorAll:selector=>selector==='[data-tutorial]'?[first]:[screen],createElement:()=>({dataset:{}})};
 const run=()=>vm.runInNewContext('(()=>{'+setup+'})()',{document:doc});run();
 const trigger=screen.querySelector('.pt-trigger');assert.ok(trigger);
 assert.ok(screen.children.indexOf(trigger)>screen.children.indexOf(form),'Tutorial deve vir depois do título e das opções, nunca antes do título.');
 assert.equal(trigger.type,'button');assert.equal(trigger.dataset.tutorial,'damas');
 run();assert.equal(screen.children.filter(x=>x.className==='pt-trigger').length,1);
});
