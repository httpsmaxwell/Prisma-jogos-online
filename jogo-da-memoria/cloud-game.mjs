  const catalog = entries => entries.map(([icon,name]) => ({icon,name}));
  const themes = {
    animals: {name:'Animais', cards:catalog([
      ['🐶','Cachorro'],['🐱','Gato'],['🦊','Raposa'],['🐼','Panda'],['🦁','Leão'],['🐯','Tigre'],
      ['🐸','Sapo'],['🐢','Tartaruga'],['🐙','Polvo'],['🦋','Borboleta'],['🐝','Abelha'],['🐠','Peixe'],
      ['🐬','Golfinho'],['🐳','Baleia'],['🐧','Pinguim'],['🦉','Coruja'],['🐰','Coelho'],['🦄','Unicórnio']
    ])},
    food: {name:'Comidas', cards:catalog([
      ['🍉','Melancia'],['🍍','Abacaxi'],['🍒','Cereja'],['🍇','Uva'],['🍎','Maçã'],['🍌','Banana'],
      ['🍊','Laranja'],['🍋','Limão'],['🍓','Morango'],['🍑','Pêssego'],['🍐','Pera'],['🥥','Coco'],
      ['🥑','Abacate'],['🥕','Cenoura'],['🌽','Milho'],['🍕','Pizza'],['🍔','Hambúrguer'],['🍩','Rosquinha']
    ])},
    objects: {name:'Objetos', cards:catalog([
      ['🚀','Foguete'],['🎸','Guitarra'],['⚽','Bola'],['🎁','Presente'],['🚲','Bicicleta'],['📷','Câmera'],
      ['⏰','Despertador'],['🔑','Chave'],['📚','Livros'],['✏️','Lápis'],['💡','Lâmpada'],['☂️','Guarda-chuva'],
      ['🎈','Balão'],['🎧','Fones'],['✂️','Tesoura'],['🔨','Martelo'],['🧭','Bússola'],['⚓','Âncora']
    ])}
  };

function deal(d){const cards=themes[d.theme].cards.slice(0,d.size*d.size/2);const deck=[...cards,...cards].map(c=>({...c,key:c.name,rev:false,by:0,seen:false}));for(let i=deck.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[deck[i],deck[j]]=[deck[j],deck[i]];}d.g={theme:d.theme,roundKey:crypto.randomUUID(),cards:deck,flipped:[],turn:d.starter,locked:false,over:false,draw:false,winner:0,lastMsg:''};d.unlockAt=0;}
export const memoryAdapter={
 game:'jogo-da-memoria',prefix:'memoria',fields:{pick:['i'],rematch:[]},
 create(config){return {size:config?.size===6?6:4,rule:config?.rule==='risk'?'risk':'classic',theme:Object.hasOwn(themes,config?.theme)?config.theme:'animals',starter:1,scores:[0,0],g:null,unlockAt:0};},
 join(s){s.phase='game';deal(s.data);},
 tick(s,time){const d=s.data,g=d.g;if(!g?.locked||time<d.unlockAt)return false;for(const i of g.flipped){g.cards[i].rev=false;g.cards[i].seen=true;}g.flipped=[];g.locked=false;g.turn=3-g.turn;g.lastMsg='';d.unlockAt=0;return true;},
 command(s,seat,c,time){const d=s.data,g=d.g;if(c.type==='rematch'){d.starter=3-d.starter;deal(d);return;}if(!g||g.over||g.locked||g.turn!==seat+1)throw Error('Aguarde sua vez de jogar.');if(!Number.isInteger(c.i)||c.i<0||c.i>=g.cards.length)throw Error('Carta inválida.');const x=g.cards[c.i];if(x.rev||x.by)throw Error('Esta carta já está aberta.');x.rev=true;g.flipped.push(c.i);if(g.flipped.length===1)return;const [A,B]=g.flipped.map(i=>g.cards[i]);if(A.key===B.key){A.by=B.by=g.turn;d.scores[g.turn-1]++;g.flipped=[];g.lastMsg=s.players[g.turn-1].name+' formou o par de '+A.name+'!';if(g.cards.every(x=>x.by)){g.over=true;g.draw=d.scores[0]===d.scores[1];g.winner=d.scores[0]>d.scores[1]?1:d.scores[1]>d.scores[0]?2:0;}}else{g.locked=true;d.unlockAt=time+1800;let extra='';if(d.rule==='risk'&&(A.seen||B.seen)){d.scores[2-g.turn]++;extra=' Bônus de +1 para '+s.players[2-g.turn].name+' por erro em carta vista!';}g.lastMsg='Não combinou ('+A.name+' e '+B.name+').'+extra;}},
 over:s=>Boolean(s.data.g?.over),round:s=>s.data.g?.roundKey,
 view(s){const d=s.data;return {g:d.g?{...d.g,cards:d.g.cards.map(c=>({...c,key:c.rev||c.by?c.key:null,icon:c.rev||c.by?c.icon:null,name:c.rev||c.by?c.name:null}))}:null,sc:d.scores,names:s.players.map(p=>p.name),size:d.size,rule:d.rule,theme:d.theme};}
};
