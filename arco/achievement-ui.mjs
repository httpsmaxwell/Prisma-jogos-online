import {ACHIEVEMENTS, equipAchievement, readAchievements, unlockAchievement} from './achievements.mjs';
import {screenPager} from './screen-pages.mjs';

const storageKey = 'arco_achievements_v1';
const $ = id => document.getElementById(id);

function load() {
  try { return readAchievements(JSON.parse(localStorage.getItem(storageKey))); }
  catch { return readAchievements(null); }
}

function badge(reward) {
  const icon = document.createElement('span');
  icon.className = 'achievement-emblem';
  icon.dataset.kind = reward.kind;
  icon.style.setProperty('--reward-color', reward.color);
  icon.setAttribute('aria-hidden', 'true');
  const glyph = document.createElement('span');
  glyph.textContent = reward.icon;
  icon.append(glyph);
  return icon;
}

function showBadge(slot, reward, caption) {
  slot.hidden = !reward;
  const key = reward?.id ?? '';
  if (slot.dataset.reward === key) return;
  slot.dataset.reward = key;
  if (!reward) {
    slot.replaceChildren();
    slot.removeAttribute('title');
    slot.removeAttribute('aria-label');
    return;
  }
  slot.title = reward.name;
  slot.replaceChildren(badge(reward));
  if (caption) slot.append(document.createTextNode(caption + reward.name));
  else slot.setAttribute('aria-label', 'Emblema equipado · ' + reward.name);
}

export function wireAchievements() {
  const dialog = $('achievements-dialog');
  const opener = $('open-achievements');
  const list = $('achievement-list');
  const pager = screenPager(list, {size: 3, label: 'Páginas de conquistas'});
  const tabs = [...dialog.querySelectorAll('[data-achievement-kind]')];
  let progress = load();
  let kind = 'mission';

  function showCount() {
    $('achievement-count').textContent = progress.unlocked.length + '/' + Object.keys(ACHIEVEMENTS).length;
  }

  function refreshFromStorage() {
    const stored = load();
    // Preserva conquistas desta sessão quando o navegador bloqueia a gravação.
    if (progress.unlocked.every(id => stored.unlocked.includes(id))) progress = stored;
    else progress = readAchievements({
      unlocked: [...progress.unlocked, ...stored.unlocked], equipped: progress.equipped,
    });
  }

  function save(next) {
    progress = next;
    try { localStorage.setItem(storageKey, JSON.stringify(progress)); } catch {}
    showCount();
  }

  function renderList(focusId = list.contains(document.activeElement) ? document.activeElement.dataset.reward : undefined, keepPage = dialog.open) {
    for (const tab of tabs) tab.setAttribute('aria-pressed', String(tab.dataset.achievementKind === kind));
    let focus;
    const entries = Object.values(ACHIEVEMENTS).filter(reward => reward.kind === kind);
    list.replaceChildren(...entries.map(reward => {
      const row = document.createElement('li');
      const unlocked = progress.unlocked.includes(reward.id);
      row.toggleAttribute('data-locked', !unlocked);
      const body = document.createElement('span');
      const name = document.createElement('strong');
      name.textContent = reward.name;
      const task = document.createElement('small');
      task.textContent = reward.map + ' · ' + reward.task;
      body.append(name, task);
      row.append(badge(reward), body);
      if (!unlocked) {
        const status = document.createElement('small');
        status.textContent = 'Bloqueado';
        row.append(status);
        return row;
      }
      const equipped = progress.equipped === reward.id;
      const action = document.createElement('button');
      action.className = 'sec';
      action.type = 'button';
      action.dataset.reward = reward.id;
      action.textContent = equipped ? 'Em uso' : 'Equipar';
      action.setAttribute('aria-label', (equipped ? 'Remover ' : 'Equipar ') + reward.name);
      action.onclick = () => {
        refreshFromStorage();
        const selection = progress.equipped === reward.id ? null : reward.id;
        save(equipAchievement(progress, selection));
        $('achievement-feedback').textContent = selection ? 'Emblema equipado: ' + reward.name : 'Emblema removido.';
        renderList(reward.id);
      };
      if (focusId === reward.id) focus = action;
      row.append(action);
      return row;
    }));
    pager.show(list.children, {keepPage, reveal: focus?.closest('li')});
    focus?.focus();
  }

  opener.onclick = () => {
    refreshFromStorage();
    showCount();
    renderList();
    dialog.showModal();
  };
  $('close-achievements').onclick = () => dialog.close();
  dialog.addEventListener('close', () => opener.focus());
  for (const tab of tabs) tab.onclick = () => { kind = tab.dataset.achievementKind; renderList(undefined, false); };
  window.addEventListener('storage', event => {
    if (event.key !== storageKey) return;
    refreshFromStorage();
    showCount();
    if (dialog.open) renderList();
  });
  showCount();

  const unlockedReward = id => progress.unlocked.includes(id) ? ACHIEVEMENTS[id] : null;
  return {
    award(id) {
      if (!id || progress.unlocked.includes(id)) return;
      refreshFromStorage();
      const next = unlockAchievement(progress, id);
      if (next !== progress) save(next);
    },
    showArena() {
      showBadge($('arena-emblem'), ACHIEVEMENTS[progress.equipped]);
    },
    showPrecision(id) {
      showBadge($('precision-emblem'), unlockedReward(id), 'Emblema conquistado · ');
    },
    showResult(id, won) {
      showBadge($('result-emblem'), unlockedReward(id), 'Emblema da missão · ');
      const effect = $('result-victory-effect');
      const reward = won ? ACHIEVEMENTS[progress.equipped] : null;
      showBadge(effect, reward);
      const illustration = $('result-illustration');
      if (reward) {
        illustration.dataset.celebration = reward.kind;
        illustration.style.setProperty('--reward-color', reward.color);
      } else {
        delete illustration.dataset.celebration;
        illustration.style.removeProperty('--reward-color');
      }
    },
  };
}
