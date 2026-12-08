/* Histórico e último jogo ficam somente neste navegador. */
(() => {
  const games = {'batalha-naval':'Batalha Naval','connect-four':'Connect Four','entre-pontos':'Entre Pontos','jogo-da-memoria':'Jogo da Memória',damas:'Damas',xadrez:'Xadrez',blackjack:'Blackjack (21)','jogo-da-velha':'Jogo da Velha'};
  const outcomes = {win:'Vitória',loss:'Derrota',draw:'Empate',local:'Partida local'};
  let memory = [], fallbackLast = null, historyPersistent = true;
  const game = location.pathname.split('/').filter(Boolean).find(part => games[part]);
  function read() { if(!historyPersistent)return memory;try { const rows=JSON.parse(localStorage.getItem('prisma_history') || '[]'); return Array.isArray(rows) ? rows.filter(row=>row && games[row.game] && outcomes[row.outcome] && typeof row.id === 'string').slice(-200) : []; } catch { return memory; } }
  function write(rows) { memory=rows;try { localStorage.setItem('prisma_history',JSON.stringify(rows)); } catch { historyPersistent=false; } }
  function last() { try { const entry=JSON.parse(localStorage.getItem('prisma_last_game') || 'null');return games[entry?.game] ? entry : null; } catch { return fallbackLast; } }
  function remember() { if(!game)return;fallbackLast={game,at:Date.now()};try {localStorage.setItem('prisma_last_game',JSON.stringify(fallbackLast));}catch{} }
  window.PrismaJournal = {
    remember,
    record(config, duration, known, fallbackId) {
      if (!game || !config.over || config.lost || !outcomes[config.outcome]) return;
      const id=game+':'+(config.historyId || fallbackId);
      const rows=read(); if(rows.some(row=>row.id===id))return;
      rows.push({id,game,outcome:config.outcome,mode:config.mode || (config.online?'online':'local'),result:String(config.result || '').slice(0,180),at:Date.now(),duration:known ? Math.max(0,Math.round(duration/1000)) : null});
      write(rows.slice(-200));
      document.dispatchEvent(new Event('prisma-history-change'));
    },
    entries:read
  };
  function init() {
    const parent=document.querySelector('#screen-home,#s-home,#menu,#home') || document.querySelector('main');
    if(!parent)return;
    const section=document.createElement('details');section.className='pj-history';
    const summary=document.createElement('summary');summary.textContent='Histórico neste aparelho';
    const filter=document.createElement('select');filter.setAttribute('aria-label','Filtrar histórico por jogo');
    for(const [id,name] of [['','Todos os jogos'],...Object.entries(games)]){const option=document.createElement('option');option.value=id;option.textContent=name;filter.append(option);}
    filter.value=game || '';
    const stats=document.createElement('p'),list=document.createElement('ol'),empty=document.createElement('p'),clear=document.createElement('button');
    clear.type='button';clear.className='sec';clear.textContent='Apagar histórico';
    clear.onclick=()=>{if(confirm('Apagar o histórico de partidas deste navegador?')){write([]);render();}};
    function render(){const rows=read().filter(row=>!filter.value || row.game===filter.value);const counts={win:0,loss:0,draw:0,local:0};rows.forEach(row=>counts[row.outcome]++);
      stats.textContent=`${counts.win} vitórias · ${counts.loss} derrotas · ${counts.draw} empates · ${counts.local} partidas locais`;
      list.replaceChildren(...rows.slice(-20).reverse().map(row=>{const li=document.createElement('li');const title=document.createElement('strong');title.textContent=games[row.game]+' · '+outcomes[row.outcome];const detail=document.createElement('span');detail.textContent=new Date(row.at).toLocaleString('pt-BR')+' · '+(row.result || outcomes[row.outcome])+(row.duration===null?'':' · '+Math.floor(row.duration/60)+'min '+row.duration%60+'s');li.append(title,detail);return li;}));
      empty.textContent=rows.length?'Exibindo as 20 partidas mais recentes deste filtro. Até 200 resultados ficam salvos.':'As partidas concluídas aparecerão aqui. Partidas locais registram o resultado sem atribuir vitória ao dono do aparelho.';clear.disabled=!read().length;
    }
    filter.onchange=render;section.addEventListener('toggle',render);document.addEventListener('prisma-history-change',render);
    section.append(summary,filter,stats,list,empty,clear);parent.append(section);render();
    function renderLast(){if(!game){parent.querySelector('.pj-last')?.remove();const entry=last();if(entry){const link=document.createElement('a');link.className='pj-last';link.href='./'+entry.game+'/index.html';link.textContent='Jogar de novo · '+games[entry.game];const grid=document.getElementById('games');if(grid)grid.insertAdjacentElement('beforebegin',link);else parent.prepend(link);}}}
    renderLast();addEventListener('pageshow',()=>{render();renderLast();});
  }
  if(document.readyState!=='complete')document.addEventListener('DOMContentLoaded',init,{once:true});else init();
})();
