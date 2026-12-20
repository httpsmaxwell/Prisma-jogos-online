export function mountPresentation(main, onChange) {
  const viewport = document.querySelector('meta[name="viewport"]');
  const initialViewport = viewport.content;
  const prompt = document.getElementById('rotate');
  const title = prompt.querySelector('h2');
  const hint = prompt.querySelector('p');
  const button = document.getElementById('enter-fullscreen');
  let host = window;
  try {
    if (window.parent.location.origin === location.origin) host = window.parent;
  } catch {}
  const touch = host.matchMedia('(any-pointer: coarse)');
  const standalone = host.matchMedia('(display-mode: standalone), (display-mode: fullscreen)');
  const supportsFullscreen = () => document.fullscreenEnabled && Boolean(document.documentElement.requestFullscreen);
  let active = false, blocked = false, phone = false, pending = false, failed = false;

  function update() {
    phone = touch.matches && Math.min(host.innerWidth,host.innerHeight) <= 700;
    const portrait = phone && host.innerHeight > host.innerWidth;
    const fullscreen = document.fullscreenElement || standalone.matches || host.navigator.standalone;
    const needsFullscreen = phone && !fullscreen;
    blocked = active && (portrait || needsFullscreen);
    main.toggleAttribute('data-arena-blocked',blocked);
    main.toggleAttribute('data-phone-game',active && phone);
    const content = active && phone ? initialViewport + ',maximum-scale=1,user-scalable=no' : initialViewport;
    if (viewport.content !== content) viewport.content = content;

    title.textContent = portrait ? 'Vire o celular para jogar' : 'Entre em tela cheia';
    hint.textContent = portrait ? 'Deite o celular e desative o bloqueio de rotação se a imagem continuar em pé.'
      : !supportsFullscreen() ? 'Adicione o Prisma à Tela de Início e abra o app por lá para jogar em tela cheia.'
      : failed ? 'O navegador não abriu a tela cheia. Toque para tentar novamente.'
      : 'Abra a mesa em tela cheia para começar.';
    button.hidden = portrait || !needsFullscreen || !supportsFullscreen();
    button.disabled = pending;
    onChange();
  }

  async function enterFullscreen() {
    if (!active || !phone || !supportsFullscreen() || document.fullscreenElement ||
        standalone.matches || host.navigator.standalone || pending) return;
    pending = true;
    failed = false;
    try {
      await document.documentElement.requestFullscreen();
      if (!active && document.fullscreenElement === document.documentElement) await document.exitFullscreen();
    } catch {
      failed = true;
    } finally {
      pending = false;
      update();
    }
  }

  button.onclick = enterFullscreen;
  host.addEventListener('resize',update);
  host.visualViewport?.addEventListener('resize',update);
  host.screen.orientation?.addEventListener('change',update);
  document.addEventListener('fullscreenchange',update);
  standalone.addEventListener('change',update);
  touch.addEventListener('change',update);
  for (const type of ['gesturestart','gesturechange','touchstart','touchmove']) {
    document.addEventListener(type,event=>{
      if (active && phone && (event.type.startsWith('gesture') || event.touches?.length > 1)) {
        event.preventDefault();
      }
    },{passive:false});
  }
  return {
    blocked:() => blocked,
    setActive(value) {
      active = value;
      if (!active) {
        failed = false;
        if (phone && document.fullscreenElement === document.documentElement) document.exitFullscreen().catch(()=>{});
      }
      update();
    },
    enterFullscreen,
  };
}
