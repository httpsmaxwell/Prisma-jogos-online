import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

test('all categories stay visible and review preserves vote focus, actions and score states',()=>{
  const document={activeElement:null},commands=[];
  class Element{
    children=[];dataset={};attrs={};value='';disabled=false;parent=null;hidden=false;classList={toggle(){}};
    constructor(tag='div',className='',text=''){this.tagName=tag;this.className=className;this.textContent=text;}
    append(...children){for(const child of children){child.parent=this;this.children.push(child);}}
    replaceChildren(...children){this.children=[];this.append(...children);}
    replaceWith(next){const parent=this.parent;const index=parent.children.indexOf(this);parent.children[index]=next;next.parent=parent;}
    remove(){if(this.parent)this.parent.children=this.parent.children.filter(child=>child!==this);}
    scrollIntoView(){this.scrolled=true;}
    setAttribute(key,value){this.attrs[key]=String(value);}
    focus(){document.activeElement=this;}
    querySelectorAll(selector){return this.children.flatMap(child=>[...(selector==='[data-vote-key]'&&child.dataset.voteKey?[child]:[]),...child.querySelectorAll(selector)]);}
  }
  const nodes=new Map(['review-categories','review-title','review-help','review-category-jump'].map(id=>[id,new Element()]));
  const model={phase:'review',matchId:'match',roundId:'round',letter:'B',reviewDeadline:2000,categories:[{id:'c0',label:'Animal'},{id:'c1',label:'Cidade'}],players:['a','b','c','d'].map(id=>({id,name:id.toUpperCase()})),answers:[
    {playerId:'a',categoryId:'c0',text:'Baleia',points:10,basicValid:true,valid:true,repeated:false,disputed:false},
    {playerId:'b',categoryId:'c0',text:'Boi',points:5,basicValid:true,valid:true,repeated:true,disputed:false},
    {playerId:'c',categoryId:'c0',text:'Cobra',points:0,basicValid:false,valid:false,repeated:false,disputed:false},
    {playerId:'d',categoryId:'c0',text:'Borboleta',points:10,basicValid:true,valid:true,repeated:false,disputed:true,votes:{valid:1,invalid:0},myVote:true},
    {playerId:'b',categoryId:'c1',text:'Brasília',points:10,basicValid:true,valid:true,repeated:false,disputed:false}
  ]};
  const source=fs.readFileSync(new URL('./ui.mjs',import.meta.url),'utf8');
  const code=source.slice(source.indexOf('function renderReview() {'),source.indexOf('function renderResults() {'));
  const context={document,model,identity:{id:'a'},connected:true,reviewRound:'',reviewSignature:'',now:()=>1000,roundKey:view=>view.matchId+':'+view.roundId,$:id=>nodes.get(id),text:(id,value)=>nodes.get(id).textContent=value,node:(tag,cls,text)=>new Element(tag,cls,text),decoratePlayer:(element,id)=>{element.dataset.player=id;return element;},command:(type,payload)=>commands.push({type,payload})};
  document.createElement=tag=>new Element(tag);
  vm.runInNewContext(code+'\nglobalThis.render=renderReview;',context);
  context.render();const container=nodes.get('review-categories'),review=container.stopReview,animal=review.categories.get('c0'),city=review.categories.get('c1');
  assert.equal(review.categories.size,2);assert.equal(container.children[1].children.length,2,'all categories appear together');
  assert.deepEqual(animal.answers.children.map(row=>row.className),['review-answer-row answer-exclusive','review-answer-row answer-repeated','review-answer-row answer-invalid','review-answer-row answer-disputed']);
  assert.equal(animal.answers.children[0].querySelectorAll('[data-vote-key]').length,0,'own response has no contest or vote control');
  const validVote=animal.answers.querySelectorAll('[data-vote-key]').find(button=>button.dataset.voteKey==='d:c0:true');
  validVote.onclick();assert.equal(commands.at(-1).type,'vote');assert.equal(commands.at(-1).payload.playerId,'d');assert.equal(commands.at(-1).payload.categoryId,'c0');assert.equal(commands.at(-1).payload.valid,true);
  validVote.focus();model.answers[3].votes.valid=2;context.render();
  assert.equal(document.activeElement.dataset.voteKey,'d:c0:true','snapshot restores the same vote control');
  const jump=nodes.get('review-category-jump');
  const citySection=container.children[1].children[1];
  document.getElementById=id=>id==='review-category-c1'?citySection:nodes.get(id);
  jump.value='review-category-c1';jump.onchange({currentTarget:jump});assert(citySection.scrolled);
  const cityRow=city.answers.children[0];
  model.answers[4].text='Belém';context.render();
  assert.notEqual(city.answers.children[0],cityRow,'changed answer updates its row');
  assert.equal(city.answers.children[0].children[0].children[1].textContent,'Belém');
  assert.equal(nodes.get('review-category-jump'),jump);
  assert.match(nodes.get('review-help').textContent,/confirmados no final/);
  const summary=animal.answers.children[1].children[0];summary.onclick();
  assert(review.open.has('b:c0'));assert.equal(summary.attrs['aria-expanded'],'true');
  assert.equal(animal.answers.children[1].children[1].hidden,false);
  animal.answers.querySelectorAll('[data-vote-key]').find(button=>button.dataset.voteKey==='b:c0:dispute').onclick();
  assert.equal(commands.at(-1).type,'dispute');assert.equal(commands.at(-1).payload.playerId,'b');assert.equal(commands.at(-1).payload.categoryId,'c0');
  model.answers[1].text='Búfalo';context.render();
  assert.equal(animal.answers.children[1].children[0].attrs['aria-expanded'],'true','open response survives updates');
  context.now=()=>99999999;context.render();
  assert(animal.answers.querySelectorAll('[data-vote-key]').some(button=>!button.disabled),'review actions remain available after the old deadline');
  context.connected=false;context.render();
  assert(container.querySelectorAll('[data-vote-key]').every(button=>button.disabled),'offline review actions are disabled');
  context.connected=true;model.phase='results';context.render();
  assert.equal(container.querySelectorAll('[data-vote-key]').length,0,'finalized review has no voting controls');
  container.replaceChildren();context.render();
  assert(container.children.length>0,'return to the same round rebuilds the review after session cleanup');
});
