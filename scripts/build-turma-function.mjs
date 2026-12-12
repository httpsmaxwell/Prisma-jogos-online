import {build} from 'esbuild';
import {fileURLToPath} from 'node:url';
await build({stdin:{contents:`import {handlePartyRequest} from './supabase/functions/turma/handler.mjs';
const keys=JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS')||'{}');
Deno.serve(request=>handlePartyRequest(request,{url:Deno.env.get('SUPABASE_URL'),serviceKey:keys.default||Object.values(keys).find(value=>typeof value==='string'&&value.startsWith('sb_secret_'))||Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')}));`,resolveDir:fileURLToPath(new URL('../',import.meta.url)),loader:'js'},bundle:true,platform:'neutral',format:'esm',target:'es2022',charset:'utf8',legalComments:'inline',outfile:fileURLToPath(new URL('../supabase/functions/turma/index.ts',import.meta.url)),banner:{js:'// @ts-nocheck\n// Gerado por node scripts/build-turma-function.mjs.'},logLevel:'warning'});
console.log('turma: função empacotada.');
