// Auditoria local: navegação real e geometria; serviços externos são bloqueados neste percurso.
const fs=require('node:fs'),path=require('node:path'),http=require('node:http');
const {chromium}=require(process.argv[2]);const executablePath=process.argv[3],out=process.argv[4];
const games=['entre-pontos','connect-four','batalha-naval','jogo-da-memoria','blackjack','damas','xadrez','jogo-da-velha','stop','forca'];
(async()=>{const root=path.resolve(__dirname,'..');fs.mkdirSync(out,{recursive:true});
 const server=http.createServer((req,res)=>{let target=path.resolve(root,'.'+decodeURIComponent(req.url.split('?')[0]));if(!target.startsWith(root+path.sep)){res.writeHead(403).end();return;}try{if(fs.statSync(target).isDirectory())target=path.join(target,'index.html');res.setHeader('Content-Type',({'.html':'text/html; charset=utf-8','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.svg':'image/svg+xml','.jpg':'image/jpeg','.png':'image/png','.json':'application/json'})[path.extname(target)]||'application/octet-stream');res.end(fs.readFileSync(target));}catch{res.writeHead(404).end();}});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port;let browser;const results=[];
 try{browser=await chromium.launch({headless:true,executablePath});
 for(const game of games){const context=await browser.newContext({viewport:{width:390,height:844},colorScheme:'dark'});await context.route(/^https?:\/\/(?!127\.0\.0\.1)/,route=>route.abort());const page=await context.newPage();const errors=[];page.on('pageerror',e=>errors.push(e.message));
 const visit=async()=>{await page.goto(origin+'/'+game+'/index.html',{waitUntil:'domcontentloaded',timeout:15000});await page.waitForTimeout(350);};
 const geometry=()=>page.evaluate(()=>({overflow:document.documentElement.scrollWidth>innerWidth+1,width:innerWidth,focus:document.activeElement?.tagName}));
 try{await visit();await page.locator('.prisma-menu').waitFor({state:'visible'});await page.screenshot({path:path.join(out,game+'-menu.png'),fullPage:true});let measures=[{stage:'menu',...await geometry()}];
 const names=await page.locator('.prisma-mode-menu .mc strong').allTextContents();
 for(const name of names){await visit();await page.locator('.prisma-mode-menu .mc').filter({has:page.locator('strong',{hasText:new RegExp('^'+name+'$')})}).click();measures.push({stage:name+' configuração',...await geometry()});
 if(name!=='Online'){
  for(const input of await page.locator('input:visible').all()){const type=await input.getAttribute('type');if(!type||type==='text')await input.fill('Teste');}
  const play=page.getByRole('button',{name:'Jogar',exact:true});if(await play.count() && await play.isVisible()){await play.click();await page.waitForTimeout(180);measures.push({stage:name+' partida',...await geometry()});await page.screenshot({path:path.join(out,game+'-'+(name==='2 jogadores'?'local':'computador')+'.png'),fullPage:true});}
 }
 }
 for(const width of [320,1280]){await page.setViewportSize({width,height:width===320?740:800});await visit();measures.push({stage:'menu '+width,...await geometry()});}
 results.push({game,names,measures,errors});console.log(JSON.stringify(results.at(-1)));
 }catch(e){results.push({game,failure:e.message,errors});console.log(JSON.stringify(results.at(-1)));}finally{await context.close();}}
 }finally{await browser?.close();await new Promise(r=>server.close(r));fs.writeFileSync(path.join(out,'relatorio.json'),JSON.stringify(results,null,2));}
})().catch(e=>{console.error(e.stack);process.exitCode=1;});
