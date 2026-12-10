import {build} from 'esbuild';
import {fileURLToPath} from 'node:url';
await build({stdin:{contents:`import {createUno,restoreUno} from './uno/game.mjs';
import {handleUnoRequest} from './supabase/functions/uno/handler.mjs';
const keys=JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS')||'{}');
Deno.serve(request=>handleUnoRequest(request,{url:Deno.env.get('SUPABASE_URL'),serviceKey:keys.default||Object.values(keys).find(v=>typeof v==='string'&&v.startsWith('sb_secret_'))||Deno.env.get('SUPABASE_SERVICE_ROLE_KEY'),createUno,restoreUno}));`,resolveDir:fileURLToPath(new URL('../',import.meta.url)),loader:'js'},bundle:true,platform:'neutral',format:'esm',target:'es2022',charset:'utf8',legalComments:'inline',outfile:fileURLToPath(new URL('../supabase/functions/uno/index.ts',import.meta.url)),banner:{js:'// @ts-nocheck\n// Gerado por node scripts/build-uno-function.mjs.'},logLevel:'warning'});
console.log('Uno: função empacotada.');
