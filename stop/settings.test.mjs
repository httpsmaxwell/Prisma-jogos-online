import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

function fixture({count=7,editing=false,reduced=false}={}){
 const text=readFileSync(new URL('./ui.mjs',import.meta.url),'utf8');
 const binding=text.slice(text.indexOf("$('create-form').onsubmit="),text.indexOf('populateCategoryPicker();',text.indexOf("$('create-form').onsubmit=")));
 const panel={open:false},calls=[];
 const config={categoryMode:'custom',categoryIds:Array.from({length:count},(_,i)=>'c'+i),stopLockMs:30000,roundMs:120000};
 const nodes={'create-form':{},'player-name':{value:' Ana '},'category-picker':{
  closest:selector=>selector==='details.prisma-settings-details'?panel:null,
  scrollIntoView(options){calls.push(['scroll',panel.open,options.behavior]);}
 }};
 const context=vm.createContext({$:id=>nodes[id],readConfig:()=>config,ROUND_CATEGORY_COUNT:8,
  updateCategoryPicker:message=>calls.push(['message',message]),matchMedia:()=>({matches:reduced}),
  notice:message=>calls.push(['notice',message]),editingSettings:editing,saveConfiguration:value=>calls.push(['save',value]),
  connecting:false,creationConfig:null,connect:name=>calls.push(['connect',name])});
 vm.runInContext(binding,context);
 return {panel,calls,config,submit(){nodes['create-form'].onsubmit({preventDefault(){}});}};
}

test('categorias incompletas abrem a personalização antes de rolar até o erro',()=>{
 for(const reduced of [false,true]){
  const f=fixture({reduced});f.submit();assert.equal(f.panel.open,true);
  assert.deepEqual(f.calls.find(call=>call[0]==='scroll'),['scroll',true,reduced?'auto':'smooth']);
  assert.match(f.calls.find(call=>call[0]==='message')[1],/exatamente 8/);
  assert.equal(f.calls.some(call=>call[0]==='connect'||call[0]==='save'),false);
 }
});

test('oito categorias continuam criando ou salvando sem abrir painel desnecessariamente',()=>{
 for(const editing of [false,true]){
  const f=fixture({count:8,editing});f.submit();assert.equal(f.panel.open,false);
  assert.equal(f.calls.filter(call=>call[0]===(editing?'save':'connect')).length,1);
  if(!editing)assert.deepEqual(f.calls.find(call=>call[0]==='connect'),['connect','Ana']);
 }
});
