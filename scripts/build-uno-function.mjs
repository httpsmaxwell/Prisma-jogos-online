import {readFile,writeFile} from 'node:fs/promises';
const engine=await readFile(new URL('../uno/game.mjs',import.meta.url),'utf8');
const handler=await readFile(new URL('../supabase/functions/uno/handler.mjs',import.meta.url),'utf8');
const output='// @ts-nocheck\n// Gerado por node scripts/build-uno-function.mjs. Não editar este arquivo gerado.\n'+engine.replace(/\bexport\s+/g,'')+'\n'+handler.replace(/\bexport\s+/g,'')+`\nconst serverKeys=JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS')||'{}');
Deno.serve(request=>handleUnoRequest(request,{url:Deno.env.get('SUPABASE_URL'),serviceKey:serverKeys.default||Object.values(serverKeys).find(value=>typeof value==='string'&&value.startsWith('sb_secret_'))||Deno.env.get('SUPABASE_SERVICE_ROLE_KEY'),createUno,restoreUno}));\n`;
await writeFile(new URL('../supabase/functions/uno/index.ts',import.meta.url),output);
console.log('Função Uno empacotada.');
