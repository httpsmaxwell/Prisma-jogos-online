import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

const code=readFileSync(new URL('./prisma-controls.js',import.meta.url),'utf8');
const legacyKeys=['prisma_home_sound','pontinhos_sound','bn_sound','quatro_sound','memoria_sound','damas_sound','xadrez_sound','blackjack_sound','velha_sound','prisma_uno_sound'];

function fixture({path='/entre-pontos/index.html',saved={},audio=true,systemDark=false}={}) {
  class Element {
    constructor(classes='') {this.className=classes;this.children=[];this.dataset={};this.attributes={};this.textContent='';}
    get classList() {return {add:name=>{if(!this.className.split(' ').includes(name))this.className+=` ${name}`;},contains:name=>this.className.split(' ').includes(name)};}
    append(child) {child.parentElement=this;this.children.push(child);}
    setAttribute(name,value) {this.attributes[name]=value;}
    getAttribute(name) {return this.attributes[name]??null;}
    querySelector(selector) {const name=selector.slice(1);return this.children.find(child=>child.classList.contains(name))??null;}
    closest(selector) {for(let item=this;item;item=item.parentElement)if(selector.split(',').some(name=>item.classList.contains(name.slice(1))))return item;return null;}
    click() {this.onclick?.();}
  }
  const storage=new Map(Object.entries(saved)),events=new Map(),documentEvents=new Map(),observers=[];
  const localStorage={getItem:key=>storage.get(key)??null,setItem:(key,value)=>storage.set(key,String(value))};
  const root=new Element(),meta=new Element(),head=new Element();
  // The existing page bootstrap applies the stored theme before shared controls run.
  if(saved.prisma_theme)root.dataset.theme=saved.prisma_theme;
  const panels=Array.from({length:3},()=>{const panel=new Element('prisma-pregame');panel.append(new Element('nav-row'));return panel;});
  const gameNav=new Element('game-top'),nativeTheme=new Element('theme-toggle');gameNav.append(nativeTheme);
  const source=audio?new Element('sound'):null;if(source)gameNav.append(source);
  const navs=[...panels.map(panel=>panel.children[0]),gameNav];
  const media={matches:systemDark,addEventListener:(_,callback)=>events.set('media',callback)};
  const document={readyState:'loading',currentScript:{src:'https://prisma.test/prisma-controls.js'},head,documentElement:root,
    createElement:()=>new Element(),
    querySelector:selector=>selector.startsWith('meta')?meta:source,
    querySelectorAll:selector=>selector==='.prisma-pregame'?panels:[nativeTheme],
    addEventListener:(name,callback)=>documentEvents.set(name,callback)};
  class MutationObserver {constructor(callback){this.callback=callback;}observe(target){observers.push({target,callback:this.callback});}}
  const context=vm.createContext({window:{},location:{pathname:path},document,localStorage,URL,MutationObserver,matchMedia:()=>media,addEventListener:(name,callback)=>events.set(name,callback)});
  vm.runInContext(code,context);
  let enabled=false,clicks=0;
  const engineKey=path.startsWith('/uno/')?'prisma_uno_sound':path==='/'?'prisma_home_sound':'pontinhos_sound';
  function installEngine() {
    if(!source)return;
    enabled=localStorage.getItem(engineKey)!=='0';source.textContent=enabled?'🔊':'🔇';
    source.onclick=()=>{clicks++;enabled=!enabled;source.textContent=enabled?'🔊':'🔇';localStorage.setItem(engineKey,enabled?'1':'0');};
  }
  const flush=target=>observers.filter(observer=>!target||observer.target===target).forEach(observer=>observer.callback());
  const start=()=>{installEngine();documentEvents.get('DOMContentLoaded')();};
  const controls=kind=>navs.flatMap(nav=>nav.children.filter(child=>child.classList.contains('prisma-display-controls')).flatMap(group=>group.children.filter(child=>child.classList.contains(`prisma-${kind}-control`))));
  const dispatch=(name,event={})=>events.get(name)?.(event);
  return {invalid:event=>documentEvents.get("invalid")?.(event),storage,context,source,nativeTheme,root,meta,head,navs,controls,start,flush,dispatch,media,get enabled(){return enabled;},get clicks(){return clicks;}};
}

test('preferência canônica semeia todos os motores antes da inicialização',()=>{
  const app=fixture({saved:{prisma_sound:'0',pontinhos_sound:'1'}});
  for(const key of legacyKeys)assert.equal(app.storage.get(key),'0',key);
  app.start();assert.equal(app.enabled,false);
  assert.equal(app.head.children[0].href,'https://prisma.test/prisma-controls.css');
});

test('migra a preferência legada do jogo atual sem depender de outro jogo',()=>{
  const app=fixture({path:'/uno/index.html',saved:{prisma_uno_sound:'0',pontinhos_sound:'1'}});
  assert.equal(app.storage.get('prisma_sound'),'0');
  for(const key of legacyKeys)assert.equal(app.storage.get(key),'0');
  app.start();assert.equal(app.enabled,false);
});

test('menus, configurações e partida recebem proxies únicos e acessíveis',()=>{
  const app=fixture();app.start();
  assert.equal(app.controls('sound').length,4);assert.equal(app.controls('theme').length,4);
  assert.equal(app.source.classList.contains('prisma-native-control'),true);
  assert.equal(app.nativeTheme.classList.contains('prisma-native-control'),true);
  for(const button of app.controls('sound')) {
    assert.equal(button.type,'button');assert.equal(button.getAttribute('aria-label'),'Desativar som do jogo');
    assert.equal(button.getAttribute('aria-pressed'),'true');
  }
  vm.runInContext(code,app.context);assert.equal(app.controls('sound').length,4);
});

test('jogos sem motor de áudio oferecem apenas tema, sem inventar som',()=>{
  const app=fixture({path:'/forca/index.html',audio:false});app.start();
  assert.equal(app.controls('sound').length,0);assert.equal(app.controls('theme').length,4);
  assert.equal(app.storage.has('prisma_sound'),false);
});

test('clique em qualquer proxy sincroniza motor, preferência global e demais proxies',()=>{
  const app=fixture();app.start();app.controls('sound')[1].click();app.flush(app.source);
  assert.equal(app.enabled,false);assert.equal(app.clicks,1);
  for(const key of ['prisma_sound',...legacyKeys])assert.equal(app.storage.get(key),'0',key);
  for(const button of app.controls('sound'))assert.equal(button.getAttribute('aria-pressed'),'false');
  app.controls('sound')[3].click();app.flush(app.source);
  assert.equal(app.enabled,true);assert.equal(app.storage.get('prisma_sound'),'1');
  for(const button of app.controls('sound'))assert.equal(button.dataset.enabled,'true');
});

test('alteração do motor existente atualiza todos os proxies e a preferência',()=>{
  const app=fixture({saved:{prisma_sound:'1'}});app.start();app.source.click();app.flush(app.source);
  assert.equal(app.storage.get('prisma_sound'),'0');
  for(const button of app.controls('sound'))assert.equal(button.dataset.enabled,'false');
});

test('storage aplica som de outra aba sem alternar novamente quando já está sincronizado',()=>{
  const app=fixture({saved:{prisma_sound:'1'}});app.start();app.storage.set('prisma_sound','0');
  app.dispatch('storage',{key:'prisma_sound',newValue:'0'});app.flush(app.source);
  assert.equal(app.enabled,false);assert.equal(app.clicks,1);
  for(const button of app.controls('sound'))assert.equal(button.dataset.enabled,'false');
  app.dispatch('storage',{key:'prisma_sound',newValue:'0'});assert.equal(app.clicks,1);
});

test('pageshow recupera preferências de som e tema após retorno do histórico',()=>{
  const app=fixture({saved:{prisma_sound:'1',prisma_theme:'light'}});app.start();
  app.storage.set('prisma_sound','0');app.storage.set('prisma_theme','dark');app.dispatch('pageshow');app.flush();
  assert.equal(app.enabled,false);assert.equal(app.root.dataset.theme,'dark');
  for(const button of app.controls('sound'))assert.equal(button.dataset.enabled,'false');
  for(const button of app.controls('theme'))assert.equal(button.dataset.dark,'true');
  assert.equal(app.meta.content,'#181817');
});

test('tema global sincroniza proxies, metadado e abas, preservando preferência explícita',()=>{
  const app=fixture({saved:{prisma_theme:'dark'}});app.start();app.controls('theme')[0].click();
  assert.equal(app.storage.get('prisma_theme'),'light');assert.equal(app.root.dataset.theme,'light');
  for(const button of app.controls('theme'))assert.equal(button.getAttribute('aria-label'),'Ativar tema escuro');
  assert.equal(app.meta.content,'#faf8f3');
  app.storage.set('prisma_theme','dark');app.dispatch('storage',{key:'prisma_theme',newValue:'dark'});
  for(const button of app.controls('theme'))assert.equal(button.dataset.dark,'true');
  app.media.matches=false;app.dispatch('media');assert.equal(app.root.dataset.theme,'dark');
});

test('na página inicial o controle identifica o áudio da roleta',()=>{
  const app=fixture({path:'/'});app.start();
  for(const button of app.controls('sound'))assert.equal(button.getAttribute('aria-label'),'Desativar som da roleta');
});

test('sem tema explícito acompanha o sistema e observa alterações feitas pelo jogo',()=>{
  const app=fixture({systemDark:false});app.start();
  for(const button of app.controls('theme'))assert.equal(button.dataset.dark,'false');
  app.media.matches=true;app.dispatch('media');
  for(const button of app.controls('theme'))assert.equal(button.dataset.dark,'true');
  assert.equal(app.meta.content,'#181817');
  app.root.dataset.theme='light';app.flush(app.root);
  for(const button of app.controls('theme'))assert.equal(button.dataset.dark,'false');
  assert.equal(app.meta.content,'#faf8f3');
});

test('campo inválido expõe personalização recolhida antes do foco nativo',()=>{
  const app=fixture();app.start();const outer={open:false,parentElement:null};const inner={open:false,parentElement:{closest:()=>outer}};
  app.invalid({target:{closest:()=>inner}});assert.equal(inner.open,true);assert.equal(outer.open,true);
  assert.doesNotThrow(()=>app.invalid({target:{closest:()=>null}}));
});
