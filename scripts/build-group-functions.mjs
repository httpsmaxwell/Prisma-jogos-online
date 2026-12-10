import {readFile,writeFile} from 'node:fs/promises';
for(const game of ['stop','forca']){
 const name=game==='stop'?'Stop':'Hangman';
 const catalog=await readFile(new URL('../'+game+'/'+(game==='stop'?'categories':'words')+'.mjs',import.meta.url),'utf8');
 const engine=await readFile(new URL('../'+game+'/game.mjs',import.meta.url),'utf8');
 const handler=await readFile(new URL('../supabase/functions/'+game+'/handler.mjs',import.meta.url),'utf8');
 const clean=s=>s.replace(/^import .*;\s*$/gm,'').replace(/\bexport\s+/g,'');
 const output='// @ts-nocheck\n// Gerado por node scripts/build-group-functions.mjs.\n'+clean(catalog)+'\n'+clean(engine)+'\n'+clean(handler)+`\nconst serverKeys=JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS')||'{}');\nDeno.serve(request=>handle${name}Request(request,{url:Deno.env.get('SUPABASE_URL'),serviceKey:serverKeys.default||Object.values(serverKeys).find(value=>typeof value==='string'&&value.startsWith('sb_secret_'))||Deno.env.get('SUPABASE_SERVICE_ROLE_KEY'),create${name},restore${name}}));\n`;
 await writeFile(new URL('../supabase/functions/'+game+'/index.ts',import.meta.url),output);
 console.log(game+': função empacotada.');
}
