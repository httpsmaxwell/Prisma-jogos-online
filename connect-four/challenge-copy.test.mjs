import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

for(const [folder,challenge] of [['connect-four','comeback'],['jogo-da-memoria','pairs']]){
 test(`${folder}: descrição corresponde ao tipo de partida, inclusive ao trocar de volta`,()=>{
  const html=readFileSync(new URL(`../${folder}/index.html`,import.meta.url),'utf8');
  const original=html.match(/id="challenge-wrap"[\s\S]*?<p[^>]*>([\s\S]*?)<\/p>/)[1];
  const nodes={'challenge-select':{value:'normal'},'challenge-description':{textContent:original}};
  const code=html.match(/function syncChallengeDescription\(\)\{[\s\S]*?\n\}/)?.[0];
  const context=vm.createContext({$:id=>nodes[id]});
  if(code)vm.runInContext(code,context);
  const sync=()=>{if(code)vm.runInContext('syncChallengeDescription()',context);};
  sync();assert.match(nodes['challenge-description'].textContent,/Partida normal/);
  assert.doesNotMatch(nodes['challenge-description'].textContent,/5 pares|12 tentativas|desvantagem/);
  nodes['challenge-select'].value=challenge;sync();assert.match(nodes['challenge-description'].textContent,/5 pares|desvantagem/);
  nodes['challenge-select'].value='normal';sync();assert.match(nodes['challenge-description'].textContent,/Partida normal/);
 });
}
