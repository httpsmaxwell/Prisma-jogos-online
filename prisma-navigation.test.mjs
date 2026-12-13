import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const source=readFileSync(new URL('./prisma-navigation.js',import.meta.url),'utf8');
function fixture({initial='menu',waiting=false,join=false,hash=''}={}){
 const ids=['menu','setup','lobby','game','place'],events=new Map(),microtasks=[],entries=[],disposed=[],restored=[];
 let position=-1,observer,joining=join,waitingRoom=waiting;
 const fields={name:'Ana',difficulty:'hard',personalizationOpen:true,code:'xadrez-abc1234'};
 const nodes=new Map(ids.map(id=>[id,{hidden:false,classList:{contains:name=>name==='hide'&&id!==current}}]));
 let current=initial;
 const location={pathname:'/xadrez/index.html',search:'',hash};
 function setUrl(url){location.hash=url.includes('#')?'#'+url.split('#')[1]:'';}
 const history={state:null,replaceState(state,_title,url){this.state=state;setUrl(url);if(position<0){entries.push({state,url});position=0;}else entries[position]={state,url};},pushState(state,_title,url){entries.splice(position+1);entries.push({state,url});position++;this.state=state;setUrl(url);},go(delta){const next=position+delta;if(next<0||next>=entries.length)return;position=next;this.state=entries[position].state;setUrl(entries[position].url);events.get('popstate')?.({state:this.state});}};
 const main={addEventListener:(name,fn)=>events.set('main-'+name,fn)};
 const document={readyState:'complete',getElementById:id=>nodes.get(id),querySelector:selector=>selector==='main'?main:null,activeElement:{blur(){}}};
 const context={window:{},document,location,history,crypto:{randomUUID:()=> 'navigation-test'},MutationObserver:class{constructor(fn){observer=fn;}observe(){}},addEventListener:(name,fn)=>events.set(name,fn),queueMicrotask:fn=>microtasks.push(fn)};
 vm.runInNewContext(source,context);
 context.window.PrismaNavigation.register({screens:ids,menu:'menu',fallback:'setup',snapshot:id=>id==='lobby'?{join:joining,waiting:waitingRoom,code:fields.code}:{},dispose:(from,to)=>disposed.push([from.id,to.id]),restore:route=>{restored.push(route.id);current=route.id;if(route.id==='lobby'){joining=Boolean(route.join);waitingRoom=Boolean(route.waiting);fields.code=route.code||fields.code;}}});
 const flush=()=>{while(microtasks.length)microtasks.shift()();};
 return {fields,entries,disposed,restored,history,location,get current(){return current;},get position(){return position;},navigate(id,extra={}){current=id;if('waiting'in extra)waitingRoom=extra.waiting;if('join'in extra)joining=extra.join;observer();flush();},input(){events.get('main-input')?.();flush();},back(){history.go(-1);flush();},forward(){history.go(1);flush();},unrelated(){events.get('popstate')({state:{prismaScreen:{token:'different',index:0,route:{id:'menu'}}}});flush();}};
}

test('Voltar e avançar entre menu e configuração preservam nome, dificuldade e personalização',()=>{
 const f=fixture();f.navigate('setup');f.fields.name='Bia';f.fields.difficulty='mid';f.fields.personalizationOpen=true;f.input();f.back();assert.equal(f.current,'menu');f.forward();assert.equal(f.current,'setup');assert.equal(f.fields.name,'Bia');assert.equal(f.fields.difficulty,'mid');assert.equal(f.fields.personalizationOpen,true);
});
test('entrar na partida substitui a espera e avançar nunca ressuscita partida descartada',()=>{
 const f=fixture();f.navigate('setup');f.navigate('lobby',{waiting:true});const before=f.entries.length;f.navigate('game');assert.equal(f.entries.length,before);f.back();assert.equal(f.current,'setup');f.forward();assert.equal(f.current,'setup');assert.equal(f.restored.includes('game'),false);
});
test('convite inicial mantém rota original e histórico futuro não recria sala de espera',()=>{
 const f=fixture({initial:'lobby',waiting:true,hash:'#xadrez-abc1234'});assert.equal(f.entries.length,2);assert.equal(f.entries[1].url,'/xadrez/index.html#xadrez-abc1234');f.back();assert.equal(f.current,'menu');assert.equal(f.location.hash,'');f.forward();assert.equal(f.current,'setup');assert.equal(f.location.hash,'');
});
test('formulário de entrada manual guarda o rascunho sem criar novas etapas a cada tecla',()=>{
 const f=fixture();f.navigate('lobby',{join:true,waiting:false});const count=f.entries.length;f.fields.code='xadrez-def5678';f.fields.name='Lia';f.input();assert.equal(f.entries.length,count);f.back();f.forward();assert.equal(f.current,'lobby');assert.equal(f.fields.code,'xadrez-def5678');assert.equal(f.fields.name,'Lia');
});
test('rotas de outro histórico não disparam limpeza nem substituição de tela',()=>{
 const f=fixture();f.navigate('setup');const before=f.disposed.length;f.unrelated();assert.equal(f.current,'setup');assert.equal(f.disposed.length,before);
});
