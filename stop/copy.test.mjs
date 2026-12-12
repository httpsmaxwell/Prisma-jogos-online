import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

test('configuração resume o desconto e o tutorial preserva as condições da regra',()=>{
  const html=fs.readFileSync(new URL('./index.html',import.meta.url),'utf8');
  const text=html.match(/<div class="fair-play">([\s\S]*?)<\/div>/)[1].replace(/<[^>]+>/g,'').trim();
  assert.ok(text.length<=80,`aviso principal tem ${text.length} caracteres`);
  assert.match(text,/−2 pontos/);
  const tutorial=fs.readFileSync(new URL('../prisma-tutorial.js',import.meta.url),'utf8');
  assert.match(tutorial,/Sair da tela durante o preenchimento desconta 2 pontos por saída detectada/);
  assert.match(tutorial,/teclado e uma queda de internet não contam como saída/);
});
