import {build} from 'esbuild';
import {fileURLToPath} from 'node:url';
for(const game of ['stop','forca']){
 const name=game==='stop'?'Stop':'Hangman';
 await build({stdin:{contents:`import {create${name},restore${name}} from './${game}/game.mjs';
import {handle${name}Request} from './supabase/functions/${game}/handler.mjs';
const keys=JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS')||'{}');
Deno.serve(request=>handle${name}Request(request,{url:Deno.env.get('SUPABASE_URL'),serviceKey:keys.default||Object.values(keys).find(v=>typeof v==='string'&&v.startsWith('sb_secret_'))||Deno.env.get('SUPABASE_SERVICE_ROLE_KEY'),create${name},restore${name}}));`,resolveDir:fileURLToPath(new URL('../',import.meta.url)),loader:'js'},bundle:true,platform:'neutral',format:'esm',target:'es2022',charset:'utf8',legalComments:'inline',outfile:fileURLToPath(new URL('../supabase/functions/'+game+'/index.ts',import.meta.url)),banner:{js:'// @ts-nocheck\n// Gerado por node scripts/build-group-functions.mjs.'},logLevel:'warning'});
 console.log(game+': função empacotada.');
}
