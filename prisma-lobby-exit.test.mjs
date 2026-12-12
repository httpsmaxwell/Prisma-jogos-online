import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';

for(const game of ['forca','traco']) {
  test(`${game}: sair do lobby com outra pessoa pede confirmação; sozinho sai direto`,()=>{
    const source=readFileSync(new URL(`./${game}/ui.mjs`,import.meta.url),'utf8');
    const handler=source.split(/\r?\n/).find(line=>line.includes("querySelectorAll('.leave')"));
    function run(players) {
      const button={},dialog={open:false,showModal(){this.open=true;},close(){this.open=false;}},other={};let left=false;
      vm.runInNewContext(handler,{model:{phase:'lobby',players},mode:'online',
        document:{querySelectorAll:()=>[button]},$:id=>id==='exit-dialog'?dialog:other,
        text(){},endStroke(){},exit(){left=true;}});
      button.onclick();return {left,open:dialog.open};
    }
    assert.deepEqual(run([{id:'a',online:true},{id:'b',online:true}]),{left:false,open:true});
    assert.deepEqual(run([{id:'a',online:true}]),{left:true,open:false});
    assert.deepEqual(run([{id:'a',online:true},{id:'b',left:true}]),{left:true,open:false});
  });
}
