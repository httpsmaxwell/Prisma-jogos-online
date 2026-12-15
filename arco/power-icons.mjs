const sprite = new URL('./art/poderes.svg', import.meta.url);
const svgNamespace = 'http://www.w3.org/2000/svg';

export function setPowerIcon(container, id, amount = '') {
  if (container.dataset.powerIcon === id && container.dataset.amount === amount) return;
  container.dataset.powerIcon = id;
  container.dataset.amount = amount;
  const svg = document.createElementNS(svgNamespace, 'svg');
  const use = document.createElementNS(svgNamespace, 'use');
  svg.setAttribute('viewBox', '0 0 32 32');
  svg.setAttribute('focusable', 'false');
  use.setAttribute('href', sprite.href + '#' + id);
  svg.append(use);
  container.replaceChildren(svg);
  if (amount) {
    const badge = document.createElement('span');
    badge.className = 'power-icon-amount';
    badge.textContent = amount;
    container.append(badge);
  }
}

export function powerIcon(id, amount) {
  const icon = document.createElement('span');
  icon.className = 'power-icon';
  icon.setAttribute('aria-hidden', 'true');
  setPowerIcon(icon, id, amount);
  return icon;
}
