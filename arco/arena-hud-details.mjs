const game = document.getElementById('game');
const open = document.getElementById('arena-info');
const panel = document.getElementById('arena-info-panel');
const close = document.getElementById('arena-info-close');
const content = document.getElementById('arena-info-content');
const compact = matchMedia([
  '(orientation: portrait) and (hover: none) and (pointer: coarse) and (max-width: 600px)',
  '(orientation: landscape) and (hover: none) and (pointer: coarse) and (max-height: 460px)',
  '(orientation: landscape) and (hover: hover) and (pointer: fine) and (max-height: 640px)',
].join(', '));
const readout = game.querySelector('.arena-readout');
const wind = document.getElementById('wind');
const previousWind = document.getElementById('wind-previous');
const timeline = document.getElementById('timeline');
const mission = document.getElementById('mission-status');
const precision = document.getElementById('precision-status');
const shotForm = document.getElementById('shot-form');

let displayed = '';
function renderDetails() {
  const sections = [{title: 'Vento', entries: [
    wind.getAttribute('aria-label'), !previousWind.hidden && previousWind.getAttribute('aria-label'),
  ]}];
  if (!timeline.hidden) {
    sections.push({title: 'Linha do Tempo', entries: [document.getElementById('timeline-label').title]});
  }
  const context = [mission, precision].find(status => !status.hidden);
  if (context) {
    const [title, ...entries] = Array.from(context.children, item => !item.hidden && item.textContent.trim());
    sections.push({title, entries, context: true});
  }
  const signature = JSON.stringify(sections);
  if (signature === displayed) return;
  displayed = signature;
  content.replaceChildren(...sections.map(({title, entries, context}) => {
    const section = document.createElement('section');
    section.toggleAttribute('data-context', Boolean(context));
    const heading = document.createElement('h3');
    heading.textContent = title;
    const text = document.createElement('p');
    text.textContent = entries.filter(Boolean).join(' · ');
    section.append(heading, text);
    return section;
  }));
}

const resolving = () => ['flight', 'impact'].includes(game.dataset.hudPhase);
const observer = new MutationObserver(() => {
  if (!panel.open) return;
  if (game.hidden || resolving()) panel.close();
  else renderDetails();
});

open.addEventListener('click', () => {
  if (!compact.matches || panel.open || resolving() || shotForm.hasAttribute('data-charging')) return;
  renderDetails();
  panel.showModal();
  open.setAttribute('aria-expanded', 'true');
  observer.observe(readout, {subtree: true, childList: true, characterData: true,
    attributes: true, attributeFilter: ['hidden', 'aria-label', 'title']});
  observer.observe(game, {attributes: true, attributeFilter: ['hidden', 'data-hud-phase']});
});

close.addEventListener('click', () => panel.close());
compact.addEventListener('change', () => { if (!compact.matches && panel.open) panel.close(); });
panel.addEventListener('close', () => {
  if (panel.open) return;
  observer.disconnect();
  open.setAttribute('aria-expanded', 'false');
});
