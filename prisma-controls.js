/* Controles comuns: preserva os motores de áudio existentes e não cria sons. */
(() => {
  if (window.PrismaControls) return;
  const keys = ['prisma_home_sound','pontinhos_sound','bn_sound','quatro_sound','memoria_sound','damas_sound','xadrez_sound','blackjack_sound','velha_sound','prisma_uno_sound'];
  const segments = location.pathname.split('/').filter(Boolean);
  const page = (segments.at(-1)?.endsWith('.html') ? segments.at(-2) : segments.at(-1)) || 'home';
  const legacy = {home:'prisma_home_sound','entre-pontos':'pontinhos_sound','batalha-naval':'bn_sound','connect-four':'quatro_sound','jogo-da-memoria':'memoria_sound',damas:'damas_sound',xadrez:'xadrez_sound',blackjack:'blackjack_sound','jogo-da-velha':'velha_sound',uno:'prisma_uno_sound'};
  let storedSound = null;
  const read = key => {try{return localStorage.getItem(key);}catch{return null;}};
  function saveSound(enabled) {
    storedSound = enabled ? '1' : '0';
    try {for (const key of ['prisma_sound',...keys]) localStorage.setItem(key,storedSound);} catch {}
  }
  const initial = read('prisma_sound') ?? read(legacy[page]);
  if (initial !== null) saveSound(initial !== '0');
  const script = document.currentScript;
  if (script?.src) {
    const sheet = document.createElement('link');sheet.rel='stylesheet';sheet.href=new URL('./prisma-controls.css',script.src).href;document.head.append(sheet);
  }
  const api = window.PrismaControls = {saveSound};
  function watchFormControls() {
    document.addEventListener('invalid', event => {
      const field = event.target;
      if (field.matches?.('input,select,textarea') && field.closest('.prisma-pregame')) field.setAttribute('aria-invalid','true');
      let panel = field.closest?.('details.prisma-settings-details');
      while (panel) { panel.open = true; panel = panel.parentElement?.closest('details.prisma-settings-details'); }
    }, true);
    document.addEventListener('input', event => {
      const field = event.target;
      if (field.closest?.('.prisma-pregame') && field.getAttribute?.('aria-invalid') === 'true' && field.validity?.valid) field.removeAttribute('aria-invalid');
    }, true);
    for (const panel of document.querySelectorAll('.prisma-pregame')) {
      const choices = panel.querySelectorAll?.('.seg button,.seg-lvl button,.difficulty button,.seg2 button') || [];
      for (const button of choices) {
        const sync = () => button.setAttribute('aria-pressed',String(button.classList.contains('active')));
        sync();new MutationObserver(sync).observe(button,{attributes:true,attributeFilter:['class']});
      }
    }
  }
  function init() {
    watchFormControls();
    const source = document.querySelector('#sound,#sound-btn,#snd-btn,button.sound');
    const originals = [...document.querySelectorAll('.theme-toggle,#theme-btn,#theme-top-btn')];
    const destinations = new Set();
    for (const panel of document.querySelectorAll('.prisma-pregame')) {
      const nav = panel.querySelector('.nav-row');if(nav) destinations.add(nav);
    }
    for (const control of [...originals,...(source?[source]:[])]) {
      const nav = control.closest('.nav-row,.game-top,.top,.party-bar,.bar');
      if(nav)destinations.add(nav);
      control.classList.add('prisma-native-control');
    }
    const soundButtons=[],themeButtons=[];
    const dark = () => (document.documentElement.dataset.theme || (matchMedia('(prefers-color-scheme:dark)').matches?'dark':'light')) === 'dark';
    const soundOn = () => source ? !source.textContent.includes('🔇') : false;
    function paint() {
      for(const button of soundButtons) {
        const on=soundOn();button.dataset.enabled=String(on);button.setAttribute('aria-pressed',String(on));
        button.setAttribute('aria-label',(on?'Desativar':'Ativar')+(page==='home'?' som da roleta':' som do jogo'));
        button.title=page==='home'?'Som da roleta':'Som do jogo';
      }
      for(const button of themeButtons) {
        button.dataset.dark=String(dark());button.setAttribute('aria-label',dark()?'Ativar tema claro':'Ativar tema escuro');
        button.title=dark()?'Tema claro':'Tema escuro';
      }
      const meta=document.querySelector('meta[name="theme-color"]');if(meta)meta.content=dark()?'#181817':'#faf8f3';
    }
    function toggleTheme() {
      const next=dark()?'light':'dark';document.documentElement.dataset.theme=next;
      try{localStorage.setItem('prisma_theme',next);}catch{}paint();
    }
    for(const nav of destinations) {
      if(nav.querySelector('.prisma-display-controls'))continue;
      const group=document.createElement('div');group.className='prisma-display-controls';
      if(source) {
        const button=document.createElement('button');button.type='button';button.className='sec prisma-sound-control';
        button.onclick=()=>{source.click();saveSound(soundOn());paint();};soundButtons.push(button);group.append(button);
      }
      const button=document.createElement('button');button.type='button';button.className='sec prisma-theme-control';
      button.onclick=toggleTheme;themeButtons.push(button);group.append(button);nav.append(group);
    }
    if(source) {
      const sync=()=>{if(storedSound!==null&&storedSound!==(soundOn()?'1':'0'))saveSound(soundOn());paint();};
      new MutationObserver(sync).observe(source,{childList:true,subtree:true,characterData:true});
    }
    new MutationObserver(paint).observe(document.documentElement,{attributes:true,attributeFilter:['data-theme']});
    matchMedia('(prefers-color-scheme:dark)').addEventListener('change',paint);
    addEventListener('storage',event=>{
      if(event.key==='prisma_sound'&&source&&event.newValue!==null){storedSound=event.newValue;if(soundOn()!==(event.newValue!=='0'))source.click();paint();}
      if(event.key==='prisma_theme'&&['light','dark'].includes(event.newValue)){document.documentElement.dataset.theme=event.newValue;paint();}
    });
    addEventListener('pageshow',()=>{
      const value=read('prisma_sound');if(value!==null&&source&&soundOn()!==(value!=='0'))source.click();
      const theme=read('prisma_theme');if(['light','dark'].includes(theme))document.documentElement.dataset.theme=theme;paint();
    });
    paint();api.refresh=paint;
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});else init();
})();
