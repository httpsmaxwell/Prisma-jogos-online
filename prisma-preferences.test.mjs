import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const code=readFileSync(new URL('./prisma-preferences.js',import.meta.url),'utf8');
function field(id,{value='',type='text',name='',pref=true,category=false,options=[],min='',max='',maxLength=20}={}){
 const events=new Map(),attrs={};return {id,value,type,name,pref,category,options:options.map(value=>({value})),min,max,maxLength,checked:false,attrs,
 get validity(){const n=Number(this.value);return {valid:type!=='number'||this.value!==''&&Number.isFinite(n)&&(min===''||n>=Number(min))&&(max===''||n<=Number(max))};},
 closest(selector){if(selector==='.hide,[hidden]'&&this.hiddenContext)return {};return selector==='.prisma-pregame'&&pref?{}:selector==='#category-groups'&&category?{}:null;},getAttribute:key=>attrs[key]??null,
 addEventListener(name,fn){const list=events.get(name)||[];list.push(fn);events.set(name,list);},dispatchEvent(event){for(const fn of events.get(event.type)||[])fn(event);},click(){this.dispatchEvent({type:'click'});}};
}
function fixture({page='forca',hash='',hidden=false,fields=[],saved={}}={}){
 const store=new Map(Object.entries(saved)),menu={hidden,classList:{contains:()=>hidden}},location={pathname:'/'+page+'/index.html',hash};
 for(const field of fields)field.hiddenContext=hidden;
 const doc={readyState:'complete',documentElement:{classList:{remove(){}}},getElementById:id=>fields.find(x=>x.id===id),querySelector:()=>menu,
 querySelectorAll(selector){if(selector.startsWith('button['))return [];if(selector==='#category-groups input[type="checkbox"]')return fields.filter(x=>x.category);if(selector==='input[type="radio"]')return fields.filter(x=>x.type==='radio');return fields.filter(x=>x.type==='select-one'||x.type==='radio'||x.type==='checkbox'||selector.includes('number')&&x.type==='number');}};
 vm.runInNewContext(code,{document:doc,location,localStorage:{getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,String(v)),removeItem:k=>store.delete(k)},Event:class{constructor(type){this.type=type;}}});
 return {store,location,change(input){input.dispatchEvent({type:'change'});},input(input){input.dispatchEvent({type:'input'});}};
}
test('preferências não restauram nem guardam seletor da partida',()=>{const edge=field('edge-choice',{type:'select-one',value:'e2',pref:false,options:['e1','e2']});const f=fixture({page:'entre-pontos',fields:[edge],saved:{'prisma_control_entre-pontos_edge-choice':'e1'}});assert.equal(edge.value,'e2');edge.value='e2';f.change(edge);assert.equal(f.store.get('prisma_control_entre-pontos_edge-choice'),'e1');});
test('dificuldade e nomes são preservados no reload sem criar novos padrões',()=>{const level=field('solo-difficulty',{type:'select-one',value:'medium',options:['easy','medium','hard']}),name=field('name',{value:'Ana'}),second=field('name-two',{value:'Beto'});const f=fixture({fields:[level,name,second]});level.value='hard';f.change(level);f.input(name);f.input(second);const nextLevel=field('solo-difficulty',{type:'select-one',value:'medium',options:['easy','medium','hard']}),nextName=field('name'),nextSecond=field('name-two');fixture({fields:[nextLevel,nextName,nextSecond],saved:Object.fromEntries(f.store)});assert.equal(nextLevel.value,'hard');assert.equal(nextName.value,'Ana');assert.equal(nextSecond.value,'Beto');});
test('convite e sala ativa não recebem nem sobrescrevem preferências de configuração',()=>{for(const options of [{hash:'#forca-abc1234'},{hidden:true}]){const level=field('solo-difficulty',{type:'select-one',value:'medium',options:['easy','medium','hard']});const f=fixture({...options,fields:[level],saved:{prisma_control_forca_solo_difficulty:'easy','prisma_control_forca_solo-difficulty':'easy'}});assert.equal(level.value,'medium');level.value='hard';f.change(level);assert.equal(f.store.get('prisma_control_forca_solo-difficulty'),'easy');}});
test('números públicos válidos persistem; valores inválidos não substituem a escolha',()=>{const rounds=field('rounds',{type:'number',value:'3',min:'1',max:'26'});const f=fixture({page:'stop',fields:[rounds]});rounds.value='5';f.change(rounds);assert.equal(f.store.get('prisma_control_stop_rounds'),'5');rounds.value='99';f.change(rounds);assert.equal(f.store.get('prisma_control_stop_rounds'),'5');const next=field('rounds',{type:'number',value:'3',min:'1',max:'26'});fixture({page:'stop',fields:[next],saved:Object.fromEntries(f.store)});assert.equal(next.value,'5');});
test('categorias públicas do Stop restauram seleção sem guardar respostas',()=>{const a=field('',{type:'checkbox',value:'animal',category:true}),b=field('',{type:'checkbox',value:'nome',category:true});a.checked=true;const f=fixture({page:'stop',fields:[a,b]});a.checked=false;b.checked=true;f.change(b);const aa=field('',{type:'checkbox',value:'animal',category:true}),bb=field('',{type:'checkbox',value:'nome',category:true});aa.checked=true;fixture({page:'stop',fields:[aa,bb],saved:Object.fromEntries(f.store)});assert.equal(aa.checked,false);assert.equal(bb.checked,true);assert.deepEqual([...f.store.keys()],['prisma_control_stop_category-ids']);});

test('após criar a sala, atualizações não regravam escolhas; códigos e segredos não persistem',()=>{
 const level=field('solo-difficulty',{type:'select-one',value:'medium',options:['easy','medium','hard']}),room=field('join-code',{value:'forca-abc1234'}),secret=field('secret-word',{value:'SEGREDO'}),game=field('game-choice',{type:'select-one',value:'forca',options:['forca','uno']}),score=field('points',{type:'number',value:'3'});
 const f=fixture({fields:[level,room,secret,game,score]});level.value='easy';f.change(level);f.location.hash='#forca-abc1234';level.value='hard';f.change(level);f.input(room);f.input(secret);f.change(game);f.change(score);assert.deepEqual([...f.store], [['prisma_control_forca_solo-difficulty','easy']]);
});

test('sair de convite e abrir configuração nova permite lembrar novas escolhas',()=>{
 const level=field('solo-difficulty',{type:'select-one',value:'medium',options:['easy','medium','hard']});
 const f=fixture({hash:'#forca-abc1234',fields:[level],saved:{'prisma_control_forca_solo-difficulty':'easy'}});
 assert.equal(level.value,'medium');f.location.hash='';level.value='hard';f.change(level);assert.equal(f.store.get('prisma_control_forca_solo-difficulty'),'hard');
});
