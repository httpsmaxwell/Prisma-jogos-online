import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

const code=readFileSync(new URL('./prisma-copy.js',import.meta.url),'utf8');
function fixture({available=true,reject=false,feedback=true}={}) {
  let document; const copied=[];
  class Element {
    constructor(tag='div',classes=''){this.tagName=tag;this.className=classes;this.children=[];this.attributes={};this.listeners={};this.hidden=false;this.open=false;this.style={};this.textContent='';this.value='';this.selected=false;}
    matches(selector){return selector.split(',').some(part=>part==='[hidden]'?this.hidden:part==='details:not([open])'?this.tagName==='details'&&!this.open:part.startsWith('.')?this.className.split(' ').includes(part.slice(1)):this.tagName===part);}
    closest(selector){for(let node=this;node;node=node.parentElement)if(node.matches(selector))return node;return null;}
    querySelectorAll(selector){return this.children.flatMap(child=>[...(child.matches(selector)?[child]:[]),...child.querySelectorAll(selector)]);}
    querySelector(selector){return this.querySelectorAll(selector)[0]||null;}
    append(...items){for(const item of items){item.parentElement=this;this.children.push(item);}}
    insertAdjacentElement(where,node){assert.equal(where,'afterend');node.parentElement=this.parentElement;const items=this.parentElement.children;items.splice(items.indexOf(this)+1,0,node);}
    setAttribute(name,value){this.attributes[name]=value;}
    addEventListener(name,listener){this.listeners[name]=listener;}
    focus(){document.activeElement=this;}
    select(){this.selected=true;}
    showModal(){assert(!this.open);this.open=true;}
    close(){this.open=false;this.listeners.close?.();}
    click(){this.onclick?.();}
  }
  const body=new Element('body'),lobby=new Element('section','prisma-lobby'),actions=new Element('div','prisma-invite-actions');
  const source=new Element('button','sec');source.textContent='Copiar link';actions.append(source);lobby.append(actions);body.append(lobby);
  const existing=new Element('p','prisma-invite-feedback');if(feedback)lobby.append(existing);
  document={body,activeElement:source,createElement:tag=>new Element(tag),querySelectorAll:selector=>body.querySelectorAll(selector)};
  const navigator=available?{clipboard:{async writeText(text){copied.push(text);if(reject)throw Error('Negado');}}}:{};
  const context=vm.createContext({document,navigator,window:{}});vm.runInContext(code,context);
  return {body,lobby,actions,source,existing,document,copied,context,copy:context.window.PrismaCopy,Element};
}

test('cópia anuncia sucesso no status existente sem mudar botão ou foco',async()=>{
  const app=fixture();assert.equal(await app.copy('https://prisma.test/#uno-1234567'),true);
  assert.deepEqual(app.copied,['https://prisma.test/#uno-1234567']);assert.equal(app.source.textContent,'Copiar link');
  assert.equal(app.existing.textContent,'Link copiado!');assert.equal(app.existing.attributes.role,'status');assert.equal(app.existing.attributes['aria-live'],'polite');
  assert.equal(app.document.activeElement,app.source);assert.equal(app.body.querySelector('dialog'),null);
});

test('cria um único feedback depois das ações e permite mensagem para código',async()=>{
  const app=fixture({feedback:false});await app.copy('uno-1234567',{success:'Código copiado!'});await app.copy('uno-1234567',{success:'Código copiado!'});
  const nodes=app.lobby.querySelectorAll('.prisma-invite-feedback');assert.equal(nodes.length,1);assert.equal(nodes[0].textContent,'Código copiado!');assert.equal(app.lobby.children[1],nodes[0]);
});

test('API fica disponível cedo e não é duplicada ao carregar o script outra vez',()=>{
  const app=fixture();const original=app.copy;vm.runInContext(code,app.context);assert.equal(app.context.window.PrismaCopy,original);
});

test('ausência ou recusa do clipboard mostra texto selecionável no diálogo',async()=>{
  for(const options of [{available:false},{reject:true}]){
    const app=fixture(options);assert.equal(await app.copy('uno-1234567'),false);
    const dialog=app.body.querySelector('dialog'),field=dialog.querySelector('input');
    assert.equal(dialog.open,true);assert(dialog.className.includes('prisma-dialog'));assert(dialog.className.includes('prisma-copy-dialog'));
    assert.equal(dialog.querySelector('h2').textContent,'Copiar convite');assert.equal(field.value,'uno-1234567');assert.equal(field.readOnly,true);assert.equal(field.style.fontSize,'max(1rem, 16px)');
    assert.equal(app.document.activeElement,field);assert.equal(field.selected,true);
    assert.equal(dialog.querySelector('label').htmlFor,field.id);assert.equal(dialog.listeners.cancel,undefined,'Escape nativo permanece permitido');
    assert.equal(dialog.querySelectorAll('button').map(node=>node.textContent).join('|'),'Selecionar texto|Fechar');
  }
});

test('fechar devolve foco; reabrir reutiliza diálogo e selecionar texto funciona',async()=>{
  const app=fixture({available:false});await app.copy('primeiro');const dialog=app.body.querySelector('dialog'),field=dialog.querySelector('input');
  const [select,close]=dialog.querySelectorAll('button');field.selected=false;select.click();assert.equal(field.selected,true);assert.equal(app.document.activeElement,field);
  close.click();assert.equal(dialog.open,false);assert.equal(field.value,'');assert.equal(app.document.activeElement,app.source);
  const other=new app.Element('button');app.actions.append(other);await app.copy('<texto seguro>',{source:other});assert.equal(app.body.querySelectorAll('dialog').length,1);assert.equal(field.value,'<texto seguro>');
  dialog.close();assert.equal(app.document.activeElement,other);
});

test('ignora sala oculta ao procurar onde anunciar cópia',async()=>{
  const app=fixture();app.lobby.hidden=true;const visibleLobby=new app.Element('section','prisma-lobby');app.body.append(visibleLobby);
  await app.copy('link',{source:app.body});assert.equal(app.existing.textContent,'');assert.equal(visibleLobby.querySelector('.prisma-invite-feedback').textContent,'Link copiado!');
});

test('convite da Turma durante partida anuncia junto ao cabeçalho visível',async()=>{
  const app=fixture();app.lobby.hidden=true;const table=new app.Element('section'),bar=new app.Element('header','party-bar'),source=new app.Element('button');bar.append(source);table.append(bar);app.body.append(table);
  await app.copy('link',{source});assert.equal(table.children[1].className,'prisma-invite-feedback');assert.equal(table.children[1].textContent,'Link copiado!');
});

test('fechar fallback da Turma retorna ao menu quando o botão de origem ficou recolhido',async()=>{
  const app=fixture({available:false});app.lobby.hidden=true;const table=new app.Element('section'),menu=new app.Element('details'),summary=new app.Element('summary'),source=new app.Element('button');
  menu.append(summary,source);table.append(menu);app.body.append(table);
  await app.copy('link',{source});app.body.querySelector('dialog').close();assert.equal(app.document.activeElement,summary);
});
