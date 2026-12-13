import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

const source=readFileSync(new URL('./prisma-tutorial.js',import.meta.url),'utf8');
const practice=source.slice(source.indexOf('  function renderPractice(root)'),source.indexOf('  let openedBy ='));
function fixture(game){
 class Node{
  children=[];className='';attrs={};textContent='';disabled=false;hidden=false;style={setProperty(){}};
  classList={add:name=>{this.className+=' '+name;},toggle:(name,on)=>{if(on)this.className+=' '+name;}};
  append(...items){this.children.push(...items);}prepend(...items){this.children.unshift(...items);}replaceChildren(...items){this.children=items;}
  insertBefore(item,before){this.children.splice(this.children.indexOf(before),0,item);}setAttribute(k,v){this.attrs[k]=String(v);}addEventListener(){}focus(){}
  querySelectorAll(selector){return this.children.flatMap(node=>[...(selector==='button'&&node.tag==='button'?[node]:[]),...node.querySelectorAll(selector)]);}
  querySelector(selector){return this.children.find(node=>selector.startsWith('.')?node.className.split(' ').includes(selector.slice(1)):node.tag===selector)||this.children.map(node=>node.querySelector(selector)).find(Boolean);}
 }
 const root=new Node(),context={game,document:{createElement:tag=>Object.assign(new Node(),{tag})}};
 vm.runInNewContext(practice+';renderPractice(root);',{...context,root});
 return {root,stage:root.children[0],feedback:root.querySelector('.pt-feedback'),button:text=>root.querySelectorAll('button').find(node=>node.textContent===text)};
}

test('Forca practice keeps revealed letters unavailable and ends when the word is complete',()=>{
 const f=fixture('forca');for(const letter of 'GTO')assert.equal(f.button(letter).disabled,true,letter+' is already revealed');
 f.button('A').onclick();assert.match(f.feedback.textContent,/completou a palavra/);
 assert(f.stage.querySelectorAll('button').every(button=>button.disabled),'a finished word accepts no more guesses');
});

test('Blackjack practice starts with one card and supports stopping, winning and busting',()=>{
 const stopped=fixture('blackjack');assert.equal(stopped.stage.querySelector('.pt-demo-hand').children.length,1);stopped.button('Parar').onclick();assert.match(stopped.feedback.textContent,/parou com 6/);
 const win=fixture('blackjack');win.button('Pedir carta').onclick();win.button('Pedir carta').onclick();win.button('Parar').onclick();assert.match(win.feedback.textContent,/20 e venceu/);
 const bust=fixture('blackjack');for(let i=0;i<3;i++)bust.button('Pedir carta').onclick();assert.match(bust.feedback.textContent,/25: você estourou/);assert.equal(bust.button('Pedir carta').disabled,true);
});

test('Naval practice uses row letters and column numbers, keeping the ship at A2 and B2',()=>{
 const f=fixture('batalha-naval'),cells=f.stage.children;
 assert.equal(cells[1].attrs['aria-label'],'Atacar A2');assert.equal(cells[4].attrs['aria-label'],'Atacar B2');
 cells[1].onclick();assert.match(f.feedback.textContent,/Acertou parte do navio/);
 cells[4].onclick();assert.match(f.feedback.textContent,/Navio afundado/);assert(cells.every(cell=>cell.disabled));
});
