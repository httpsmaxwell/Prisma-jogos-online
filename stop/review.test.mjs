import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

test('category review preserves selection and vote focus while showing distinct score states',()=>{
  const document={activeElement:null};
  class Element{
    children=[];dataset={};attrs={};value='';disabled=false;
    constructor(tag='div',className='',text=''){this.tagName=tag;this.className=className;this.textContent=text;}
    append(...children){this.children.push(...children);}
    replaceChildren(...children){this.children=[...children];}
    setAttribute(key,value){this.attrs[key]=String(value);}
    focus(){document.activeElement=this;}
    querySelectorAll(selector){return this.children.flatMap(child=>[...(selector==='[data-vote-key]'&&child.dataset.voteKey?[child]:[]),...child.querySelectorAll(selector)]);}
  }
  const nodes=new Map(['review-categories','review-title','review-help'].map(id=>[id,new Element()]));
  const model={phase:'review',matchId:'match',roundId:'round',letter:'B',reviewDeadline:2000,categories:[{id:'c0',label:'Animal'},{id:'c1',label:'Cidade'}],players:['a','b','c','d'].map(id=>({id,name:id.toUpperCase()})),answers:[
    {playerId:'a',categoryId:'c0',text:'Baleia',points:10,basicValid:true,valid:true,repeated:false,disputed:false},
    {playerId:'b',categoryId:'c0',text:'Boi',points:5,basicValid:true,valid:true,repeated:true,disputed:false},
    {playerId:'c',categoryId:'c0',text:'Cobra',points:0,basicValid:false,valid:false,repeated:false,disputed:false},
    {playerId:'d',categoryId:'c0',text:'Borboleta',points:10,basicValid:true,valid:true,repeated:false,disputed:true,votes:{valid:1,invalid:0},myVote:true},
    {playerId:'b',categoryId:'c1',text:'Brasília',points:10,basicValid:true,valid:true,repeated:false,disputed:false}
  ]};
  const source=fs.readFileSync(new URL('./ui.mjs',import.meta.url),'utf8');
  const code=source.slice(source.indexOf('function renderReview() {'),source.indexOf('function renderResults() {'));
  const context={document,model,identity:{id:'a'},connected:true,reviewRound:'',reviewSignature:'',now:()=>1000,roundKey:view=>view.matchId+':'+view.roundId,$:id=>nodes.get(id),text:(id,value)=>nodes.get(id).textContent=value,node:(tag,cls,text)=>new Element(tag,cls,text),decoratePlayer:(element,id)=>element.dataset.player=id,command(){}};
  document.createElement=tag=>new Element(tag);
  vm.runInNewContext(code+'\nglobalThis.render=renderReview;',context);
  context.render();const container=nodes.get('review-categories'),review=container.stopReview;
  assert.deepEqual(review.answers.children.map(row=>row.className),['review-answer answer-exclusive','review-answer answer-repeated','review-answer answer-invalid','review-answer answer-disputed']);
  assert.equal(review.answers.children[0].querySelectorAll('[data-vote-key]').length,0,'own response has no contest or vote control');
  const validVote=review.answers.querySelectorAll('[data-vote-key]').find(button=>button.dataset.voteKey==='d:c0:true');
  validVote.focus();model.answers[3].votes.valid=2;context.render();
  assert.equal(document.activeElement.dataset.voteKey,'d:c0:true','snapshot restores the same vote control');
  const select=review.select;select.value='1';select.onchange();assert.equal(review.heading.textContent,'Cidade');
  model.answers[4].text='Belém';context.render();
  assert.equal(container.stopReview.select,select,'category picker survives progress snapshots');
  assert.equal(review.select.value,'1');assert.equal(review.counter.textContent,'2 de 2');assert.equal(review.answers.children.length,1);
  assert.equal(review.answers.children[0].children[1].textContent,'Belém');
  assert.equal(review.previous.disabled,false);assert.equal(review.next.disabled,true);
  assert.match(nodes.get('review-help').textContent,/provisórios/);
  context.now=()=>99999999;context.render();
  assert(review.answers.querySelectorAll('[data-vote-key]').some(button=>!button.disabled),'review actions remain available after the old deadline');
  container.replaceChildren();context.render();
  assert(container.children.length>0,'return to the same round rebuilds the review after session cleanup');
});
