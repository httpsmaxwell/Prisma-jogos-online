import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const html=fs.readFileSync(new URL('./index.html',import.meta.url),'utf8');
function run(name,value) {
  const start=html.indexOf(`function ${name}()`),end=html.indexOf('\n}',start)+2;
  const buttons=new Map(),get=id=>{if(!buttons.has(id))buttons.set(id,{textContent:'',style:{},attrs:{},setAttribute(k,v){this.attrs[k]=v;}});return buttons.get(id);};
  vm.runInNewContext(html.slice(start,end)+`;${name}();`,{$:get,autoFill:value,confirmTap:value});
  return get(name==='paintAutoFill'?'autofill-btn':'tap-btn');
}
test('preenchimento e dois toques identificam efeito e estado sem esmaecer texto',()=>{
  for(const [name,label]of[['paintAutoFill','Preenchimento'],['paintTap','Dois toques']]) {
    for(const on of [false,true]) {
      const button=run(name,on);
      assert.equal(button.textContent,`${label}: ${on?'ligado':'desligado'}`);
      assert.equal(button.attrs['aria-pressed'],String(on));
      assert.notEqual(button.style.opacity,.45);
    }
  }
});
test('controles mantêm descrições e instrução de teclado disponíveis',()=>{
  assert.match(html,/id="autofill-btn"[^>]*title="Preenchimento automático de sequências"/);
  assert.match(html,/id="tap-btn"[^>]*title="Confirmar jogada com segundo toque"/);
  assert.match(html,/class="keyboard-edges"/);
});
