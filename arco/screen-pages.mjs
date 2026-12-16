export function screenPager(container, {size, label}) {
  const nav = document.createElement('nav');
  nav.className = 'arco-page-controls';
  nav.setAttribute('aria-label', label);
  const previous = document.createElement('button');
  const next = document.createElement('button');
  for (const [button, name] of [[previous, 'Anterior'], [next, 'Próxima']]) {
    button.type = 'button';
    button.className = 'sec';
    button.textContent = name;
  }
  const position = document.createElement('span');
  position.setAttribute('role', 'status');
  nav.append(previous, position, next);
  container.after(nav);
  let items = [], page = 0, pages = 1;
  function render() {
    pages = Math.max(1, Math.ceil(items.length / size));
    page = Math.min(page, pages - 1);
    items.forEach((item, index) => { item.hidden = Math.floor(index / size) !== page; });
    nav.hidden = pages === 1;
    previous.disabled = page === 0;
    next.disabled = page === pages - 1;
    position.textContent = `${page + 1} de ${pages}`;
  }
  function step(delta, button, fallback) {
    page += delta;
    render();
    if (button.disabled) fallback.focus();
  }
  previous.onclick = () => step(-1, previous, next);
  next.onclick = () => step(1, next, previous);
  render();
  return {
    show(entries, {keepPage = false, reveal} = {}) {
      items = [...entries];
      if (!keepPage) page = 0;
      const index = items.indexOf(reveal);
      if (index !== -1) page = Math.floor(index / size);
      render();
    },
  };
}

function sectionSelect(container, entries, label, selected) {
  const field = document.createElement('label');
  field.className = 'arco-page-select';
  const select = document.createElement('select');
  select.replaceChildren(...entries.map((name, index) => new Option(name, String(index))));
  field.append(label, select);
  container.before(field);
  select.onchange = () => selected(Number(select.value));
  return select;
}

export function wireSoundPages() {
  const previews = document.getElementById('audio-previews');
  const groups = [...previews.children];
  const pager = screenPager(previews, {size: 6, label: 'Páginas de prévias de som'});
  function open(index) {
    groups.forEach((group, i) => { group.hidden = index !== i; });
    pager.show(groups[index].querySelectorAll('[data-audio-preview]'));
  }
  sectionSelect(previews, groups.map(group => group.querySelector('h3').textContent), 'Categoria', open);
  open(0);
  const soundMenu = previews.closest('.audio-options');
  const playMenu = document.getElementById('arco-play-menu');
  for (const [panel, other] of [[soundMenu, playMenu], [playMenu, soundMenu]]) {
    panel.addEventListener('toggle', () => { if (panel.open) other.open = false; });
  }
}

export function wireHelpPages(dialog) {
  const intro = dialog.querySelector('.arco-help-steps');
  const topics = [...dialog.querySelectorAll('.aim-hint')];
  const chapters = ['Primeiro disparo', ...topics.map(topic => topic.querySelector('summary').textContent)];
  const parts = [[intro], ...topics.map(topic => [...topic.querySelectorAll('p')])];
  const content = document.createElement('div');
  content.className = 'arco-help-content';
  intro.before(content);
  content.append(...parts.flat());
  topics.forEach(topic => topic.remove());
  const pager = screenPager(content, {size: 1, label: 'Páginas do tutorial'});
  function open(index) {
    for (const [i, entries] of parts.entries()) {
      entries.forEach(entry => { entry.hidden = i !== index; });
    }
    pager.show(parts[index]);
  }
  const select = sectionSelect(content, chapters, 'Assunto', open);
  return () => {
    select.value = '0';
    open(0);
  };
}
