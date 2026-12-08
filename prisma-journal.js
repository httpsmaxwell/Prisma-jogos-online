/* Apenas o atalho para o último jogo. Não coleta histórico de resultados. */
(() => {
  const games={'batalha-naval':'Batalha Naval','connect-four':'Connect Four','entre-pontos':'Entre Pontos','jogo-da-memoria':'Jogo da Memória',damas:'Damas',xadrez:'Xadrez',blackjack:'Blackjack (21)','jogo-da-velha':'Jogo da Velha'};
  const game=location.pathname.split('/').filter(Boolean).find(part=>Object.hasOwn(games,part));
  let fallback=null;
  function last(){try{const entry=JSON.parse(localStorage.getItem('prisma_last_game')||'null');return Object.hasOwn(games,entry?.game)?entry:null;}catch{return fallback;}}
  function remember(){if(!game)return;fallback={game,at:Date.now()};try{localStorage.setItem('prisma_last_game',JSON.stringify(fallback));}catch{}}
  // Remoção solicitada do histórico já salvo neste aparelho.
  try{localStorage.removeItem('prisma_history');}catch{}
  window.PrismaJournal={remember};
  function render(){if(game)return;const parent=document.querySelector('main');if(!parent)return;parent.querySelector('.pj-last')?.remove();const entry=last();if(!entry)return;const link=document.createElement('a');link.className='pj-last';link.href='./'+entry.game+'/index.html';link.textContent='Jogar de novo · '+games[entry.game];const grid=document.getElementById('games');if(grid)grid.insertAdjacentElement('beforebegin',link);else parent.prepend(link);}
  if(document.readyState!=='complete')document.addEventListener('DOMContentLoaded',render,{once:true});else render();
  addEventListener('pageshow',render);
})();
