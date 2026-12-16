export function mountPickerPages(dialog, list) {
  const compact = matchMedia('(max-height: 600px), (max-width: 680px)');
  const narrow = matchMedia('(max-width: 480px)');
  const footer = dialog.querySelector('.prisma-dialog-actions');
  const nav = document.createElement('nav');
  nav.className = 'picker-pages';
  nav.setAttribute('aria-label', 'Páginas do seletor');
  nav.hidden = true;

  function pageButton(label, caption) {
    const button = document.createElement('button');
    button.className = 'sec';
    button.type = 'button';
    button.textContent = caption;
    button.setAttribute('aria-label', label);
    button.setAttribute('aria-controls', list.id);
    return button;
  }

  const previous = pageButton('Página anterior', '‹');
  const next = pageButton('Próxima página', '›');
  const status = document.createElement('span');
  status.setAttribute('role', 'status');
  nav.append(previous, status, next);
  footer.append(nav);

  let anchor = 0;
  const pageCapacity = () => narrow.matches ? 2 : compact.matches ? 3 : 4;

  function render() {
    const count = list.childElementCount;
    const pageSize = pageCapacity();
    const pageCount = Math.ceil(count / pageSize);
    const page = Math.min(Math.floor(anchor / pageSize), Math.max(0, pageCount - 1));
    for (const [index, card] of Array.from(list.children).entries()) {
      card.hidden = Math.floor(index / pageSize) !== page;
    }

    previous.setAttribute('aria-disabled', String(page === 0));
    next.setAttribute('aria-disabled', String(page + 1 >= pageCount));
    const label = `${page + 1} / ${pageCount}`;
    if (status.textContent !== label) status.textContent = label;
    nav.hidden = pageCount <= 1;
  }

  function move(direction, button) {
    if (button.getAttribute('aria-disabled') === 'true') return;
    const pageSize = pageCapacity();
    anchor = (Math.floor(anchor / pageSize) + direction) * pageSize;
    render();
  }

  previous.onclick = () => move(-1, previous);
  next.onclick = () => move(1, next);

  function onViewportChange() {
    const active = document.activeElement;
    const index = Array.from(list.children).indexOf(active);
    if (index >= 0) anchor = index;
    render();
    if (dialog.open && nav.hidden && nav.contains(active)) list.children[anchor]?.focus();
  }

  compact.addEventListener('change', onViewportChange);
  narrow.addEventListener('change', onViewportChange);

  return {
    reset() {
      anchor = Math.max(0, Array.from(list.children).findIndex(card => card.getAttribute('aria-pressed') === 'true'));
      render();
    },
  };
}
