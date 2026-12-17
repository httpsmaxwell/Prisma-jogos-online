import {characterShortcutsEnabled} from './controls.mjs';

const key = 'prisma_arco_hud';
const byId = id => document.getElementById(id);
const dialog = byId('hud-preferences');
const opener = byId('open-hud-preferences');
const practiceOpener = byId('practice-hud-open');
const arena = byId('game');
const options = [...dialog.querySelectorAll('select, input[type="range"]')];
const sectionButtons = [...dialog.querySelectorAll('[data-hud-section]')];
const heights = ['stick', 'aim', 'fire'];
const sensitivityValues = new Set(['soft', 'standard', 'fast']);
const heightNames = ['Padrão', 'Um nível acima', 'Dois níveis acima', 'Três níveis acima'];

function normalize(value) {
  const levels = Object.fromEntries(heights.map(control => {
    const level = value?.levels?.[control];
    return [control, Number.isInteger(level) && level >= 0 && level <= 3 ? level : 0];
  }));
  return {
    side: value?.side === 'left' ? 'left' : 'right',
    size: value?.size === 'large' ? 'large' : 'standard',
    sensitivity: sensitivityValues.has(value?.sensitivity) ? value.sensitivity : 'standard',
    characterShortcuts: value?.characterShortcuts === 'off' ? 'off' : 'classic',
    levels,
  };
}

function loadSaved() {
  try { return normalize(JSON.parse(localStorage.getItem(key))); }
  catch { return normalize(); }
}

let saved = loadSaved();
let draft, trial, activatedBy;

export function syncBattleShortcutLabels() {
  const enabled = characterShortcutsEnabled(arena);
  for (const control of arena.querySelectorAll('[data-character-shortcut]')) {
    const {essentialShortcut, characterShortcut} = control.dataset;
    const keys = [essentialShortcut, enabled && characterShortcut].filter(Boolean).join(' ');
    if (keys) control.setAttribute('aria-keyshortcuts', keys);
    else control.removeAttribute('aria-keyshortcuts');
  }
}

function updateHud(settings, target) {
  target.toggleAttribute('data-hud-left-handed', settings.side === 'left');
  target.toggleAttribute('data-hud-large', settings.size === 'large');
  target.dataset.hudSensitivity = settings.sensitivity;
  if (target === arena) {
    target.dataset.hudCharacterShortcuts = settings.characterShortcuts;
    syncBattleShortcutLabels();
  }
  for (const control of heights) target.style.setProperty('--hud-' + control + '-level', settings.levels[control]);
}

function showDraft() {
  dialog.querySelector('[name="hud-side"]').value = draft.side;
  dialog.querySelector('[name="hud-size"]').value = draft.size;
  dialog.querySelector('[name="hud-sensitivity"]').value = draft.sensitivity;
  dialog.querySelector('[name="hud-character-shortcuts"]').value = draft.characterShortcuts;
  for (const control of heights) {
    const id = 'hud-' + control + '-height';
    const level = draft.levels[control];
    byId(id).value = level;
    byId(id).setAttribute('aria-valuetext', heightNames[level]);
    dialog.querySelector('output[for="' + id + '"]').textContent = heightNames[level];
  }
  updateHud(draft, dialog);
}

function showSection(section) {
  for (const button of sectionButtons) {
    const active = button.dataset.hudSection === section;
    button.setAttribute('aria-pressed', String(active));
    byId(button.getAttribute('aria-controls')).hidden = !active;
  }
}

function open(trigger) {
  if (dialog.open) return;
  activatedBy = trigger;
  draft = normalize(trial ?? saved);
  showDraft();
  showSection('layout');
  byId('hud-practice').textContent = trigger === practiceOpener ? 'Voltar ao Treino' : 'Experimentar no Treino';
  byId('hud-preferences-status').textContent = '';
  dialog.returnValue = '';
  dialog.showModal();
}

function readDraft(event) {
  if (!options.includes(event.target)) return;
  draft = normalize({
    side: dialog.querySelector('[name="hud-side"]').value,
    size: dialog.querySelector('[name="hud-size"]').value,
    sensitivity: dialog.querySelector('[name="hud-sensitivity"]').value,
    characterShortcuts: dialog.querySelector('[name="hud-character-shortcuts"]').value,
    levels: Object.fromEntries(heights.map(control => [control, Number(byId('hud-' + control + '-height').value)])),
  });
  showDraft();
  byId('hud-preferences-status').textContent = '';
}

export function endHudTrial() {
  trial = undefined;
  updateHud(saved, arena);
}

for (const button of sectionButtons) button.onclick = () => showSection(button.dataset.hudSection);
opener.onclick = () => open(opener);
practiceOpener.onclick = () => open(practiceOpener);
dialog.addEventListener('input', readDraft);
dialog.addEventListener('change', readDraft);
byId('close-hud-preferences').onclick = () => dialog.close();
byId('hud-reset').onclick = () => {
  draft = normalize();
  showDraft();
  byId('hud-preferences-status').textContent = 'Padrão restaurado. Salve ou experimente no Treino.';
};
byId('hud-save').onclick = () => {
  saved = draft;
  endHudTrial();
  try { localStorage.setItem(key, JSON.stringify(saved)); } catch {}
  dialog.close();
};
byId('hud-practice').addEventListener('click', () => {
  trial = draft;
  updateHud(trial, arena);
}, true);
dialog.addEventListener('close', () => {
  if (dialog.returnValue !== 'preview' && activatedBy?.getClientRects().length) activatedBy.focus({preventScroll: true});
});
window.addEventListener('storage', event => {
  if (event.key !== key && event.key !== null) return;
  saved = loadSaved();
  if (!trial) updateHud(saved, arena);
});
updateHud(saved, arena);
