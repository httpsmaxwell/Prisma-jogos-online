const compact = matchMedia('(max-height: 900px)');
const byId = id => document.getElementById(id);
const visible = (...elements) => elements.some(element => !element.hidden);
const all = (...ids) => ids.map(byId);

function pane(id, label, elements, available = () => true) {
  const view = document.createElement('div');
  view.className = 'arco-stage-pane';
  view.dataset.stage = id;
  elements[0].before(view);
  view.append(...elements);
  return {view, label, available};
}

function button(label) {
  const element = document.createElement('button');
  element.type = 'button';
  element.className = 'sec';
  element.textContent = label;
  return element;
}

function mountSteps(root, pages, watched, {form, details, onActivate} = {}) {
  const navigation = document.createElement('nav');
  navigation.className = 'arco-stage-nav';
  navigation.setAttribute('aria-label', form ? 'Etapas da configuração' : 'Telas da sala');
  const previous = button('← Anterior');
  const next = button('Avançar →');
  const select = document.createElement('select');
  select.setAttribute('aria-label', form ? 'Etapa atual' : 'Tela da sala');
  navigation.append(previous, select, next);
  if (form) form.querySelector('.setup-submit').prepend(navigation);
  else root.append(navigation);

  let current;
  let active = [];
  let rememberedDetails = [];

  function refresh() {
    const enabled = compact.matches && !root.hidden;
    const wasEnabled = root.classList.contains('arco-compact-steps');
    root.classList.toggle('arco-compact-steps', enabled);
    if (enabled !== wasEnabled) {
      if (enabled) {
        rememberedDetails = details?.map(entry => entry.open) ?? [];
      } else {
        details?.forEach((entry, i) => { entry.open = rememberedDetails[i]; });
      }
    }
    if (root.hidden) current = undefined;
    if (!enabled) return;
    details?.forEach(entry => { if (!entry.open) entry.open = true; });
    const available = pages.filter(page => page.available());
    if (available.length !== active.length || available.some((page, index) => page !== active[index])) {
      active = available;
      select.replaceChildren(...active.map(({label}, i) => new Option(label, i)));
    }
    if (!active.includes(current)) current = active[0];
    for (const page of pages) page.view.toggleAttribute('data-current', page === current);
    const index = active.indexOf(current);
    select.value = String(index);
    previous.disabled = index <= 0;
    next.hidden = index === active.length - 1;
    navigation.hidden = active.length < 2;
    onActivate?.(current?.view);
  }

  function move(index) {
    if (!active[index]) return;
    if (form && index > active.indexOf(current)) {
      const invalid = Array.from(form.elements).find(input => input.willValidate && !input.validity.valid
        && !input.closest('[hidden]') && active.indexOf(active.find(page => page.view.contains(input))) < index);
      if (invalid) {
        invalid.reportValidity();
        return;
      }
    }
    current = active[index];
    refresh();
    select.focus({preventScroll: true});
  }

  previous.onclick = () => move(active.indexOf(current) - 1);
  next.onclick = () => move(active.indexOf(current) + 1);
  select.onchange = () => {
    const index = Number(select.value);
    select.value = String(active.indexOf(current));
    move(index);
  };
  function revealField(input) {
    if (!root.classList.contains('arco-compact-steps')) return;
    const page = active.find(entry => entry.view.contains(input));
    if (!page || page === current) return;
    current = page;
    refresh();
  }
  form?.addEventListener('invalid', event => revealField(event.target), true);
  form?.addEventListener('arco:show-field', event => revealField(event.detail));
  const observer = new MutationObserver(refresh);
  for (const target of [root, ...watched]) observer.observe(target, {attributeFilter: ['hidden']});
  for (const target of details ?? []) observer.observe(target, {attributeFilter: ['hidden', 'open']});
  compact.addEventListener('change', refresh);
  refresh();
}

function setupSteps() {
  const root = byId('setup');
  const form = byId('room-form');
  const settings = byId('setup-settings');
  const identity = all('code-field', 'name-wrap', 'setup-mode-wrap', 'difficulty-wrap');
  const mission = all('setup-mission-wrap');
  const kit = all('setup-kit-wrap');
  const opponent = all('setup-opponent-wrap');
  const map = all('setup-map-wrap');
  const rules = [settings.querySelector('label[for="setup-rule"]'), ...all('setup-rule', 'setup-rule-detail')];
  const advanced = [settings.querySelector('label:has(#setup-classic-aim)'), ...all('setup-friendly-fire-wrap', 'setup-item-combos-wrap')];
  mountSteps(root, [
    pane('identity', 'Dados da partida', identity, () => visible(...identity)),
    pane('mission', 'Missão', mission, () => visible(...mission)),
    pane('kit', 'Sua escolha', kit, () => visible(...kit)),
    pane('opponent', 'Jogador 2', opponent, () => visible(...opponent)),
    pane('map', 'Mapa', map, () => visible(settings) && visible(...map)),
    pane('rules', 'Regra', rules, () => visible(settings)),
    pane('advanced', 'Opções avançadas', advanced, () => visible(settings)),
  ], [...identity, ...mission, ...kit, ...opponent, ...map, settings], {form, details: [settings]});
}

function lobbySteps() {
  const root = byId('lobby');
  const support = byId('lobby-support');
  const items = byId('lobby-items');
  const labels = Array.from(items.querySelectorAll('label'));
  const room = [root.querySelector('.prisma-invite-actions'), byId('copy-code'), root.querySelector('.prisma-invite-feedback')];
  const roster = byId('roster');
  const briefing = all('lobby-match-summary', 'lobby-mission-objective');
  const loadout = all('lobby-choices');
  const specialization = [root.querySelector('label[for="lobby-specialization"]'), ...all('lobby-specialization', 'lobby-specialization-detail')];
  const count = byId('lobby-support-count');
  const itemTotal = document.createElement('span');
  itemTotal.className = 'arco-support-total';
  const updateTotal = () => { itemTotal.textContent = count.textContent; };
  byId('lobby-support-help').append(itemTotal);
  new MutationObserver(updateTotal).observe(count, {childList: true});
  updateTotal();
  const itemPages = [];
  for (let start = 0; start < labels.length; start += 3) {
    itemPages.push(pane('support', 'Apoios ' + (itemPages.length + 1), labels.slice(start, start + 3), () => visible(support)));
  }
  const pages = [
    pane('invite', 'Convite', room),
    pane('players', 'Participantes', [roster]),
    pane('briefing', 'Dados da partida', briefing, () => visible(...briefing)),
    pane('equipment', 'Equipamento', loadout),
    pane('specialization', 'Especialização', specialization),
    ...itemPages,
    pane('ready', 'Confirmação', [byId('lobby-submit')]),
  ];
  mountSteps(root, pages, [support, ...briefing], {
    details: [support],
    onActivate(view) {
      const stage = view?.dataset.stage;
      root.dataset.lobbyStage = stage || '';
    },
  });
}

setupSteps();
lobbySteps();
