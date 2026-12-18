import {AudioEngine} from './AudioEngine.js';

const clampPercent = value => Math.max(0, Math.min(100, Number(value) || 0));
const safely = callback => {
  try { return callback(); } catch { return undefined; }
};
const powPreviewWeapons = ['tijolo', 'cesto', 'ventosa', 'arcoiris', 'trovao', 'kitmedico', 'cometa', 'sino'];
const chestCues = {hp: 'chest-health', pow: 'chest-energy', kit: 'chest-restock', salto: 'chest-restock', forte: 'chest-restock'};

function impactPosition(position, listenerX) {
  const x = typeof position === 'number' ? position : position?.x;
  if (!Number.isFinite(listenerX) || !Number.isFinite(x)) return position;
  return {x, distance: Math.min(1, Math.abs(x - listenerX))};
}

function preference(key, fallback) {
  try {
    const stored = localStorage.getItem(key);
    if (stored === null || stored === '') return fallback;
    const value = Number(stored);
    return Number.isFinite(value) ? clampPercent(value) : fallback;
  } catch { return fallback; }
}

/** Bridges the procedural engine to Arco's existing sound button and game loop. */
export function wireArcoAudio(button, options = {}) {
  const effectsInput = options.effectsInput || document.getElementById('effects-volume');
  const musicInput = options.musicInput || document.getElementById('music-volume');
  const ambienceInput = options.ambienceInput || document.getElementById('ambience-volume');
  const effectsOutput = options.effectsOutput || document.getElementById('effects-volume-value');
  const musicOutput = options.musicOutput || document.getElementById('music-volume-value');
  const ambienceOutput = options.ambienceOutput || document.getElementById('ambience-volume-value');
  let enabled = true;
  let pageHidden = false;
  try { enabled = localStorage.getItem('prisma_sound') !== '0'; } catch {}

  const engine = new AudioEngine({
    enabled,
    suspended: document.hidden,
    effectsVolume: preference('prisma_arco_effects_volume', 75) / 100,
    musicVolume: preference('prisma_arco_music_volume', 45) / 100,
    ambienceVolume: preference('prisma_arco_ambience_volume', 24) / 100,
  });
  const callEngine = (method, ...args) => safely(() => engine[method](...args));
  const canPlay = () => enabled && !pageHidden && !document.hidden;
  const cue = (name, detail) => {
    if (canPlay()) return callEngine('playAction', name, detail);
  };
  const playPow = (weapon, phase, position) => {
    if (canPlay()) return callEngine('playWeaponPow', weapon, phase, position);
  };
  const previewTimers = new Set();
  const clearPreviews = () => {
    for (const timer of previewTimers) clearTimeout(timer);
    previewTimers.clear();
  };

  const paintButton = () => {
    if (!button) return;
    button.textContent = enabled ? '🔊' : '🔇';
    button.setAttribute('aria-pressed', String(enabled));
    button.setAttribute('aria-label', enabled ? 'Desativar som do jogo' : 'Ativar som do jogo');
    button.title = enabled ? 'Som do jogo ativado' : 'Som do jogo desativado';
  };
  const setInput = (input, output, saved, fallback) => {
    if (!input) return;
    input.value = String(preference(saved, fallback));
    if (output) output.value = `${input.value}%`;
    input.addEventListener('input', () => {
      const value = clampPercent(input.value);
      if (output) output.value = `${value}%`;
      try { localStorage.setItem(saved, String(value)); } catch {}
      if (input === effectsInput) callEngine('setEffectsVolume', value / 100);
      else if (input === musicInput) callEngine('setMusicVolume', value / 100);
      else callEngine('setAmbienceVolume', value / 100);
    });
  };
  setInput(effectsInput, effectsOutput, 'prisma_arco_effects_volume', 75);
  setInput(musicInput, musicOutput, 'prisma_arco_music_volume', 45);
  setInput(ambienceInput, ambienceOutput, 'prisma_arco_ambience_volume', 24);

  const unlock = () => { if (canPlay()) callEngine('init'); };
  const syncVisibility = () => {
    const suspended = pageHidden || document.hidden;
    if (suspended) clearPreviews();
    callEngine('setSuspended', suspended);
  };
  document.addEventListener('pointerdown', unlock, {capture: true, passive: true});
  document.addEventListener('keydown', unlock, {capture: true});
  document.addEventListener('visibilitychange', syncVisibility);
  window.addEventListener('pagehide', () => {
    pageHidden = true;
    syncVisibility();
  });
  window.addEventListener('pageshow', () => {
    pageHidden = false;
    syncVisibility();
  });

  if (button) button.onclick = () => {
    enabled = !enabled;
    try { localStorage.setItem('prisma_sound', enabled ? '1' : '0'); } catch {}
    callEngine('setEnabled', enabled);
    if (!enabled) clearPreviews();
    paintButton();
  };
  paintButton();

  document.addEventListener('click', event => {
    const control = event.target.closest('button, [role="button"], .arena-slot, summary, select, a[href]');
    if (!control || control.disabled || control === button || control.matches('[data-audio-preview], .arena-slot') ||
      control.id === 'fire' || control.id === 'move-left' || control.id === 'move-right' ||
      control.id === 'angle-down' || control.id === 'angle-up') return;
    if (control.dataset.audioCue !== 'silent') cue(control.dataset.audioCue || 'ui-click');
  });

  const later = (callback, delay) => {
    const timer = setTimeout(() => { previewTimers.delete(timer); if (canPlay()) safely(callback); }, delay);
    previewTimers.add(timer);
  };
  const previews = document.getElementById('audio-previews');
  previews?.addEventListener('click', event => {
    const button = event.target.closest('[data-audio-preview]');
    if (!button || button.disabled || !canPlay()) return;
    const [kind, value] = button.dataset.audioPreview.split(':');
    clearPreviews();
    callEngine('stopAll');
    callEngine('init');
    if (kind === 'pow' || (kind === 'effect' && value === 'pow')) {
      const weapon = kind === 'pow' ? value : 'trovao';
      if (!powPreviewWeapons.includes(weapon)) return;
      const position = {x: .5};
      playPow(weapon, 'windup', position);
      later(() => {
        playPow(weapon, 'launch', position);
        callEngine('startProjectileWind', weapon, position);
      }, 310);
      later(() => {
        callEngine('stopProjectileWind');
        playPow(weapon, 'impact', position);
      }, 890);
      return;
    }
    if (kind === 'theme') { callEngine('previewTheme', value, 14500); return; }
    if (kind === 'ability') { callEngine('playPower', value, {x: .5}); return; }
    if (kind === 'cue') { cue(value, {position: {x: .5}}); return; }
    if (kind === 'weapon') {
      const position = {x: .5};
      callEngine('startCharge', position, value);
      later(() => callEngine('updateCharge', 50), 140);
      later(() => {
        callEngine('stopCharge', {released: true});
        callEngine('playShoot', value, false, position);
        callEngine('startProjectileWind', value, position);
      }, 350);
      later(() => { callEngine('stopProjectileWind'); callEngine('playExplosion', 46, value, position); }, 950);
      return;
    }
    switch (value) {
      case 'charge':
        callEngine('startCharge', {x: .5});
        [18, 42, 68, 92].forEach((percent, index) => later(() => callEngine('updateCharge', percent), index * 240));
        later(() => callEngine('stopCharge', {released: false}), 1050); break;
      case 'angle': callEngine('playAngleTick', 67, {x: .5}); break;
      case 'voice': ['brisa', 'duna', 'casca', 'salto', 'lumo', 'nevoa'].forEach((character, index) => later(() => callEngine('playVoice', character, 'hit', {x: .5}), index * 380)); break;
      case 'impact': callEngine('playSurfaceImpact', 'sand', {x: .5}); callEngine('playExplosion', 75, 'trovao', {x: .5}); break;
      case 'chest': cue('chest-health', {position: {x: .5}}); break;
      case 'result': callEngine('playVictory', {x: .5}); later(() => callEngine('playDefeat', {x: .5}), 850); break;
    }
  });

  const play = (weapon, phase, special, _surface = null, detail = {}) => {
    if (!canPlay()) return;
    if (phase === 'launch') {
      if (special === 'reparoAliado' || special === 'escudoAliado') return cue('support-launch', detail);
      if (special === 'pow') return playPow(weapon, 'launch', detail.position);
      if (special === 'duplo') callEngine('playDoubleShot', detail.position);
      else if (special && special !== 'reparo') callEngine('playPower', special, detail.position);
      return callEngine('playShoot', weapon, false, detail.position);
    }
  };

  play.playAngleTick = (angle = 45, position) => callEngine('playAngleTick', angle, position);
  play.chargeStart = (position, weapon) => callEngine('startCharge', position, weapon);
  play.chargeProgress = value => callEngine('updateCharge', value);
  play.chargeEnd = releasing => callEngine('stopCharge', {released: Boolean(releasing)});
  play.flightStart = (weapon = 'tijolo', _special, position) => {
    if (canPlay()) return callEngine('startProjectileWind', weapon, position);
  };
  play.flightProgress = (speed, height, position) => callEngine('updateProjectileWind', speed, height, position);
  play.flightStop = immediate => callEngine('stopProjectileWind', Boolean(immediate));
  play.landing = ({weapon, special, impact, position, damagePosition, fallPosition, healPosition,
    radius, damage = 0, absorbedDamage = 0, surface, nearMiss = false, feedback, craterFall = false,
    healed = 0, chest = false, chestReward, chestPosition, listenerX, decisive} = {}) => {
    if (!canPlay()) return;
    position = impactPosition(position, listenerX);
    damagePosition = impactPosition(damagePosition, listenerX);
    fallPosition = impactPosition(fallPosition, listenerX);
    healPosition = impactPosition(healPosition, listenerX);
    const focus = decisive || damage > 0 ? 'hit' : absorbedDamage > 0 ? 'shield' : healed > 0 ? 'repair'
      : impact || surface || radius > 0 ? 'ground' : null;
    if (focus) callEngine('focusCombatAudio', focus);
    if (impact || surface || damage > 0 || absorbedDamage > 0) callEngine('playImpactTail', position);
    if (surface) callEngine('playSurfaceImpact', surface, position);
    if (special === 'pow') {
      if (impact || radius > 0 || damage > 0 || absorbedDamage > 0) {
        playPow(weapon, 'impact', position);
      }
    } else if (radius > 0) callEngine('playExplosion', radius, weapon, position);
    if (absorbedDamage > 0) cue('shield-block', {position: damagePosition || position});
    if (decisive) cue(decisive + '-impact', {position: damagePosition || position});
    else if (damage > 0) callEngine('playHitDamage', damage, damagePosition || position);
    else if (nearMiss) cue(feedback === 'long' ? 'near-long' : 'near-short', {position});
    if (craterFall) callEngine('playCraterFall', fallPosition || position);
    if (healed > 0) callEngine('playRepair', healPosition || position);
    if (chest) cue(chestCues[chestReward] || 'chest-restock', {position: chestPosition || position});
  };
  play.event = (name, detail = {}) => {
    if (!canPlay()) return;
    switch (name) {
      case 'pow-ready': callEngine('playPowReady', detail.position); break;
      case 'weapon-pow-windup': playPow(detail.weapon, 'windup', detail.position); break;
      case 'thunder-pow-windup':
        playPow('trovao', 'windup', detail.position);
        break;
      case 'pow-fired': break; // The launch handler plays the POW layer.
      case 'turn-start': callEngine('playTurnAlert', detail.position); break;
      case 'game-over': callEngine('playGameOver', detail.position); break;
      case 'victory': callEngine('playVictory', detail.position); callEngine('playVoice', detail.character, 'victory', detail.position); break;
      case 'defeat': callEngine('playDefeat', detail.position); callEngine('playVoice', detail.character, 'defeat', detail.position); break;
      case 'movement': callEngine('playMovement', detail.position); break;
      case 'repair': callEngine('playRepair', detail.position); break;
      case 'support-repair':
      case 'support-shield':
        callEngine('focusCombatAudio', name === 'support-repair' ? 'repair' : 'shield');
        cue(name, {...detail, position: impactPosition(detail.position, detail.listenerX)});
        break;
      case 'ui-click': callEngine('playUIClick', detail.position); break;
      case 'character-reaction': callEngine('playVoice', detail.character, detail.cue, detail.position); break;
      default: cue(name, detail);
    }
  };
  play.setBattleActive = (active, map) => {
    const wasActive = engine.previewRestore?.battleActive ?? engine.battleActive;
    const interruptedPreview = active && (previewTimers.size || engine.previewRestore);
    if (active) clearPreviews();
    if (Boolean(active) !== wasActive || interruptedPreview) callEngine('stopAll');
    callEngine('setBattleActive', active, map);
  };
  play.setMenuActive = active => {
    if (!active && engine.menuActive && !engine.battleActive) {
      clearPreviews();
      callEngine('stopAll');
    }
    callEngine('setMenuActive', active);
  };
  play.setTension = value => callEngine('setTension', value);
  play.stopAll = () => { clearPreviews(); callEngine('stopAll'); };
  play.engine = engine;
  return play;
}
