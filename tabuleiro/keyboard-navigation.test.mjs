import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

function fixture(){
 const source=readFileSync(new URL('./ui.mjs',import.meta.url),'utf8'),start=source.indexOf('function enableBoardKeys()');
 assert(start>=0,'tabuleiro deve oferecer navegação espacial por setas');
 const open=source.indexOf('{',start);let depth=0,end=open;for(;end<source.length;end++){if(source[end]==='{')depth++;else if(source[end]==='}'&&!--depth)break;}
 const document={activeElement:null},board={addEventListener:(name,fn)=>board[name]=fn},buttons=Array.from({length:64},()=>({focus(){document.activeElement=this;}}));
 vm.runInNewContext(source.slice(start,end+1)+';enableBoardKeys();',{document,buttons,$:()=>board});
 return {document,buttons,press(key,modifiers={}){let prevented=false;board.keydown({key,...modifiers,preventDefault(){prevented=true;}});return prevented;}};
}

test('setas percorrem casas do tabuleiro sem selecionar ou fazer uma jogada',()=>{
 const f=fixture();f.buttons[0].focus();assert(f.press('ArrowRight'));assert.equal(f.document.activeElement,f.buttons[1]);
 assert(f.press('ArrowDown'));assert.equal(f.document.activeElement,f.buttons[9]);assert(f.press('ArrowUp'));assert.equal(f.document.activeElement,f.buttons[1]);
 assert.equal(f.press('Enter'),false,'Enter permanece com o botão nativo');assert.equal(f.press(' '),false,'Espaço permanece com o botão nativo');assert.equal(f.press('Tab'),false,'Tab não fica preso no tabuleiro');
});

test('setas respeitam bordas e não afetam foco fora das casas',()=>{
 const f=fixture();f.buttons[0].focus();assert.equal(f.press('ArrowLeft'),false);assert.equal(f.press('ArrowUp'),false);assert.equal(f.document.activeElement,f.buttons[0]);
 f.buttons[7].focus();assert.equal(f.press('ArrowRight'),false);assert.equal(f.document.activeElement,f.buttons[7]);
 f.buttons[63].focus();assert.equal(f.press('ArrowDown'),false);f.document.activeElement={};assert.equal(f.press('ArrowDown'),false);
});

test('atalhos modificados do navegador e leitor de tela não são capturados pelo tabuleiro',()=>{
 const f=fixture();f.buttons[9].focus();for(const key of ['altKey','ctrlKey','metaKey','shiftKey']){
  assert.equal(f.press('ArrowRight',{[key]:true}),false);assert.equal(f.document.activeElement,f.buttons[9]);
 }
});
