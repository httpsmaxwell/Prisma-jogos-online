import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

const source=readFileSync(new URL('./prisma-tutorial.js',import.meta.url),'utf8');
function fixture(){
 let document;
 class Element{
  children=[];attrs={};dataset={};listeners={};textContent='';open=false;disabled=false;hidden=false;
  constructor(tag='div'){this.tag=tag;}
  append(...items){for(const item of items){item.parent=this;this.children.push(item);}}
  setAttribute(key,value){this.attrs[key]=String(value);}getAttribute(key){return this.attrs[key]??null;}
  matches(selector){return selector.startsWith('.')?(this.attrs.class||'').split(' ').includes(selector.slice(1)):this.tag===selector;}
  querySelectorAll(selector){const parts=selector.split(' '),all=this.children.flatMap(child=>[child,...child.querySelectorAll('*')]);if(selector==='*')return all;return all.filter(node=>{if(!node.matches(parts.at(-1)))return false;let parent=node.parent;for(let i=parts.length-2;i>=0;i--){while(parent&&!parent.matches(parts[i]))parent=parent.parent;if(!parent)return false;parent=parent.parent;}return true;});}
  querySelector(selector){return this.querySelectorAll(selector)[0]||null;}
  set innerHTML(html){
   this.children=[];const stack=[this];
   for(const token of html.matchAll(/<\/?([a-z0-9-]+)([^>]*)>/gi)){
    if(token[0][1]==='/'){stack.pop();continue;}
    const node=new Element(token[1]);for(const attr of token[2].matchAll(/([\w-]+)="([^"]*)"/g))node.setAttribute(attr[1],attr[2]);stack.at(-1).append(node);
    if(!['input','br','img','link','meta','hr'].includes(node.tag))stack.push(node);
   }
  }
  addEventListener(name,callback){this.listeners[name]=callback;}focus(){document.activeElement=this;}
  showModal(){this.open=true;}close(){this.open=false;this.listeners.close?.();}
 }
 const body=new Element('body'),trigger=new Element('button');trigger.dataset.tutorial='blackjack';
 document={body,activeElement:trigger,createElement:tag=>new Element(tag),querySelectorAll:selector=>selector==='[data-tutorial]'?[trigger]:[]};
 vm.runInNewContext(source,{document});const dialog=body.children[0];
 return {dialog,trigger,document,open(){trigger.listeners.click();},next:dialog.querySelectorAll('.pt-actions button')[1]};
}

test('each tutorial step focuses a heading associated with its instruction and step count',()=>{
 const f=fixture();f.open();const title=f.dialog.querySelector('h2'),description=f.dialog.querySelector('.pt-description'),count=f.dialog.querySelector('.pt-count');
 assert.equal(f.document.activeElement,title);assert.equal(title.getAttribute('tabindex'),'-1');
 assert.ok(description.getAttribute('id'));assert.ok(count.getAttribute('id'));
 const references=title.getAttribute('aria-describedby')?.split(/\s+/)||[];
 assert(references.includes(description.getAttribute('id')));assert(references.includes(count.getAttribute('id')));
 assert.match(count.textContent,/Passo 1 de/);const first=description.textContent;f.next.onclick();
 assert.equal(f.document.activeElement,title);assert.match(count.textContent,/Passo 2 de/);assert.notEqual(description.textContent,first);
});

test('closing the tutorial returns to the opening control without intercepting native Escape',()=>{
 const f=fixture();f.open();assert.equal(f.dialog.listeners.cancel,undefined);f.dialog.close();assert.equal(f.document.activeElement,f.trigger);
});
