import {getPartyGame} from './catalog.mjs';

const validParty=code=>/^turma-[a-z0-9]{7}$/.test(code||'');
export function preparePartyGame(view,identity,storage=globalThis.localStorage){
  const current=view?.current,game=getPartyGame(current?.game);
  if(!game||!validParty(view.code)||!identity?.id||!current.participants?.includes(identity.id)||!new RegExp('^'+game.prefix+'-[a-z0-9]{7}$').test(current.code||''))return null;
  const self=view.players?.find(player=>player.id===identity.id&&!player.left);if(!self)return null;
  const key=game.storageKeyPrefix+current.code;
  const saved={provider:'supabase',code:current.code,name:self.name,identity:{id:identity.id},leaderId:current.leaderId,guest:true,savedAt:Date.now(),partyCode:view.code};
  // Somente uma participação confirmada pelo coordenador pode preparar a retomada.
  storage.setItem(key,JSON.stringify(saved));storage.setItem(game.storageKeyPrefix+'last',current.code);
  storage.setItem('prisma_party_parent_'+current.code,view.code);
  return {src:'../'+game.path+'?turma='+view.code+'#'+current.code,key,saved};
}

export function bindPartyFrame(frame,{code,onReturn=()=>{},onExit=onReturn,onInteract=()=>{}}={}){
  if(!validParty(code))return ()=>{};
  let dispose=()=>{},closed=false;
  function loaded(){
    dispose();if(closed)return;
    const win=frame.contentWindow,doc=frame.contentDocument;if(!win||!doc)return;
    const invitation=new URL('./index.html#'+code,location.href).href;
    const home=new URL('../index.html',location.href);
    const isExit=target=>target.dataset?.partyExit==='true'||target.matches?.('.leave,.leave-room,#leave-result,#leave-game,#exit-game,#exit-btn')||/^←?\s*Sair(?: da (?:partida|mesa|sala|turma))?$/i.test(target.textContent?.trim()||'');
    const isHome=target=>{if(target.tagName?.toLowerCase()!=='a')return false;try{const url=new URL(target.href,location.href);return url.origin===home.origin&&url.pathname===home.pathname;}catch{return false;}};
    function syncActions(){
      for(const target of doc.querySelectorAll('a[href],button')){
        if(target.tagName?.toLowerCase()==='button'&&isExit(target)){target.dataset.partyExit='true';if(target.textContent!=='Sair da turma')target.textContent='Sair da turma';target.setAttribute('aria-label','Sair da turma');}
        else if(isHome(target)&&target.textContent!=='Escolher outro jogo')target.textContent='Escolher outro jogo';
      }
    }
    // O convite público sempre aponta para a turma, inclusive dentro do jogo.
    const copy=()=>navigator.clipboard.writeText(invitation);
    const capture=event=>{
      const target=event.target?.closest?.('#copy-link,#share-link,#copy-code,a,button');if(!target)return;
      if(target.matches('#copy-link,#share-link,#copy-code')){
        event.preventDefault();event.stopImmediatePropagation();
        if(target.id==='share-link'&&navigator.share)void navigator.share({title:'Sala da turma · Prisma',text:'Vamos jogar juntos no Prisma?',url:invitation}).catch(error=>{if(error.name!=='AbortError')void copy().catch(()=>{});});
        else void copy().catch(()=>{});return;
      }
      if(target.tagName?.toLowerCase()==='button'&&isExit(target)){event.preventDefault();event.stopImmediatePropagation();onExit();return;}
      if(isHome(target)){event.preventDefault();event.stopImmediatePropagation();onReturn();}
    };
    const style=doc.createElement('style');style.textContent=`
      body{display:block!important;min-height:0!important;margin:0!important;padding:0!important}
      main,main.playing{margin:0 auto!important;padding-top:0!important}
      .pp-party,.prisma-invite-actions,#copy-link,#share-link,#copy-code,.pq-trigger,
      .prisma-display-controls:not(:has(.prisma-sound-control)),
      .theme-toggle,.prisma-theme-control,#theme-btn,#theme-top-btn,#leave-lobby,#leave-game,
      #exit-game,#exit-btn,#lobby-back,#cancel-lobby,
      #game .game-top .leave,#game .game-top .leave-room,#game .nav-row>.back-menu,
      #lobby.prisma-lobby>.nav-row,main>footer,main>.foot{display:none!important}
      #lobby.prisma-lobby{padding:12px 0!important;border:0!important;border-radius:0!important;background:transparent!important}
      #game .game-top{justify-content:center;margin:0 0 12px}
      /* O iframe segue a altura do conteúdo. Dimensione o tabuleiro pela largura disponível. */
      main[data-game="ludo"] .arena{--board-size:580px}
    `;doc.head.append(style);
    // A captura na janela antecede confirmações internas dos jogos: só o
    // coordenador pode explicar e encerrar a participação na turma.
    syncActions();win.addEventListener('click',capture,true);
    doc.addEventListener('pointerdown',onInteract,true);
    const isSinuca=doc.querySelector('main')?.dataset?.game==='sinuca';
    let scheduled=0,sinucaHeight;
    function resize(){
      scheduled=0;syncActions();
      const main=doc.querySelector('main');if(!main)return;
      if(isSinuca){
        // A mesa se ajusta ao espaço disponível na Turma e não à altura do próprio iframe.
        const stage=frame.closest('#table');
        const toolbar=stage?frame.getBoundingClientRect().top-stage.getBoundingClientRect().top:0;
        const available=Math.max(200,Math.floor(window.innerHeight-toolbar-24));
        if(available!==sinucaHeight){
          sinucaHeight=available;main.style.setProperty('--sinuca-viewport',available+'px');
        }
      }
      const css=win.getComputedStyle(doc.body);
      const height=Math.max(240,Math.ceil(main.getBoundingClientRect().height+parseFloat(css.paddingTop||0)+parseFloat(css.paddingBottom||0)+(isSinuca?0:16)));
      if(frame.height!==String(height))frame.height=String(height);
    }
    function schedule(){if(!scheduled)scheduled=requestAnimationFrame(resize);}
    const observer=new MutationObserver(schedule);observer.observe(doc.body,{childList:true,subtree:true,attributes:true,attributeFilter:['class','hidden','open']});
    const sizes=typeof ResizeObserver==='function'?new ResizeObserver(schedule):null;sizes?.observe(doc.querySelector('main')||doc.body);
    if(isSinuca)window.addEventListener('resize',schedule);
    schedule();
    dispose=()=>{observer.disconnect();sizes?.disconnect();if(scheduled)cancelAnimationFrame(scheduled);if(isSinuca)window.removeEventListener('resize',schedule);win.removeEventListener('click',capture,true);doc.removeEventListener('pointerdown',onInteract,true);style.remove();};
  }
  frame.addEventListener('load',loaded);
  return ()=>{closed=true;frame.removeEventListener('load',loaded);dispose();};
}
