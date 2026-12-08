/* Preferências locais compartilhadas. Não armazena salas, cartas ou estados de partida. */
(() => {
  const session = new Map();
  const read = key => { try { return localStorage.getItem(key); } catch { return session.get(key) ?? null; } };
  const save = (key, value) => { session.set(key,value); try { localStorage.setItem(key, value); } catch {} };
  const root = document.documentElement;
  function apply() {
    root.classList.toggle('prisma-reduce-motion', read('prisma_reduce_motion') === '1');
    root.classList.toggle('prisma-high-contrast', read('prisma_high_contrast') === '1');
  }
  apply();
  function init() {
    const segments = location.pathname.split('/').filter(Boolean);
    const page = (segments.at(-1)?.endsWith('.html') ? segments.at(-2) : segments.at(-1)) || 'home';
    const menu = document.querySelector('#screen-home,#s-home,#home,#menu');
    const restoreOptions = !location.hash && (!menu || (!menu.hidden && !menu.classList.contains('hide')));
    const mainNames = ['n1','first-name','local-name','player-name','join-name','invite-name'];
    const otherNames = ['n2','second-name'];
    const first = read('prisma_player_name');
    const second = read('prisma_second_name');
    for (const id of [...mainNames, ...otherNames]) {
      const input = document.getElementById(id);
      if (!input) continue;
      const stored = otherNames.includes(id) ? second : first;
      if (stored && (restoreOptions || !input.value)) input.value = stored.slice(0,input.maxLength > 0 ? input.maxLength : 40);
      input.autocomplete = 'nickname';
      input.addEventListener('input', () => {
        const key = otherNames.includes(id) ? 'prisma_second_name' : 'prisma_player_name';
        save(key,input.value.trim());
        for (const siblingId of otherNames.includes(id) ? otherNames : mainNames) {
          const sibling = document.getElementById(siblingId);
          if (sibling && sibling !== input) sibling.value = input.value.slice(0,sibling.maxLength > 0 ? sibling.maxLength : 40);
        }
      });
    }
    // Apenas controles de configuração; modos de jogo e ações nunca são disparados.
    const attrs = ['data-lvl','data-level','data-rule','data-size'];
    for (const attr of attrs) {
      const controls = [...document.querySelectorAll(`button[${attr}]`)];
      const stored = read(`prisma_option_${page}_${attr}`);
      const selected = controls.find(button => button.getAttribute(attr) === stored);
      if (selected && restoreOptions) selected.click();
      for (const button of controls) button.addEventListener('click', () => save(`prisma_option_${page}_${attr}`,button.getAttribute(attr)));
    }
    for (const input of document.querySelectorAll('select[id],input[type="radio"][name],input[type="checkbox"][id]')) {
      const key = `prisma_control_${page}_${input.name || input.id}`;
      const stored = read(key);
      const validRadio = input.type !== 'radio' || [...document.querySelectorAll('input[type="radio"]')].some(option => option.name === input.name && option.value === stored);
      if (restoreOptions && stored !== null && validRadio) {
        if (input.type === 'radio') input.checked = input.value === stored;
        else if (input.type === 'checkbox') input.checked = stored === '1';
        else if ([...input.options].some(option => option.value === stored)) input.value = stored;
        input.dispatchEvent(new Event('change',{bubbles:true}));
      }
      input.addEventListener('change', () => { if (input.type !== 'radio' || input.checked) save(key,input.type === 'checkbox' ? (input.checked ? '1' : '0') : input.value); });
    }
    const panel = document.createElement('details');
    panel.className = 'prisma-preferences';
    panel.innerHTML = '<summary>Acessibilidade</summary><label><input type="checkbox" data-pref="prisma_reduce_motion"> Reduzir animações</label><label><input type="checkbox" data-pref="prisma_high_contrast"> Alto contraste</label><p>Suas escolhas ficam salvas neste aparelho.</p>';
    const parent = menu || document.querySelector('main');
    parent?.append(panel);
    for (const input of panel.querySelectorAll('input')) {
      input.checked = read(input.dataset.pref) === '1';
      input.onchange = () => { save(input.dataset.pref,input.checked ? '1' : '0'); apply(); };
    }
    addEventListener('storage',apply);
  }
  if (document.readyState !== 'complete') document.addEventListener('DOMContentLoaded',init,{once:true}); else init();
})();
