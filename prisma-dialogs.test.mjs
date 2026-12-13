import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const code=readFileSync(new URL('./prisma-dialogs.js',import.meta.url),'utf8');
function fixture(){
 const callbacks=new Map(),head=[];const button={hidden:false,covered:false,rects:1,focused:0,closest(){return this.covered?{}:null;},getClientRects(){return Array(this.rects);},focus(){this.focused++;}};
 const context=vm.createContext({window:{},URL,document:{currentScript:{src:'https://prisma.test/prisma-dialogs.js'},head:{append:el=>head.push(el)},createElement:()=>({}),addEventListener:(name,fn)=>callbacks.set(name,fn),querySelector:()=>button}});
 vm.runInContext(code,context);return {button,head,context,close:target=>callbacks.get('close')({target})};
}
test('carrega base única e evita listeners duplicados',()=>{const f=fixture();assert.equal(f.head[0].href,'https://prisma.test/prisma-dialogs.css');vm.runInContext(code,f.context);assert.equal(f.head.length,1);});
test('fechar resultado devolve foco após o jogo atualizar a ação',async()=>{const f=fixture();f.button.hidden=true;f.close({id:'result-dialog',open:false});f.button.hidden=false;await new Promise(setImmediate);assert.equal(f.button.focused,1);});
test('não foca ação oculta nem resultado que já reabriu',async()=>{for(const state of ['hidden','covered','no-rect','open']){const f=fixture();f.button.hidden=state==='hidden';f.button.covered=state==='covered';f.button.rects=state==='no-rect'?0:1;f.close({id:'result-dialog',open:state==='open'});await new Promise(setImmediate);assert.equal(f.button.focused,0);}});
test('fechar QR ou saída não toma o foco do controle original',async()=>{const f=fixture();f.close({id:'exit-dialog',open:false});await new Promise(setImmediate);assert.equal(f.button.focused,0);});
