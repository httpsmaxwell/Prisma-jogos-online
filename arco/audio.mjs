import {AudioEngine} from './AudioEngine.js';

const clampPercent = value => Math.max(0, Math.min(100, Number(value) || 0));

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
  const effectsOutput = options.effectsOutput || document.getElementById('effects-volume-value');
  const musicOutput = options.musicOutput || document.getElementById('music-volume-value');
  let enabled = true;
  try { enabled = localStorage.getItem('prisma_sound') !== '0'; } catch {}

  const engine = new AudioEngine({
    enabled,
    effectsVolume: preference('prisma_arco_effects_volume', 75) / 100,
    musicVolume: preference('prisma_arco_music_volume', 20) / 100,
  });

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
      if (input === effectsInput) engine.setEffectsVolume(value);
      else engine.setMusicVolume(value);
    });
  };
  setInput(effectsInput, effectsOutput, 'prisma_arco_effects_volume', 75);
  setInput(musicInput, musicOutput, 'prisma_arco_music_volume', 20);

  const unlock = () => { if (enabled) void engine.init(); };
  document.addEventListener('pointerdown', unlock, {capture: true, passive: true});
  document.addEventListener('keydown', unlock, {capture: true});
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) engine.stopAll();
    else unlock();
  });
  window.addEventListener('pagehide', () => engine.stopAll());

  if (button) button.onclick = () => {
    enabled = !enabled;
    try { localStorage.setItem('prisma_sound', enabled ? '1' : '0'); } catch {}
    engine.setEnabled(enabled);
    paintButton();
  };
  paintButton();

  document.addEventListener('click', event => {
    const control = event.target.closest('button, [role="button"], .arena-slot, summary, select, a[href]');
    if (!control || control.disabled || control === button ||
      control.id === 'fire' || control.id === 'move-left' || control.id === 'move-right' ||
      control.id === 'angle-down' || control.id === 'angle-up') return;
    engine.playUIClick();
  });

  const play = (weapon, phase, special, surface = null, detail = {}) => {
    if (phase === 'tick') return play.playAngleTick(special, detail.position);
    if (phase === 'ambience') return engine.playAmbience(surface);
    if (phase === 'launch') {
      if (special === 'salto') engine.playImpulse(detail.position);
      else if (special && !['pow', 'reparo'].includes(special)) engine.playBuff(0, detail.position);
      return engine.playShoot(weapon, special === 'pow', detail.position);
    }
    if (phase === 'impact') return engine.playExplosion(detail.radius ?? 35, weapon, detail.position);
    if (phase === 'recovery' && detail.nearMiss) return engine.playNearMiss(detail.position);
  };

  play.playAngleTick = (angle = 45, position) => engine.playAngleTick(angle, position);
  play.chargeStart = position => engine.startCharge(position);
  play.chargeProgress = value => engine.updateCharge(value);
  play.chargeEnd = () => engine.stopCharge();
  play.flightStart = (weapon = 'tijolo', _special, position) => engine.startProjectileWind(weapon, position);
  play.flightProgress = (speed, height, position) => engine.updateProjectileWind(speed, height, position);
  play.flightStop = immediate => engine.stopProjectileWind(Boolean(immediate));
  play.landing = ({weapon, special, position, damagePosition, fallPosition, healPosition,
    radius, damage = 0, absorbedDamage = 0, surface, nearMiss = false, craterFall = false,
    healed = 0, chest = false, chestPosition} = {}) => {
    if (surface) engine.playSurfaceImpact(surface, position);
    if (radius > 0) engine.playExplosion(radius, weapon, position);
    if (damage > 0 || absorbedDamage > 0) engine.playHitDamage(damage + absorbedDamage, damagePosition || position);
    else if (nearMiss) engine.playNearMiss(position);
    if (craterFall) engine.playCraterFall(fallPosition || position);
    if (healed > 0 || special === 'reparo' || weapon === 'kitmedico' && damage > 0) engine.playRepair(healPosition || position);
    if (chest) engine.playChest(chestPosition || position);
  };
  play.event = (name, detail = {}) => {
    switch (name) {
      case 'pow-ready': engine.playPowReady(detail.position); break;
      case 'pow-fired': break; // The POW layer is part of playShoot().
      case 'turn-start': engine.playTurnAlert(detail.position); break;
      case 'game-over': engine.playGameOver(detail.position); break;
      case 'victory': engine.playVictory(detail.position); break;
      case 'defeat': engine.playDefeat(detail.position); break;
      case 'movement': engine.playMovement(detail.position); break;
      case 'ui-click': engine.playUIClick(detail.position); break;
    }
  };
  play.setBattleActive = active => {
    engine.setBattleActive(active);
    if (!active) engine.stopAll();
  };
  play.stopAll = () => engine.stopAll();
  play.engine = engine;
  return play;
}
