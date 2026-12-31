import {build} from 'esbuild';
import {readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const games = ['entre-pontos', 'connect-four', 'jogo-da-velha', 'batalha-naval', 'jogo-da-memoria', 'blackjack', 'damas', 'xadrez', 'the-mind', 'arco', 'ludo', 'sinuca', 'sinal-duplo'];
const requested = process.argv.slice(2);
for (const game of requested) {
  if (!games.includes(game)) throw Error('Função desconhecida: ' + game);
}
for (const game of requested.length ? requested : games) {
  const handler = `supabase/functions/${game}/handler.mjs`;
  const source = await readFile(new URL('../' + handler, import.meta.url), 'utf8');
  const name = source.match(/export\s+(?:(?:async\s+)?function|const)\s+(handle\w+Request)\b/)?.[1];
  if (!name) throw Error(`Handler não encontrado: ${game}`);
  await build({
    stdin: {contents: `import {${name}} from './${handler}';
const keys = JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS') || '{}');
const env = {url: Deno.env.get('SUPABASE_URL'), serviceKey: keys.default || Object.values(keys).find(k => typeof k === 'string' && k.startsWith('sb_secret_')) || Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')};
Deno.serve(request => ${name}(request, env));`, resolveDir: root, sourcefile: game + '-entry.mjs', loader: 'js'},
    outfile: fileURLToPath(new URL(`../supabase/functions/${game}/index.ts`, import.meta.url)),
    bundle: true, platform: 'neutral', format: 'esm', target: 'es2022', charset: 'utf8',
    banner: {js: '// @ts-nocheck\n// Gerado por node scripts/build-classic-functions.mjs. Não editar diretamente.'},
    legalComments: 'inline', logLevel: 'warning',
  });
  console.log(game + ': função empacotada.');
}
