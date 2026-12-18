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

function watchVisibility(elements, refresh) {
  const observer = new MutationObserver(refresh);
  for (const element of elements) observer.observe(element, {attributeFilter: ['hidden']});
}

function setupSteps() {
  const root = byId('setup');
  root.classList.add('arco-setup-steps');
  const form = byId('room-form');
  const heading = byId('setup-stage-title');
  const back = byId('setup-back');
  const advance = byId('setup-advance');
  const submit = byId('room-submit');
  const customize = byId('setup-customize');
  const settings = byId('setup-settings');
  const identity = all('code-field', 'name-wrap', 'setup-mode-wrap', 'difficulty-wrap');
  const mission = all('setup-mission-wrap');
  const kit = all('setup-kit-wrap');
  const opponent = all('setup-opponent-wrap');
  const map = all('setup-map-wrap');
  const rules = [settings.querySelector('label[for="setup-rule"]'), ...all('setup-rule', 'setup-rule-detail')];
  const advanced = [settings.querySelector('label:has(#setup-classic-aim)'), ...all('setup-friendly-fire-wrap', 'setup-item-combos-wrap')];
  const mainPages = [
    pane('identity', 'Dados da partida', identity, () => visible(...identity)),
    pane('mission', 'Missão', mission, () => visible(...mission)),
    pane('kit', 'Sua escolha', kit, () => visible(...kit)),
    pane('opponent', 'Jogador 2', opponent, () => visible(...opponent)),
  ];
  const optionalPages = [
    pane('map', 'Mapa', map, () => visible(...map)),
    pane('rules', 'Regra', rules),
    pane('advanced', 'Opções avançadas', advanced),
  ];
  const groups = [...mainPages, ...optionalPages];
  let current;
  let returnTo;
  let active = [];
  let final = false;

  function refresh() {
    if (root.hidden) {
      current = returnTo = undefined;
      return;
    }
    const options = Boolean(returnTo) && !settings.hidden;
    if (!options) returnTo = undefined;
    active = (options ? optionalPages : mainPages).filter(page => page.available());
    if (!active.includes(current)) current = active[0];
    for (const page of groups) page.view.toggleAttribute('data-current', page === current);
    settings.open = options;
    const title = current === mainPages[2] ? byId('setup-kit-title').textContent : current?.label;
    heading.textContent = title ?? '';
    heading.hidden = active.length <= 1 && !options;
    customize.hidden = settings.hidden || options;
    final = current === active.at(-1);
    submit.hidden = options || !final;
    advance.hidden = !options && final;
    advance.textContent = options && final ? 'Concluir' : 'Avançar';
  }

  function show(page) {
    current = page;
    refresh();
    (heading.hidden ? byId('setup-title') : heading).focus({preventScroll: true});
  }

  function next() {
    if (returnTo && final) {
      const previous = returnTo;
      returnTo = undefined;
      show(previous);
      customize.focus({preventScroll: true});
      return;
    }
    const nextPage = active[active.indexOf(current) + 1];
    if (!nextPage) return;
    if (!returnTo && !form.reportValidity()) return;
    show(nextPage);
  }

  advance.onclick = next;
  customize.onclick = () => {
    returnTo = current;
    show(optionalPages.find(page => page.available()));
  };
  back.addEventListener('click', event => {
    const previous = active[active.indexOf(current) - 1];
    if (!previous && !returnTo) return;
    event.stopImmediatePropagation();
    if (previous) show(previous);
    else {
      const origin = returnTo;
      returnTo = undefined;
      show(origin);
      customize.focus({preventScroll: true});
    }
  }, true);
  form.addEventListener('submit', event => {
    if (!submit.hidden) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    next();
  }, true);

  function revealField(input) {
    const page = mainPages.find(entry => entry.view.contains(input));
    if (!page || page === current) return;
    returnTo = undefined;
    current = page;
    refresh();
  }
  form.addEventListener('invalid', event => revealField(event.target), true);
  form.addEventListener('arco:show-field', event => revealField(event.detail));
  watchVisibility([root, ...identity, ...mission, ...kit, ...opponent, ...map, settings], refresh);
  refresh();
}

function mountLobbySteps(root, pagesForRole, watched, support) {
  const navigation = document.createElement('nav');
  navigation.className = 'arco-stage-nav';
  navigation.setAttribute('aria-label', 'Telas da sala');
  const previous = button('← Anterior');
  const next = button('Avançar →');
  const select = document.createElement('select');
  select.setAttribute('aria-label', 'Tela da sala');
  navigation.append(previous, select, next);
  root.append(navigation);

  let current;
  let initialPage;
  let navigated = false;
  let active = [];
  let rememberedOpen = false;

  function refresh() {
    const guest = root.dataset.lobbyRole === 'guest';
    const enabled = (compact.matches || guest) && !root.hidden;
    const wasEnabled = root.classList.contains('arco-compact-steps');
    root.classList.toggle('arco-compact-steps', enabled);
    if (enabled !== wasEnabled) {
      if (enabled) rememberedOpen = support.open;
      else support.open = rememberedOpen;
    }
    if (root.hidden) {
      current = initialPage = undefined;
      navigated = false;
    }
    if (!enabled) return;
    support.open = true;
    const pages = pagesForRole(guest);
    const available = pages.filter(page => page.available());
    if (available.length !== active.length || available.some((page, index) => page !== active[index])) {
      active = available;
      select.replaceChildren(...active.map(({label}, i) => new Option(label, i)));
    }
    const first = guest ? active.find(page => page.view.dataset.stage === 'players') : active[0];
    if (!active.includes(current) || !navigated && initialPage !== first) current = first;
    initialPage = first;
    for (const page of pages) page.view.toggleAttribute('data-current', page === current);
    const index = active.indexOf(current);
    select.value = String(index);
    previous.disabled = index <= 0;
    next.hidden = index === active.length - 1;
    next.textContent = guest && current?.view.dataset.stage === 'players' ? 'Equipamento →' : 'Avançar →';
    navigation.hidden = active.length < 2;
    root.dataset.lobbyStage = current?.view.dataset.stage || '';
  }

  function move(index) {
    if (!active[index]) return;
    navigated = true;
    current = active[index];
    refresh();
    select.focus({preventScroll: true});
  }

  previous.onclick = () => move(active.indexOf(current) - 1);
  next.onclick = () => move(active.indexOf(current) + 1);
  select.onchange = () => move(Number(select.value));
  watchVisibility([root, ...watched], refresh);
  new MutationObserver(refresh).observe(root, {attributeFilter: ['data-lobby-role']});
  compact.addEventListener('change', refresh);
  refresh();
}

function lobbySteps() {
  const root = byId('lobby');
  const support = byId('lobby-support');
  const items = byId('lobby-items');
  const labels = Array.from(items.querySelectorAll('label'));
  const room = [root.querySelector('.prisma-invite-actions'), byId('copy-code'), root.querySelector('.prisma-invite-feedback')];
  const roster = byId('roster');
  const briefing = all('lobby-match-summary', 'lobby-mission-objective');
  const loadout = all('lobby-choices', 'lobby-preview');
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
    const itemsOnPage = labels.slice(start, start + 3);
    itemPages.push(pane('support', 'Apoios ' + (itemPages.length + 1), itemsOnPage,
      () => visible(support) && visible(...itemsOnPage)));
  }
  const invitePage = pane('invite', 'Convite', room);
  const participantsPage = pane('players', 'Participantes', [roster]);
  const briefingPage = pane('briefing', 'Dados da partida', briefing, () => visible(...briefing));
  const loadoutPages = [
    pane('equipment', 'Equipamento', loadout),
    pane('specialization', 'Especialização', specialization),
    ...itemPages,
    pane('ready', 'Confirmação', [byId('lobby-submit')]),
  ];
  const hostPages = [invitePage, participantsPage, briefingPage, ...loadoutPages];
  const guestPages = [invitePage, briefingPage, participantsPage, ...loadoutPages];
  mountLobbySteps(root, guest => guest ? guestPages : hostPages, [support, ...briefing, ...labels], support);
}

setupSteps();
lobbySteps();
