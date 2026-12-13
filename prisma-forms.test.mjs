import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
function fixture(){
 const events=new Map(),observers=[];const choice={attrs:{},selected:false,classList:{contains:()=>choice.selected},setAttribute:(k,v)=>choice.attrs[k]=v};
 const source=readFileSync(new URL('./prisma-controls.js',import.meta.url),'utf8');const a=source.indexOf('  function watchFormControls()');const b=source.indexOf('  function init()',a);const code=a<0?'':source.slice(a,b)+'watchFormControls();';
 vm.runInNewContext(code,{document:{addEventListener:(name,fn)=>events.set(name,fn),querySelectorAll:()=>[{querySelectorAll:()=>[choice]}]},MutationObserver:class{constructor(fn){this.fn=fn;}observe(){observers.push(this.fn);}}});
 return {events,choice,refresh:()=>observers.forEach(fn=>fn())};
}
test('opção selecionada expõe estado e acompanha alteração real do jogo',()=>{const f=fixture();assert.equal(f.choice.attrs['aria-pressed'],'false');f.choice.selected=true;f.refresh();assert.equal(f.choice.attrs['aria-pressed'],'true');f.choice.selected=false;f.refresh();assert.equal(f.choice.attrs['aria-pressed'],'false');});
test('campo inválido é identificado e correção remove apenas seu erro de validação',()=>{const f=fixture();const attrs={},panel={};const field={validity:{valid:false},matches:()=>true,closest:selector=>selector==='.prisma-pregame'?panel:null,setAttribute:(k,v)=>attrs[k]=v,getAttribute:k=>attrs[k],removeAttribute:k=>delete attrs[k]};f.events.get('invalid')?.({target:field});assert.equal(attrs['aria-invalid'],'true');f.events.get('input')?.({target:field});assert.equal(attrs['aria-invalid'],'true');field.validity.valid=true;f.events.get('input')?.({target:field});assert.equal(attrs['aria-invalid'],undefined);});
test('validação não marca campos da partida fora da pré-partida',()=>{const f=fixture(),attrs={};const field={matches:()=>true,closest:()=>null,setAttribute:(k,v)=>attrs[k]=v};f.events.get('invalid')?.({target:field});assert.equal(attrs['aria-invalid'],undefined);});
