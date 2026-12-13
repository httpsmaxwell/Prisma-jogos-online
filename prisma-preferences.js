/* Preferências locais compartilhadas. Não armazena salas, cartas ou estados de partida. */
(() => {
  const session = new Map();
  const read = key => { try { return localStorage.getItem(key); } catch { return session.get(key) ?? null; } };
  const save = (key, value) => { session.set(key,value); try { localStorage.setItem(key, value); } catch {} };
  try{localStorage.removeItem('prisma_last_game');localStorage.removeItem('prisma_history');}catch{}
  const root = document.documentElement;
  root.classList.remove('prisma-reduce-motion','prisma-high-contrast');
  function init() {
    const segments = location.pathname.split('/').filter(Boolean);
    const page = (segments.at(-1)?.endsWith('.html') ? segments.at(-2) : segments.at(-1)) || 'home';
    const menu = document.querySelector('#screen-home,#s-home,#home,#menu');
    const restoreOptions = !location.hash && (!menu || (!menu.hidden && !menu.classList.contains('hide')));
    const mainNames = ['n1','first-name','local-name','player-name','join-name','invite-name','name','guest-name'];
    const otherNames = ['n2','second-name','name-two'];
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
    // Preferências locais só descrevem configuração pública anterior à partida.
    const inSetup = control => Boolean(control.closest('.prisma-pregame')) && control.id !== 'game-choice';
    const canSaveOptions = control => !location.hash && !control.closest('.hide,[hidden]');
    const attrs = ['data-lvl','data-level','data-rule','data-size'];
    for (const attr of attrs) {
      const controls = [...document.querySelectorAll(`button[${attr}]`)].filter(inSetup);
      const stored = read(`prisma_option_${page}_${attr}`);
      const selected = controls.find(button => button.getAttribute(attr) === stored);
      if (selected && restoreOptions) selected.click();
      for (const button of controls) button.addEventListener('click', () => {
        if (canSaveOptions(button)) save(`prisma_option_${page}_${attr}`,button.getAttribute(attr));
      });
    }
    const inputs = [...document.querySelectorAll('select[id],input[type="radio"][name],input[type="checkbox"][id],input[type="number"][id]')].filter(control => inSetup(control) && (control.id || control.type === 'radio' && control.name));
    const numbers = new Set(['rounds','round-seconds','lock-seconds']);
    for (const input of inputs) {
      if (input.type === 'number' && !numbers.has(input.id)) continue;
      const key = `prisma_control_${page}_${input.name || input.id}`;
      const stored = read(key);
      const validRadio = input.type !== 'radio' || inputs.some(option => option.type === 'radio' && option.name === input.name && option.value === stored);
      if (restoreOptions && stored !== null && validRadio) {
        let applied = true;
        if (input.type === 'radio') input.checked = input.value === stored;
        else if (input.type === 'checkbox') input.checked = stored === '1';
        else if (input.type === 'number') {
          const original = input.value;
          input.value = stored;
          if (!input.value || !Number.isFinite(Number(input.value)) || !input.validity.valid) { input.value = original; applied = false; }
        } else if ([...input.options].some(option => option.value === stored)) input.value = stored;
        else applied = false;
        if (applied) input.dispatchEvent(new Event('change',{bubbles:true}));
      }
      input.addEventListener('change', () => {
        if (!canSaveOptions(input) || input.type === 'radio' && !input.checked) return;
        if (input.type === 'number' && (!input.value || !input.validity.valid)) return;
        save(key,input.type === 'checkbox' ? (input.checked ? '1' : '0') : input.value);
      });
    }
    // As categorias são opções públicas, não as respostas escritas durante o Stop.
    if (page === 'stop') {
      const categories = [...document.querySelectorAll('#category-groups input[type="checkbox"]')].filter(inSetup);
      const key = 'prisma_control_stop_category-ids';
      let stored;
      try { stored = JSON.parse(read(key) || 'null'); } catch {}
      const allowed = new Set(categories.map(input => input.value));
      if (restoreOptions && Array.isArray(stored) && stored.length <= 8 && new Set(stored).size === stored.length && stored.every(id => typeof id === 'string' && allowed.has(id))) {
        // Aplicar em lote antes do change evita ultrapassar oito por estados intermediários.
        for (const input of categories) input.checked = stored.includes(input.value);
        for (const input of categories) input.dispatchEvent(new Event('change',{bubbles:true}));
      }
      for (const input of categories) input.addEventListener('change', () => {
        if (!canSaveOptions(input)) return;
        const selected = categories.filter(option => option.checked).map(option => option.value);
        if (selected.length <= 8) save(key,JSON.stringify(selected));
      });
    }

  }
  if (document.readyState !== 'complete') document.addEventListener('DOMContentLoaded',init,{once:true}); else init();
})();
