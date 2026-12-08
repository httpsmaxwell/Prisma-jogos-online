/* Local challenges and memory card themes. No network or hidden-card state is stored here. */
(() => {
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
  const theme = key => Object.hasOwn(themes,key) ? key : 'animals';
  function connectPosition() {
    const board = Array.from({length:6}, () => Array(7).fill(0));
    board[5] = [2,2,2,0,0,1,1];
    return board;
  }
  function memoryOutcome(pairs, attempts, allDone = false) {
    if (pairs >= 5) return 'won';
    if (attempts >= 12 || allDone) return 'lost';
    return null;
  }
  window.PrismaChallenges = {themes,theme,connectPosition,memoryOutcome};
})();
