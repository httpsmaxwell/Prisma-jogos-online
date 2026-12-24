import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const html=fs.readFileSync(new URL('./index.html',import.meta.url),'utf8');
class Element {
  constructor(tag='div'){this.tagName=tag.toUpperCase();this.children=[];this.attrs={};this.textContent='';this.disabled=false;this.style={};this.classes=new Set();this.classList={add:x=>this.classes.add(x),toggle:(x,on)=>on?this.classes.add(x):this.classes.delete(x)};}
  set innerHTML(value){if(this.contains(this.ownerDocument?.activeElement)&&this.ownerDocument.activeElement!==this)this.ownerDocument.activeElement=null;this.children=[];this.markup=value;}get innerHTML(){return this.markup||'';}
  setAttribute(k,v){this.attrs[k]=String(v);}appendChild(n){n.parentElement=this;this.children.push(n);}addEventListener(){}focus(){if(this.disabled)return;this.focused=true;if(this.ownerDocument)this.ownerDocument.activeElement=this;}
  contains(target){return this===target||this.children.some(child=>child.contains(target));}
}
function base(){
  const nodes=new Map(),document={activeElement:null};const make=tag=>Object.assign(new Element(tag),{ownerDocument:document});const $=id=>{if(!nodes.has(id))nodes.set(id,make());return nodes.get(id);};
  Object.assign(document,{createElement:make,getElementById:$});
  return {nodes,$,document,cloud:null,mode:'ai',me:0,N:2,ROWS:['A','B'],names:['Ana','Computador'],ownGrid:[[[-1,-1],[-1,-1]],[[-1,-1],[-1,-1]]],ownShips:[[],[]],fleetReady:[false,false],FLEET:[{id:0,name:'Barco',size:1},{id:1,name:'Submarino',size:2}],setupPlayer:0,selectedShip:0,hoverCell:null,vertical:false,localPrivacy:{protect:()=>true,release(){}},getShipCells:()=>[],canPlaceCells:()=>true,updatePlacementPreview(){},beep(){},removeShip(){},placeShipAt:()=>true};
}
const placementSource = html.slice(html.indexOf('function renderPlacement('),html.indexOf('function updatePlacementPreview()'));
test('navios podem ser escolhidos por controle nativo com nome e estado',()=>{
  const ctx=base();vm.runInNewContext(placementSource+'\nrenderPlacement();',ctx);
  const ships=ctx.$('ship-list').children;
  assert.equal(ships[0].tagName,'BUTTON');assert.equal(ships[0].type,'button');
  assert.match(ships[0].attrs['aria-label'],/Barco.*1/);assert.equal(ships[0].attrs['aria-pressed'],'true');
  ships[1].onclick();assert.equal(ctx.selectedShip,1);
  assert.equal(ctx.$('ship-list').children[1].attrs['aria-pressed'],'true');
});

test('posicionar um navio preserva a casa focada após reconstruir a grade',()=>{
 const ctx=base();vm.runInNewContext(placementSource+'\nrenderPlacement();',ctx);
 const grid=ctx.$('place-grid'),previous=grid.children[1];previous.focus();previous.onclick();
 assert.notEqual(grid.children[1],previous);assert.equal(ctx.document.activeElement,grid.children[1]);
 const outside=ctx.$('rotate-btn');outside.focus();ctx.renderPlacement();assert.equal(ctx.document.activeElement,outside,'a renderização não toma foco de outro controle');
});

test('confirmação em trânsito e frota aceita bloqueiam todos os controles de edição',()=>{
  const ctx = {...base(),cloud:{},mode:'on',fleetSubmitting:true,code:'naval-teste',battleKey:'rodada'};
  ctx.ownShips[0] = ctx.FLEET.map(({id})=>({id,cells:[]}));
  vm.runInNewContext(placementSource+'\nrenderPlacement();',ctx);
  function checkLocked(message) {
    assert.match(ctx.$('place-sub').textContent,message);
    for (const id of ['rotate-btn','auto-place-btn','confirm-fleet-btn']) assert(ctx.$(id).disabled);
    assert(ctx.$('place-grid').children.every(cell=>cell.disabled));
    assert(ctx.$('ship-list').children.every(ship=>ship.disabled));
  }
  checkLocked(/Confirmando/);
  ctx.fleetSubmitting = false;
  ctx.fleetReady[0] = true;
  ctx.renderPlacement();
  checkLocked(/Frota confirmada/);
  ctx.fleetReady[0] = false;
  ctx.renderPlacement('Tente novamente.');
  assert.equal(ctx.$('confirm-fleet-btn').disabled,false);
  assert.equal(ctx.$('place-sub').textContent,'Tente novamente.');
});
test('casas atacadas expõem água, acerto e navio afundado no nome acessível',()=>{
  const ctx={...base(),window:{},over:false,battleKey:'a',navalCounted:'',winner:-1,navalWins:[0,0],navalRounds:0,turn:0,conn:null,saveBattle(){},activePlayerIndex:()=>0,fleetRemaining:()=>2,renderMeta(){},updateTimerBar(){},activeBoardView:'enemy',manualPeek:false,awaitingFire:false,lastShotText:'Ana acertou em A2',shotFeedback:[],lastHighlight:null,enemyViewShots:[[[1,2],[3,0]]],incomingShots:[[[0,0],[0,0]]],isMyTurnToFire:()=>true,handleAttack(){}};
  vm.runInNewContext(html.slice(html.indexOf('function renderGame()'),html.indexOf("$('peek-btn').onclick"))+'\nrenderGame();',ctx);
  const cells=ctx.$('game-grid').children;
  assert.match(cells[0].attrs['aria-label'],/água/);assert.match(cells[1].attrs['aria-label'],/acerto|acertado/);assert.match(cells[2].attrs['aria-label'],/afundado/);
});
test('resposta do computador mantém o resultado do tiro anterior em texto anunciado',()=>{
  const timers=[];
  const ctx={...base(),lastShotText:'',shotFeedback:[],turn:0,aiTimer:null,over:false,winner:-1,turnDeadline:0,enemyViewShots:[[[0,0],[0,0]]],isMyTurnToFire:()=>true,
    applyShotLocally:defender=>({r:defender===1?0:1,c:defender===1?0:1,coord:defender===1?'A1':'B2',result:defender===1?'hit':'miss',allSunk:false}),
    recordAttackOnEnemyView(){},feedbackShot(){},renderGame(){},spawnImpactFx(){},chooseAiCoord:()=>[1,1],clearTimeout(){},setTimeout:(fn,ms)=>{timers.push({fn,ms});return timers.length;}};
  vm.runInNewContext(html.slice(html.indexOf('function formatOutcomeText('),html.indexOf('function densityPick('))+`\nhandleAttack(0,0);scheduleAiShot();`,ctx);
  timers.find(timer=>timer.ms===600).fn();
  assert.equal(ctx.shotFeedback.length,2);assert.match(ctx.shotFeedback.join(' '),/Ana acertou em A1/);assert.match(ctx.shotFeedback.join(' '),/Computador.*B2.*água/);
  assert.match(html,/<p[^>]*id="last-shot-info"[^>]*role="status"/);
});
