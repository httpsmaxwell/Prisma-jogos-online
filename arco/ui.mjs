import {connectCloudTable, clearCloudSession, readCloudSession} from '../blackjack/cloud-client.mjs';
import {mountRoomResume} from '../prisma-resume.mjs';
import {connectionStatusText, playerPresenceLabel} from '../prisma-connection.mjs';
import {PRECISION_CHALLENGES, newPrecisionArena, shootPrecision, precisionRecord, readPrecisionRecord} from './practice-challenges.mjs';
import {FREE_PRACTICE_BREEZE, captureFreePracticeShot, fireFreePracticeShot} from './free-practice.mjs';
import {missionAchievement, precisionAchievement} from './achievements.mjs';
import {wireAchievements} from './achievement-ui.mjs';
import {MISSIONS, missionSpec, missionStrikeZones, missionTargets} from './missions.mjs';
import {KITS, POWERS, WEAPONS, WEAPON_POW, WEAPON_SPECIALIZATIONS, weaponSpecialization, MAPS, WIDTH, HEIGHT, demolitionMaps, aim, chooseComputerShot, fire, moveLimit, movementTarget, fighterGround, arenaGroundAt, newArena,
  passTurn, turnDuration, turnPresentation, chargeWindow, SHOT_MODIFIERS, modifierUsed, mapFeature,
  SUPPORT_ITEMS, DEFAULT_SUPPORT_ITEMS, shotDirection, turnLimit, activeCombatants, teamForSeat, teamLife, wonMatch,
  timelineOrder, usesTimeline, shotDelay, shotSupportItems, supportComboError, ITEM_COMBO_SURCHARGE,
  RANGED_SUPPORT_ITEMS, rangedSupport, availableSupport, windJumpLanding, WIND_JUMP_INVALID} from './game.mjs';
import {drawCharacter, loadCharacters} from './characters.mjs';
import {characterShortcutsEnabled, isBattleKeyEvent, wireBattleControls} from './controls.mjs';
import {landscapeFrame, drawLandscapeLayers, drawFighterBadge, groundColor, loadLandscape, previewMap, drawShadow, drawMiniMap, drawMapFeatures, drawMissionObjectives, drawPrecisionTarget, teamColors} from './scene.mjs';
import {arenaViewport, blendCamera, cameraFrame, flightCamera, focusCamera, frameCombatCamera} from './camera.mjs';
import {impactDuration, impactFrame, drawImpact, drawDecisiveImpact, drawHitResponse,
  drawPowerEffect, drawFighterPower, hitLabel, repairFeedbackDuration} from './impact.mjs';
import {arenaWithEffectiveDamage, combatLabels, displayedShotFeedback, drawLastAimMark, drawCombatLabels,
  impactConsequence} from './arena-readout.mjs';
import {drawMuzzle, drawProjectile, drawShotWake, flightDuration, loadWeaponArt, specialProfile, weaponArtUrl, weaponProfile} from './arsenal.mjs';
import {wireArcoAudio} from './audio.mjs';
import {terrainHit} from './terrain.mjs';
import {drawDebris, surfaceContact} from './debris.mjs';
import {advanceAir, drawPennant, paintAir} from './ambience.mjs';
import {paintWeaponArt, paintPowerArt, paintCombatArt, paintCombatImpact, paintFlightArt, paintImpactReadout, paintWeaponGesture} from './battle-art.mjs';
import {drawWeaponPowActivation, drawWeaponPowImpact, isWeaponPow, weaponPowActivationDuration} from './weapon-pow.mjs';
import {powerIcon, setPowerIcon} from './power-icons.mjs';
import {mountPickerPages} from './picker-pages.mjs';
import {screenPager, wireHelpPages, wireSoundPages} from './screen-pages.mjs';
import {mountTacticalMap} from './tactical-map.mjs';
import {mountRosterPreview} from './roster-preview.mjs';
import {mountShotReplay} from './shot-replay.mjs';
import {wireArcoHaptics} from './haptics.mjs';
import {createArenaPerformance} from './arena-performance.mjs';
import {endHudTrial, syncBattleShortcutLabels} from './hud-preferences.mjs';
import {easyTurnPacing} from './turn-pacing.mjs';

const $ = id => document.getElementById(id);
const manualPowerMin = Number($('power').min);
const achievements = wireAchievements();
const resultStats = $('result-stats');
const resultStatsPages = screenPager(resultStats, {size: 1, label: 'Estatísticas por jogador'});
const text = (id, value) => { if ($(id).textContent !== value) $(id).textContent = value; };
const canvas = $('arena'), ctx = canvas.getContext('2d');
const battleHud = $('shot-form').closest('.arena-actions');
const arenaReadout = canvas.parentElement.querySelector('.arena-readout');
const hudControls = [...battleHud.querySelectorAll('.arena-move-buttons, .arena-angle-controls, .arena-power-track, .arena-fire'), $('move-stick')];
const projectilePowers = $('projectile-powers');
const airCanvas = $('arena-air'), airCtx = airCanvas.getContext('2d');
const air = {time: 0, drift: 0, last: 0};
const previewCanvas = $('shot-preview'), previewCtx = previewCanvas.getContext('2d');
const touchScreen = matchMedia('(pointer: coarse)');
const mobilePowers = matchMedia('(hover: none) and (pointer: coarse)');
const portraitArena = matchMedia('(orientation: portrait) and (hover: none) and (pointer: coarse) and (max-width: 600px)');
const desktopPowerRail = matchMedia('(min-width: 900px) and (min-height: 440px) and (hover: hover) and (pointer: fine)');
const playWeaponSound = wireArcoAudio($('sound-btn'));
const haptics = wireArcoHaptics($('haptics-enabled'));
$('haptics-option').hidden = typeof navigator.vibrate !== 'function';
const rosterPreview = mountRosterPreview($('lobby-preview'));
const shotReplay = mountShotReplay($('open-shot-replay'), $('shot-replay'));
const tacticalMap = mountTacticalMap({
  getArena: () => practice || local?.arena || state?.arena,
  getSeat: () => aimSeat,
  nameFor: combatName,
  onFrame: point => frameAim(point),
  onReset: () => frameAim(),
});
wireSoundPages();
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const validCode = code => /^arco-[a-z0-9]{7}$/.test(code);
const screens = ['menu', 'setup', 'lobby', 'game'];
const sliders = ['angle', 'power'];
const defaults = {angle: 45, power: 78};
const repairTurn = 5;
const ruleDetails = {
  padrao: 'Vence quem sobrar ou terminar com mais vida.',
  demolicao: 'Cair para fora da arena elimina o personagem. Disponível nas Ilhas do Céu e na Ponte Suspensa.',
  ventoForte: 'O vento tem o dobro da intensidade normal.',
  delay: 'Andar ou usar itens aumenta seu atraso. Quem acumular menos atraso joga primeiro.',
};
const choiceRefreshers = {};
const rememberedAim = [null, null];
const previousShots = [null, null];
let movement = 0, aimSeat = null, aimMatch = null;
let table, state, identity, code, attempt, pending, practice, connected, generation = 0;
let exitPending = false;
let lobbyDraft = null;
let lobbyChoiceNotice = '';
let lobbyRetryTimer;
let supportComboNotice = '';
let local, cpuTimer;
let activeScreen = 'menu', flight = 0, lastShot = '', resultId = '', mapBannerTimer;
let finishTurnPresentation = null;
let setupMenuTrigger, disposeMenuResume;
const arenaPerformance = createArenaPerformance();
let performanceMatch = '';

function showPerformanceLevel() {
  $('performance-note').hidden = arenaPerformance.level === 0;
}

function sampleArenaFrame(now) {
  const previous = arenaPerformance.level;
  const level = arenaPerformance.sampleFrame(now);
  if (level !== previous) showPerformanceLevel();
  return level;
}

function resetPerformance(match) {
  performanceMatch = match;
  arenaPerformance.reset();
  showPerformanceLevel();
}
let fullscreenUnavailable = false, fullscreenPending = false, fullscreenSession = false;
let playedInPortrait = false;
let viewportOffset = {x: 0, y: 0}, mapDrag, manualCamera = false;
let tacticalZoom = 1, tacticalTransition, tacticalFrame = 0;
let aimFrame, aimRefreshFrame = 0, trajectoryPreview;
let airborneArena, ambientFrame, practiceSnapshot = null, supplyTimer, combatCueTimer;
const precisionBests = new Map();
const actorLayers = Array.from(document.querySelectorAll('.fighter-layer'), node => ({
  node, pen: node.getContext('2d'), step: null,
}));
let shieldFeedbackShot = '';
let aimDirection, clockTurn;
let fighterReadout = '';
const rosterColors = ['#648ae3', '#dc7883', '#65aa83', '#caa85e'];
const teamNames = ['Equipe Azul', 'Equipe Coral'];
const teamName = seat => teamNames[teamForSeat(seat)];
const fighterColor = (arena, seat) => arena.mode === 'duplas' ? teamColors[teamForSeat(seat)] : rosterColors[seat];
let turnKey = '', turnReady = false, localUnlockAt = 0, turnTimer, turnBannerTimer;
let turnHighlightAt = 0;
let mobilePaletteTurn = '';
let mobileHintMatch, mobileHintVisible = false;
let staticFeedback, staticFeedbackTimer;
let staticRepair, staticRepairTimer;
let lastClockSync = '';
const minOnlinePresentation = 400;
let nextTick = 5;
let localPausedAt, activeCharge, interruptedChargeId;
let powReadinessMatch = '', powReadiness = [null, null];

function audioPosition(seat = aimSeat, arena = practice || local?.arena || state?.arena) {
  const x = arena?.fighters?.[seat]?.x;
  return {x: Number.isFinite(x) ? Math.max(0, Math.min(1, x / WIDTH)) : .5};
}

for (const [cue, selector] of Object.entries({
  'ui-back': '.back, .back-menu, #leave-lobby, #leave-game, #result-back, #exit-cancel, #exit-confirm, #close-help, #setup-picker-close',
  'ui-start': '#quick-play, #room-submit, #practice, #help-practice, #start, #rematch, #arena-enter-fullscreen, #reset, #repeat-shot',
  'ui-panel': '#computer-menu, #local-menu, #create-menu, #join-menu, #setup-advance, #setup-customize, #mobile-powers-toggle, #shot-modifiers-toggle, summary',
  'ui-help': '.how-to',
  'ui-copy': '#copy-code, #copy-link, #share-link',
  'ui-retry': '#retry',
  silent: '#pass-turn, #lobby-confirm',
})) {
  for (const control of document.querySelectorAll(selector)) control.dataset.audioCue = cue;
}


function shotTargets(shot) {
  return shot.targets ?? [{seat: 1 - shot.seat, damage: shot.damage, absorbedDamage: shot.absorbedDamage}];
}

function primaryTarget(shot) {
  return shotTargets(shot).reduce((best, target) => !best ||
    target.damage + (target.absorbedDamage || 0) > best.damage + (best.absorbedDamage || 0) ? target : best, null);
}

function projectileTerrain(before, shot, finalTerrain) {
  if (!Array.isArray(shot.after?.terrainPatch)) return finalTerrain;
  const terrain = before.terrain.slice();
  for (const [column, height] of shot.after.terrainPatch) terrain[column] = height;
  return terrain;
}

function shotMaterialEffects(before, finalTerrain, shots) {
  return shots.map(shot => {
    if (shot.support || shot.teleport) return null;
    const after = {...before, terrain: projectileTerrain(before, shot, finalTerrain), last: shot};
    const material = terrainHit(before, after, {withRadius: true}) ?? surfaceContact(before, shot.impact);
    before = {...after, mapState: shot.after?.mapState ?? before.mapState};
    return material;
  });
}

function decisiveImpact(arena, previous) {
  const shot = arena.last;
  if (!shot || shot.support) return null;
  const fighterKnockout = arena.fighters.findIndex((fighter, seat) => fighter.hp <= 0 && previous.fighters[seat]?.hp > 0);
  if (fighterKnockout >= 0) {
    const fall = shot.falls?.find(entry => entry.seat === fighterKnockout && entry.voidFall);
    const fighter = arena.fighters[fighterKnockout];
    const point = fall ? [fall.fromX, Math.min(HEIGHT, fall.fromY)] : [fighter.x, fighterGround(arena, fighter) - 22];
    return {kind: 'knockout', point, seat: fighterKnockout};
  }
  const missionFinish = arena.outcome === 'missionWon' && previous.outcome !== 'missionWon'
    ? shot.missionHits?.findLast(hit => hit.destroyed) : null;
  if (missionFinish) return {kind: 'knockout', point: [missionFinish.x, missionFinish.y]};
  const target = shotTargets(shot).find(entry => entry.damage >= 30 && arena.fighters[entry.seat]);
  const missionHit = shot.missionHits?.find(hit => hit.damage >= 30);
  if (target) {
    const fighter = arena.fighters[target.seat];
    return {kind: 'critical', point: [fighter.x, fighterGround(arena, fighter) - 22], seat: target.seat};
  }
  if (missionHit) return {kind: 'critical', point: [missionHit.x, missionHit.y]};
  return null;
}

function soundShotLanding(arena, previous, weapon, hit, shieldBlocked, healed = 0, decisive = null) {
  const last = arena.last;
  if (!last || !previous) return;
  const listenerX = audioPosition(aimSeat, arena).x;
  if (last.support) {
    const position = audioPosition(last.support.seat ?? last.seat, arena);
    const effect = last.support.healed > 0 ? 'repair' : last.support.shield > 0 ? 'shield' : 'miss';
    playWeaponSound.event('support-' + effect, {position, listenerX});
    haptics.pulse(effect);
    return;
  }
  if (shieldBlocked) haptics.pulse('shield');
  else if (healed > 0) haptics.pulse('repair');
  else if (last.impact) haptics.pulse('impact');
  const impactX = last.impact?.[0] ?? last.landing?.[0] ?? WIDTH / 2;
  let left = Infinity, right = -Infinity;
  for (let i = 0; i < arena.terrain.length; i++) {
    if (arena.terrain[i] <= previous.terrain[i] + 1) continue;
    const x = i * 4;
    left = Math.min(left, x);
    right = Math.max(right, x);
  }
  const radius = Number.isFinite(left) ? Math.max(Math.abs(impactX - left), Math.abs(right - impactX)) : 0;
  const voidFalls = last.falls?.filter(fall => fall.voidFall) || [];
  let fallen = null;
  for (let seat = 0; seat < arena.fighters.length; seat++) {
    if (voidFalls.some(fall => fall.seat === seat)) continue;
    const fighter = arena.fighters[seat];
    const index = Math.max(0, Math.min(arena.terrain.length - 1, Math.round(fighter.x / 4)));
    const drop = arena.terrain[index] - previous.terrain[index];
    if (drop > (fallen?.drop ?? 10)) fallen = {drop, x: fighter.x};
  }
  const chestReward = last.chestReward ?? (previous.chest?.label && !arena.chest &&
    arena.fighters.every(fighter => fighter.hp >= 20) ? previous.chest.reward : null);
  const chestCollected = Boolean(chestReward);
  const gain = last.chestGain;
  const missionHit = last.missionHits?.[0];
  if (chestCollected) announceSupply(combatName(arena, last.seat) + ' ' + ({
    hp: gain > 0 ? `recuperou +${gain} de vida no baú`
      : gain === 0 ? 'coletou o baú com a vida cheia' : 'coletou um bônus de vida',
    pow: gain > 0 ? `ganhou +${gain} de POW no baú`
      : gain === 0 ? 'coletou o baú com o POW cheio' : 'coletou um bônus de POW',
    kit: 'recarregou Reparo',
    salto: 'recarregou Salto de Vento', forte: 'recarregou Tiro forte',
  }[chestReward] || 'coletou um bônus'));
  playWeaponSound.landing({
    weapon,
    special: last.special,
    listenerX,
    position: {x: Math.max(0, Math.min(1, impactX / WIDTH))},
    decisive: decisive?.kind,
    damagePosition: decisive ? {x: decisive.point[0] / WIDTH}
      : missionHit ? {x: missionHit.x / WIDTH} : audioPosition(primaryTarget(last)?.seat ?? last.seat, arena),
    fallPosition: fallen ? {x: Math.max(0, Math.min(1, fallen.x / WIDTH))} : undefined,
    healPosition: audioPosition(last.seat, arena),
    chestPosition: previous.chest ? {x: Math.max(0, Math.min(1, previous.chest.x / WIDTH))} : undefined,
    radius,
    impact: Boolean(last.impact),
    damage: missionHit ? last.missionHits.reduce((sum, target) => sum + target.damage, 0) : last.damage || 0,
    absorbedDamage: shieldBlocked ? last.absorbedDamage || 0 : 0,
    surface: hit?.material,
    nearMiss: !last.damage && ['short', 'long'].includes(last.feedback),
    feedback: last.feedback,
    craterFall: Boolean(fallen),
    healed,
    chest: chestCollected,
    chestReward,
  });
  for (const fall of voidFalls) {
    playWeaponSound.event('fall-void', {position: {x: Math.max(0, Math.min(1, fall.fromX / WIDTH))}});
  }
  if (last.teleport) {
    playWeaponSound.event(last.teleport.moved ? 'teleport-land' : 'teleport-miss', {
      position: {x: Math.max(0, Math.min(1, last.teleport.moved ? last.teleport.to / WIDTH : impactX / WIDTH))},
    });
  }
  for (const target of shotTargets(last)) {
    if (!(target.damage > 0 || target.absorbedDamage > 0)) continue;
    const defender = arena.fighters[target.seat];
    playWeaponSound.event('character-reaction', {
      character: defender.kit, cue: target.damage >= 25 ? 'heavy' : 'hit',
      position: audioPosition(target.seat, arena),
    });
  }
}

function startCharge() {
  setMobilePowers(false);
  if (mobilePowers.matches) {
    mobileHintVisible = false;
    $('fire-help').hidden = true;
  }
  const arena = practice || local?.arena || state?.arena;
  if (practice) {
    activeCharge = {key: turnKey, chargeId: null};
    playWeaponSound.chargeStart(audioPosition(aimSeat, practice), practice.fighters[aimSeat]?.weapon);
    return true;
  }
  const clock = clockFrame();
  if (clock.paused || clock.preparing || (clock.timed && !clock.seconds) || pending) return false;
  // Só os últimos instantes precisam de uma reserva no servidor.
  const chargeId = !local && clock.remaining <= chargeWindow ? crypto.randomUUID() : null;
  if (!local && state.chargeId) return false;
  if (chargeId && !table.send({type: 'charge', round: state.matchId, chargeId})) return false;
  activeCharge = {key: turnKey, chargeId};
  playWeaponSound.chargeStart(audioPosition(), arena?.fighters[aimSeat]?.weapon);
  $('pass-turn').disabled = true;
  note('turn-banner');
  return true;
}

function discardCharge() {
  const charge = activeCharge;
  activeCharge = null;
  playWeaponSound.chargeEnd(false);
  if (!charge || charge.key !== turnKey) return;
  if (!charge.chargeId || state.arena?.outcome !== null) return;
  if (!connected || state.pause?.active) interruptedChargeId = charge.chargeId;
  else if (!state.windJumpRetry || table.serverNow < state.deadline) {
    send('cancelCharge', {chargeId: charge.chargeId, round: state.matchId});
  }
}

function announceTurn(label, rival) {
  if (mobilePowers.matches) return;
  clearTimeout(turnBannerTimer);
  $('turn-banner').toggleAttribute('data-rival', rival);
  note('turn-banner', label);
  turnBannerTimer = setTimeout(() => note('turn-banner'), 1300);
}

function clockFrame() {
  const now = Date.now();
  if (local) {
    const unavailable = $('shot-form').inert || $('exit-dialog').open || document.hidden;
    if (unavailable) localPausedAt ??= now;
    else if (localPausedAt !== undefined) {
      localUnlockAt += now - localPausedAt;
      localPausedAt = undefined;
    }
  }
  const paused = local ? localPausedAt !== undefined :
    !connected || state.pause?.active || activeCombatants({players: state.players, data: state}).some(p => !p.online);
  const unlockAt = local ? localUnlockAt : (state.unlockAt || 0);
  const deadline = local ? localUnlockAt + turnDuration : state.deadline;
  const time = local ? (localPausedAt ?? now) : table?.serverNow ?? now;
  const retry = !local && Boolean(state.windJumpRetry);
  // Fora da tentativa extra, a reserva não muda os 20 s que aparecem no mostrador.
  const timed = Number.isFinite(deadline);
  const remaining = timed ? (retry ? deadline : unlockAt + turnDuration) - time : Infinity;
  return {paused, timed, retry, remaining, preparing: time < unlockAt, expired: timed && time >= deadline,
    seconds: Math.max(0, Math.ceil(remaining / 1000))};
}

function usesEasyPacing() {
  return local?.computer && local.difficulty === 'easy';
}

function updateTurnClock(arena, match, animating) {
  clearTimeout(turnTimer);
  const presentation = usesEasyPacing() ? easyTurnPacing(arena.last).preparation : turnPresentation;
  const key = match + ':' + arena.shot;
  if (key !== turnKey || clockTurn !== arena.turn) {
    clockTurn = arena.turn;
    aimDirection = undefined;
    if (turnKey === match + ':' + (arena.shot - 1) && ['pass', 'timeout'].includes(arena.last?.reason)) {
      playWeaponSound.event(arena.last.reason === 'timeout' ? 'turn-timeout' : 'turn-pass', {
        position: audioPosition(arena.last.seat, arena),
      });
    }
    turnKey = key;
    turnHighlightAt = performance.now();
    supportComboNotice = '';
    nextTick = 5;
    for (const layer of actorLayers) layer.step = null;
    playWeaponSound.chargeEnd(false);
    activeCharge = null;
    turnReady = false;
    clearTimeout(turnBannerTimer);
    note('turn-banner');
    if (local) {
      localPausedAt = undefined;
      localUnlockAt = Date.now() + (arena.shot > 0 && !reduced.matches ? presentation : 0);
    }
  }
  const finished = arena.outcome !== null;
  const clock = !practice && !finished ? clockFrame() : null;
  const portrait = $('turn-portrait');
  const actor = animating ? arena.last.seat : arena.turn;
  $('game').style.setProperty('--arena-turn-accent', fighterColor(arena, actor));
  const kit = arena.fighters[actor].kit;
  if (portrait.dataset.kit !== kit) {
    portrait.dataset.kit = kit;
    portrait.src = './art/' + kit + '.png';
  }
  portrait.hidden = finished && !animating;
  const dial = $('turn-clock'), pass = $('pass-turn');
  dial.hidden = !clock?.timed || animating;
  if (!clock) {
    pass.hidden = true;
    note('turn-banner');
    const practiceLabel = arena.precision ? 'Precisão' : 'Treino livre';
    text('turn', animating ? 'Disparo em andamento' : finished ? 'Duelo encerrado' : practiceLabel);
    return true;
  }

  const {paused, preparing, timed, retry, seconds, remaining} = clock;
  const ownTurn = local ? !local.computer || arena.turn === 0 : arena.turn === state.seat;
  const character = combatName(arena, arena.turn);
  const label = ownTurn && (!local || local.computer) ? 'Sua vez · ' + character : 'Vez de ' + character;
  const holding = Boolean(activeCharge);
  const reserved = !local && state.chargeId && !clock.expired;
  const closing = !seconds && (holding || reserved);
  const waiting = paused || animating || preparing || Boolean(pending) || (ownTurn && reserved && !holding);
  const ready = !waiting && (!timed || seconds > 0);
  if (!ready) note('turn-banner');
  else if (!turnReady) {
    turnReady = true;
    announceTurn(label, !ownTurn);
    if (ownTurn) playWeaponSound.event('turn-start', {position: audioPosition(arena.turn, arena)});
  }
  const status = animating ? 'Disparo em andamento' :
    paused ? local ? 'Pausa' : !connected ? 'Reconectando…' : 'Aguardando reconexão' :
    preparing ? 'A seguir: ' + character :
    pending ? 'Confirmando…' : closing && holding ? 'Solte para disparar' :
    reserved && !holding ? 'Finalizando carga' :
    !seconds ? 'Tempo encerrado' : retry ? (ownTurn ? 'Refaça o Salto de Vento' : 'Aguardando Salto de Vento') : label;
  text('turn', status);
  pass.hidden = !timed || !mobilePowers.matches && (!ownTurn || animating || preparing || !seconds);
  pass.disabled = !ownTurn || !ready || holding || retry;
  if (!dial.hidden) {
    const phase = paused ? 'pause' : preparing ? 'next' : closing ? 'charge' : 'active';
    const countdown = preparing ? Math.ceil((remaining - turnDuration) / 1000) : seconds;
    const value = paused ? 'Ⅱ' : closing ? '✓' : String(countdown);
    const low = phase === 'active' && seconds <= 5 && seconds > 0;
    if (low && ready && ownTurn && seconds <= nextTick && !$('exit-dialog').open && !$('help-dialog').open) {
      nextTick = seconds - 1;
      playWeaponSound.event('clock-warning', {seconds, position: audioPosition(arena.turn, arena)});
    }
    const changed = $('turn-time').textContent !== value || dial.dataset.phase !== phase;
    if (changed) {
      dial.dataset.phase = phase;
      dial.toggleAttribute('data-low', low);
      text('turn-time', value);
      $('turn-time').setAttribute('aria-label', paused ? 'Pausa' : closing ? status :
        (preparing ? 'Próxima vez em ' : 'Tempo para jogar: ') + value + ' s');
      const portion = preparing ? Math.min(1, (remaining - turnDuration) / Math.max(1, presentation))
        : retry ? Math.max(0, Math.min(1, remaining / chargeWindow)) : seconds * 1000 / turnDuration;
      $('turn-ring').style.strokeDashoffset = String(paused || closing ? 0 : 100 * (1 - portion));
    }
  }

  turnTimer = setTimeout(() => {
    if (activeScreen !== 'game' || turnKey !== key) return;
    const next = clockFrame();
    if (flight && finishTurnPresentation && !next.preparing && !next.paused) {
      finishTurnPresentation();
      return;
    }
    if (next.retry && next.expired && !next.paused && activeCharge) cancelCharge();
    if (!flight && next.expired && !next.paused && !activeCharge) {
      if (local) advanceLocalTurn('timeout');
      else if (lastClockSync !== key && !pending) {
        lastClockSync = key;
        table?.resume();
        render();
      }
      return;
    }
    if (!flight && (next.paused !== paused || next.preparing !== preparing)) {
      render();
      if (local?.computer) scheduleComputer();
      return;
    }
    updateTurnClock(arena, match, Boolean(flight));
  }, !local && preparing ? Math.min(100, Math.max(1, remaining - turnDuration))
    : remaining > 0 ? Math.min(200, (remaining % 1000 || 1000) + 1) : 200);
  return ready || (!waiting && holding && (!retry || !clock.expired));
}

function advanceLocalTurn(reason) {
  if (!local || local.arena.outcome !== null) return;
  const previous = local.arena;
  cancelCharge();
  local.arena = passTurn(previous, reason);
  render(previous);
  scheduleComputer();
}

const powerReadyText = {
  brisa: 'Calmaria · tiro sem vento',
  duna: 'Escavação · cratera maior',
  casca: 'Casulo · protege após o tiro',
  lumo: 'Pulso · raio maior, dano máximo menor',
  nevoa: 'Contravento · inverte o vento',
};

function show(screen) {
  const previousScreen = activeScreen;
  if (screen !== 'lobby' && previousScreen === 'lobby') rosterPreview.close();
  if (screen === 'setup' && previousScreen !== 'setup') {
    setupMenuTrigger = previousScreen === 'menu' && $('menu').contains(document.activeElement)
      ? document.activeElement : null;
  }
  if (screen !== 'game' && activeScreen === 'game') {
    endHudTrial();
    if ($('hud-preferences').open) $('hud-preferences').close();
    resetPerformance('');
    tacticalMap.close();
    resetTacticalCamera();
    $('game').removeAttribute('data-flight');
    finishTurnPresentation = null;
    playWeaponSound.chargeEnd(false);
    playWeaponSound.flightStop();
    playWeaponSound.setBattleActive(false);
    playWeaponSound.stopAll();
    endMapDrag();
    cancelCharge();
    aimFrame = null;
    airborneArena = null;
    clearTimeout(ambientFrame);
    previewCanvas.hidden = true;
    clearTimeout(supplyTimer);
    note('supply-notice');
    hideCombatCue();
  }
  if (screen === 'menu' && fullscreenSession) {
    fullscreenSession = false;
    if (document.fullscreenElement === arenaMain) document.exitFullscreen().catch(() => {});
  }
  activeScreen = screen;
  if (screen === 'setup') updateMapPreview();
  for (const id of screens) $(id).hidden = id !== screen;
  if (screen === 'setup' && previousScreen !== 'setup') {
    $('setup-title').tabIndex = -1;
    $('setup-title').focus();
  } else if (screen === 'menu' && previousScreen === 'setup') {
    const target = setupMenuTrigger?.getClientRects().length ? setupMenuTrigger
      : document.querySelector('#arco-play-menu > summary');
    target?.focus();
    setupMenuTrigger = null;
  }
  document.querySelector('main').classList.toggle('playing', screen === 'game');
  playWeaponSound.setMenuActive(screen === 'menu');
  syncFullscreen();
  if (screen !== previousScreen) syncMenuResume();
}

function note(id, value = '') {
  text(id, value);
  $(id).hidden = !value;
}

function windReading(value) {
  return value === 0 ? '0' : (value > 0 ? '→ ' : '← ') + Math.abs(value);
}

function windDescription(value) {
  return value === 0 ? 'sem vento' : Math.abs(value) + (value > 0 ? ' para a direita' : ' para a esquerda');
}

function showWind(arena) {
  text('wind-direction', arena.wind === 0 ? '' : arena.wind > 0 ? '→' : '←');
  text('wind-intensity', (arena.wind === 0 ? '' : ' ') + Math.abs(arena.wind));
  $('wind').setAttribute('aria-label', 'Vento atual, ' + windDescription(arena.wind));
  // turnWind registra o vento ambiente, antes de Calmaria ou Contravento.
  const previous = arena.last?.turnWind;
  note('wind-previous', Number.isFinite(previous) ? 'Anterior ' + windReading(previous) : '');
  if (Number.isFinite(previous)) {
    $('wind-previous').setAttribute('aria-label', 'Vento anterior, ' + windDescription(previous));
  }
}

function announceSupply(message, duration = 2000) {
  clearTimeout(supplyTimer);
  note('supply-notice', message);
  supplyTimer = setTimeout(() => note('supply-notice'), duration);
}

function announceRepair(arena, seat, amount) {
  announceSupply(`${combatName(arena, seat)} usou Reparo e recuperou +${amount} de vida`);
  playWeaponSound.event('repair', {position: audioPosition(seat, arena)});
}

function drawSupportProjectile(ctx, {point: [x, y], tail, special}, unitX, unitY) {
  const repair = special === 'reparoAliado';
  ctx.save();
  ctx.strokeStyle = repair ? '#a8f2b4' : '#a4eaff';
  ctx.lineWidth = 2 * unitY;
  ctx.beginPath();
  ctx.moveTo(...tail);
  ctx.lineTo(x, y);
  ctx.stroke();
  ctx.translate(x, y);
  ctx.scale(unitX, unitY);
  ctx.fillStyle = '#183b42';
  ctx.beginPath();
  ctx.arc(0, 0, 8, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-4, 0);
  ctx.lineTo(4, 0);
  if (repair) {
    ctx.moveTo(0, -4);
    ctx.lineTo(0, 4);
  } else {
    ctx.lineTo(0, 4);
    ctx.closePath();
  }
  ctx.stroke();
  ctx.restore();
}

function hudFrame(box) {
  const readout = arenaReadout.getBoundingClientRect();
  const actions = battleHud.getBoundingClientRect();
  const controlTop = hudControls.reduce((top, control) => {
    const rect = control.getBoundingClientRect();
    return rect.height ? Math.min(top, rect.top) : top;
  }, actions.height ? actions.top : box.bottom);
  const missionVisible = !$('mission-status').hidden;
  const top = Math.max(.04, Math.min(missionVisible ? .54 : .42, (readout.bottom - box.top + 6) / box.height));
  const bottom = Math.max(top + (missionVisible ? .24 : .29),
    Math.min(.97, (controlTop - box.top - 6) / box.height));
  const left = Math.max(.025, Math.min(.08, (readout.left - box.left) / box.width));
  let right = 1 - Math.max(.025, Math.min(.08, (box.right - readout.right) / box.width));
  if (desktopPowerRail.matches) {
    const rail = projectilePowers.getBoundingClientRect();
    if (rail.height && rail.top < box.top + bottom * box.height && rail.left > box.left + box.width * .6) {
      right = Math.min(right, (rail.left - box.left - 6) / box.width);
    }
  }
  return {left, top, right, bottom};
}

function drawHighShotMarkers(ctx, {point, rays = []}, view, box, unitX, unitY, safe) {
  const left = safe.left * box.width, right = safe.right * box.width;
  const top = safe.top * box.height, bottom = safe.bottom * box.height;
  const labels = ['C', '−', '+'];
  const marks = [];
  const margin = rays.length ? 17 : 12;
  for (const [index, [worldX, worldY]] of [...rays.map(ray => ray.point), point].entries()) {
    if (worldX < 0 || worldX > WIDTH) continue;
    const screenX = (worldX - view.x) / unitX, screenY = (worldY - view.y) / unitY;
    if (screenX >= left && screenX <= right && screenY >= top && screenY <= bottom) continue;
    const x = Math.min(right - margin, Math.max(left + margin, screenX));
    const y = Math.min(bottom - margin, Math.max(top + margin, screenY));
    const angle = Math.atan2(screenY - y, screenX - x) + Math.PI / 2;
    const nearby = marks.find(mark => Math.hypot(mark.x - x, mark.y - y) < 28);
    const label = rays.length ? labels[index] : '';
    if (nearby) nearby.label += label;
    else marks.push({x, y, angle, label});
  }
  for (const mark of marks) drawHighShotMarker(ctx, mark, view, unitX, unitY);
}

function drawHighShotMarker(ctx, {x, y, angle, label}, view, unitX, unitY) {
  ctx.save();
  ctx.translate(view.x + x * unitX, view.y + y * unitY);
  ctx.scale(unitX, unitY);
  ctx.fillStyle = '#182f2a';
  ctx.strokeStyle = '#ffe6a5';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(0, 0, 10, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  if (label) {
    ctx.fillStyle = '#ffe6a5';
    ctx.font = 'bold 9px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, 0, 0);
  }
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.rotate(angle);
  if (label) ctx.translate(0, -11);
  ctx.beginPath();
  ctx.moveTo(-4, 1);
  ctx.lineTo(0, -4);
  ctx.lineTo(4, 1);
  if (!label) {
    ctx.moveTo(0, -4);
    ctx.lineTo(0, 5);
  }
  ctx.stroke();
  ctx.restore();
}

function hideCombatCue() {
  clearTimeout(combatCueTimer);
  $('combat-cue-content').hidden = true;
}

function announceCombatCue(id, label, color) {
  const cue = $('combat-cue');
  const content = $('combat-cue-content');
  const pow = id === 'pow';
  const duration = pow ? (touchScreen.matches ? 1100 : 760) : 620;
  const damageBonus = SHOT_MODIFIERS.some(modifier => modifier.id === id && modifier.bonus);
  const icon = $('combat-cue-icon');
  cue.toggleAttribute('data-pow', pow);
  cue.style.setProperty('--cue-color', color);
  cue.style.setProperty('--cue-duration', `${duration}ms`);
  $('combat-cue-pow-art').hidden = !pow;
  icon.hidden = pow;
  if (!pow) setPowerIcon(icon, damageBonus ? 'dano' : id);
  text('combat-cue-name', label);
  content.hidden = false;
  combatCueTimer = setTimeout(hideCombatCue, duration);
}

function paintArmedShot(ctx, special, facing, actor, spriteY, unitX, unitY) {
  const modifier = SHOT_MODIFIERS.find(item => item.id === special);
  if (!modifier) return;
  const x = actor.x + facing * 29 * unitX;
  const y = actor.y - 58 * spriteY;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(unitX, unitY);
  ctx.fillStyle = '#20222aef';
  ctx.strokeStyle = modifier.bonus ? '#ffd374' : '#8bdbea';
  ctx.beginPath();
  ctx.roundRect(-15, -13, 30, 26, 6);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#fff4d1';
  ctx.font = '800 12px system-ui';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(modifier.icon, 0, 0);
  ctx.restore();
}

function announceChest({reward}) {
  playWeaponSound.event('chest-spawn');
  announceSupply(reward === 'hp' ? 'Acerte o baú para ganhar até +10 de vida'
    : reward === 'pow' ? 'Acerte o baú para ganhar até +30 de POW' : 'Acerte o baú para recarregar um item');
}

function announceChestExpiration(arena, previous) {
  if (previous?.chest && !arena.chest && !arena.last?.chestReward && arena.outcome === null &&
      arena.fighters.some(({hp}) => hp > 0 && hp < 20)) {
    announceSupply('Baú fechado. O bônus exige pelo menos 20 PV de cada combatente vivo após o impacto.', 3500);
  }
}

function inviteUrl() {
  return location.origin + location.pathname + '#' + code;
}

function setRoomHash(value = '') {
  history.replaceState(null, '', location.pathname + location.search + (value ? '#' + value : ''));
}

for (const scope of ['setup', 'opponent', 'lobby', 'practice']) {
  const kit = $(scope + '-kit'), power = $(scope + '-power');
  kit.replaceChildren(...Object.entries(KITS).map(([id, item]) => new Option(item.name, id)));
  power.replaceChildren(...Object.entries(POWERS).map(([id, item]) => new Option(item.name, id)));
}
for (const id of ['lobby-kit', 'lobby-power']) {
  $(id).prepend(new Option('Escolha', ''));
  $(id).options[0].disabled = true;
}
$('opponent-kit').value = $('opponent-power').value = 'casca';
let quickChoice = {};
try { quickChoice = JSON.parse(localStorage.getItem('arco_quick_choice') || '{}') || {}; } catch {}
let previousQuickDraw = {};
try { previousQuickDraw = JSON.parse(localStorage.getItem('arco_quick_draw') || '{}') || {}; } catch {}
if (Object.hasOwn(KITS, quickChoice.kit)) $('setup-kit').value = quickChoice.kit;
if (Object.hasOwn(POWERS, quickChoice.power)) $('setup-power').value = quickChoice.power;

function showLobbySpecializations(weapon, selected) {
  const menu = $('lobby-specialization');
  const choices = WEAPON_SPECIALIZATIONS[weapon] ?? {};
  const savedWeapon = state?.weapons?.[state.seat] || 'tijolo';
  const keepStandard = weapon === savedWeapon && !weaponSpecialization(weapon, state?.specializations?.[state.seat]);
  if (menu.dataset.weapon !== weapon || menu.dataset.standard !== String(keepStandard)) {
    const options = Object.entries(choices).map(([id, choice]) => new Option(choice.name, id));
    if (keepStandard) options.unshift(new Option('Arma padrão', ''));
    menu.replaceChildren(...options);
    menu.dataset.weapon = weapon;
    menu.dataset.standard = String(keepStandard);
  }
  menu.value = weaponSpecialization(weapon, selected) ? selected : keepStandard ? '' : Object.keys(choices)[0] ?? '';
  text('lobby-specialization-detail', weaponSpecialization(weapon, menu.value)?.detail ?? '');
  return menu.value || null;
}

function renderLobby() {
  const lobby = $('lobby');
  const lead = Boolean(state?.leaderId && state.leaderId === identity?.id);
  const saved = attempt?.saved;
  const host = state ? lead : attempt?.create ||
    Boolean(saved?.leaderId && saved.leaderId === saved.identity?.id);
  const role = host ? 'host' : 'guest';
  if (lobby.dataset.lobbyRole !== role) lobby.dataset.lobbyRole = role;
  show('lobby');
  const ready = Boolean(state && code && connected);
  text('room-code', code || '—');
  text('room-status', ready ? 'Conectado' : state ? 'Reconectando…' : 'Conectando à sala…');
  $('room-status').dataset.state = ready ? 'ready' : 'pending';
  for (const id of ['copy-code', 'share-link', 'copy-link']) $(id).disabled = !ready;
  const seats = state?.players.flatMap((player, seat) => player.left ? [] : [seat]) ?? [];
  const players = seats.map(seat => state.players[seat]);
  const chosen = seats.every(seat => state.kits[seat]);
  const confirmedSeats = !state?.loadout || seats.every(seat => state.loadoutReady[seat]);
  text('lobby-title', players.length < 2 ? 'Aguardando jogadores' : 'Preparar partida');
  const teams = state?.mode === 'duplas';
  const mission = state?.mode === 'coop' ? MISSIONS[state.map] : null;
  const format = mission ? 'Cooperativo' : teams ? 'Duplas 2×2' : 'Todos contra todos';
  note('lobby-mission-objective', mission ? mission.name + ' · ' + mission.objective : '');
  note('lobby-match-summary', state?.map ? `${MAPS[state.map]?.name || state.map} · ${ruleName(state.rule)} · ${format} · ${players.length} de 4 jogadores` +
    (state.classicAim ? ' · Mira clássica' : '') + (teams && state.friendlyFire ? ' · Dano entre aliados' : '') +
    (state.itemCombos ? ' · Dois apoios por turno' : '') : '');
  const rows = players.map((player, i) => {
    const row = document.createElement('li');
    row.className = 'lobby-player';
    const info = document.createElement('div');
    info.className = 'player-info';
    const name = document.createElement('strong');
    name.textContent = player.name + (player.id === identity?.id ? ' (você)' : '');
    const detail = document.createElement('small');
    const seat = seats[i];
    const kit = KITS[state.kits[seat]];
    const power = POWERS[state.powers?.[seat] || state.kits[seat]];
    const weaponId = state.weapons?.[seat] || 'tijolo';
    const weapon = WEAPONS[weaponId];
    const specialization = weaponSpecialization(weaponId, state.specializations?.[seat]);
    detail.textContent = [teams ? teamName(i) : null, playerPresenceLabel(player), state.loadout
      ? state.loadoutReady[seat] ? 'Pronto' : 'Escolhendo' : null, kit?.name, power?.name,
      kit && weapon?.name, kit && specialization?.name].filter(Boolean).join(' · ');
    const avatar = document.createElement('span');
    avatar.className = 'player-avatar';
    avatar.setAttribute('aria-hidden', 'true');
    if (kit) avatar.append(setupArt('kit', state.kits[seat], kit));
    else avatar.textContent = String(i + 1);
    row.style.setProperty('--lobby-player-color', teams ? teamColors[teamForSeat(i)] : rosterColors[i]);
    info.append(name, detail);
    row.append(avatar, info);
    return row;
  });
  $('roster').replaceChildren(...rows);
  const hasLoadout = Boolean(state?.loadout);
  const confirmed = hasLoadout && state.loadoutReady[state.seat];
  const kit = state?.kits[state.seat] || (hasLoadout ? 'brisa' : '');
  const savedLoadout = {kit, power: state?.powers?.[state.seat] || kit,
    weapon: state?.weapons?.[state.seat] || 'tijolo',
    specialization: state?.specializations?.[state.seat] ?? null,
    supportItems: state?.supportItems?.[state.seat] || DEFAULT_SUPPORT_ITEMS};
  const choices = hasLoadout && !confirmed
    ? (lobbyDraft ??= {...savedLoadout, supportItems: [...savedLoadout.supportItems]}) : savedLoadout;
  rosterPreview.update({kit: choices.kit, weapon: choices.weapon});
  const readyToStart = ready && players.length >= (teams ? 4 : 2) && players.every(p => p.online) && chosen && confirmedSeats;
  const showStart = lead && (!hasLoadout || confirmed);
  text('start', 'Iniciar partida');
  $('start').hidden = !showStart;
  $('start').disabled = !readyToStart || Boolean(pending);
  $('lobby-kit').value = choices.kit;
  $('lobby-power').value = choices.power;
  $('lobby-weapon').value = choices.weapon;
  $('lobby-loadout').disabled = !ready || Boolean(pending) || confirmed;
  $('lobby-kit').disabled = $('lobby-loadout').disabled;
  $('lobby-power').disabled = $('lobby-kit').disabled || !choices.kit;
  $('lobby-weapon').disabled = $('lobby-power').disabled;
  $('lobby-specialization').disabled = $('lobby-weapon').disabled;
  choices.specialization = showLobbySpecializations(choices.weapon, choices.specialization);
  choiceRefreshers.lobby();
  $('lobby-support').hidden = !hasLoadout;
  $('lobby-confirm').hidden = !hasLoadout;
  $('lobby-confirm').disabled = !ready || Boolean(pending) || !confirmed && choices.supportItems.length !== 3;
  text('lobby-confirm', pending?.type === 'kit' && !confirmed ? 'Confirmando…' : confirmed ? 'Editar escolhas' : 'Confirmar escolhas');
  $('lobby-confirm').classList.toggle('sec', Boolean(confirmed));
  for (const input of $('lobby-items').querySelectorAll('input')) {
    input.closest('label').hidden = !availableSupport(state ?? {}, input.value);
    input.checked = choices.supportItems.includes(input.value);
    input.disabled = !input.checked && choices.supportItems.length >= 3;
  }
  text('lobby-support-count', choices.supportItems.length + ' de 3');
  note('lobby-support-summary', hasLoadout ? SUPPORT_ITEMS.filter(item => choices.supportItems.includes(item.id))
    .map(item => item.name).join(' · ') : '');
  text('start-hint', lobbyChoiceNotice || (pending?.type === 'kit' ? 'Salvando suas escolhas…'
    : !ready ? '' : teams && players.length < 4 ? 'As duplas precisam de quatro pessoas para começar.'
    : players.length < 2 ? 'Convide um amigo para começar.'
    : players.some(p => !p.online) ? 'Aguarde a reconexão.'
    : !confirmedSeats ? 'Todos precisam confirmar suas escolhas.'
    : !chosen ? 'Escolham um personagem.' : lead ? (players.length < 4 ? 'Você pode iniciar agora ou convidar mais pessoas.' : '') : 'Aguarde o líder iniciar.'));
}

const supportId = id => id === 'item-reparo' ? 'reparo' : id === 'item-salto-vento' ? 'saltoVento'
  : [...modifierControls].find(([, control]) => control.id === id)?.[0];

function selectedSupportItems() {
  return specialBoxes.flatMap(id => {
    const input = $(id);
    const item = input.checked && !input.disabled && supportId(id);
    return item ? [item] : [];
  });
}

const supportName = id => SUPPORT_ITEMS.find(item => item.id === id)?.name ?? id;
function ownWindJumpRetry() {
  if (local || practice || state?.arena?.turn !== state?.seat) return null;
  return state?.windJumpRetry;
}

function shotOptions() {
  const angle = Number($('angle').value), power = Number($('power').value);
  if (practice?.precision) return {angle, power, move: 0, skill: false};
  const retryItems = ownWindJumpRetry();
  const items = retryItems ?? selectedSupportItems();
  return {angle, power, move: movement, skill: !retryItems && $('skill').checked && !$('skill').disabled,
    ...(items.length > 1 ? {items} : {item: items[0] ?? null}), pow: !retryItems && Boolean($('use-pow')?.checked),
    ...(aimDirection === undefined ? {} : {direction: aimDirection})};
}

function combatName(arena, seat) {
  const kit = arena.fighters[seat].kit;
  const name = KITS[kit].name;
  if (arena.fighters.length > 2 && state?.players[seat]) {
    const player = state.players[seat];
    return state.players.some(other => other !== player && other.name === player.name)
      ? player.name + ' (' + (seat + 1) + ')' : player.name;
  }
  return arena.fighters.some((fighter, i) => i !== seat && fighter.kit === kit) ? name + ' ' + (seat + 1) : name;
}

// Durante a mira, cada gesto atualiza só a pequena camada do personagem.
function placeActor(layer, x, y, size, ratio) {
  const {node, pen} = layer;
  const span = 96;
  const side = Math.round(span * size);
  const pixels = Math.round(side * ratio);
  if (node.width !== pixels || node.height !== pixels) {
    node.width = node.height = pixels;
    node.style.width = node.style.height = side + 'px';
    pen.imageSmoothingQuality = 'medium';
    pen.setTransform(pixels / span, 0, 0, pixels / span, 0, 0);
  }
  layer.x = x;
  layer.y = y;
  layer.size = size;
  node.style.transform = 'translate(' + Math.round(x - side / 2) + 'px,' + Math.round(y - 78 * side / span) + 'px)';
  node.hidden = false;
}

function paintActor(layer, now) {
  const {pen, fighter, options, step} = layer;
  let stride = null, dx = 0, dy = 0;
  if (step) {
    const t = (now - step.start) / (step.impulse ? 260 : 205);
    if (t >= 1 || reduced.matches || mapDrag) layer.step = null;
    else {
      stride = t;
      const remaining = step.impulse ? 1 - t * t * (3 - 2 * t) : (1 - t) ** 2;
      dx = step.dx * remaining;
      dy = step.dy * remaining - (step.impulse ? 12 * Math.sin(Math.PI * t) : 0);
    }
  }
  const charge = options.active && $('shot-form').hasAttribute('data-charging') ? Number($('power').value) / 100 : 0;
  pen.clearRect(0, 0, 96, 96);
  pen.save();
  pen.translate(48 + dx, 78 + dy);
  if (options.turnColor) {
    const pulse = reduced.matches ? 0 : Math.max(0, 1 - (now - turnHighlightAt) / 440);
    pen.beginPath();
    pen.ellipse(0, -1, 22 + pulse * 9, 6 + pulse * 3, 0, 0, Math.PI * 2);
    pen.strokeStyle = '#182923';
    pen.lineWidth = 6;
    pen.stroke();
    pen.strokeStyle = options.turnColor;
    pen.lineWidth = 2.8 + pulse * 1.8;
    pen.stroke();
  }
  drawCharacter(pen, fighter, 0, {...options, now, stride, charge,
    compact: options.compact || arenaPerformance.level > 0, direction: step?.direction});
  if (stride !== null && step.impulse) {
    drawFighterPower(pen, {special: 'salto', x: 0, y: 0, direction: step.direction, phase: 'moving',
      elapsed: now - step.start, compact: true});
  }
  if (charge > .04 && !reduced.matches) {
    const angle = options.angle * Math.PI / 180;
    const facing = options.facing;
    const x = facing * (9 + 15 * Math.cos(angle)), y = -21 - 15 * Math.sin(angle);
    if (!paintWeaponGesture(pen, {weapon: fighter.weapon, x, y, facing, angle: options.angle, charge,
      compact: touchScreen.matches || arenaPerformance.level >= 2})) {
      paintPowerArt(pen, {special: 'charge', x, y, charge});
    }
  }
  pen.restore();
}

function fitArenaCamera(arena, view, safe, box, {impact, projectile, guide, stillImpact} = {}) {
  const affected = impact || stillImpact
    ? [...shotTargets(arena.last), ...(arena.last.missionStrike?.hits ?? [])] : [];
  const group = Boolean(arena.mission) || arena.fighters.length > 2;
  const positions = arena.fighters.flatMap((fighter, seat) => {
    if (arena.precision && seat !== 0) return [];
    if (group && !fighter.hp && !affected.some(target => target.seat === seat) &&
        !((impact || stillImpact) && arena.last?.falls?.some(fall => fall.seat === seat))) return [];
    const x = (seat === arena.turn ? projectile?.muzzleX ?? guide?.x : null) ?? fighter.x;
    return [[x, Math.min(HEIGHT, impact?.fighters[seat]?.y ?? fighterGround(arena, fighter, x))]];
  });
  const impactPoint = (impact || stillImpact) && ((impact?.decisive ?? staticFeedback?.decisive)?.point ?? arena.last.impact);
  const objective = arena.precision ? PRECISION_CHALLENGES[arena.map]
    : !projectile && !impact ? missionTargets(arena)[0] : null;
  // The turn ring extends 34 sprite units with its largest pulse and outline.
  const fighterHalfWidth = portraitArena.matches
    ? Math.max(16, 36 * arenaCharacterScale(box.height) * WIDTH / box.width) : 16;
  return frameCombatCamera(view, {positions, safe,
    point: projectile?.cameraPoint ?? projectile?.point ?? (impactPoint || (objective && [objective.x, objective.y])),
    keepPoint: Boolean(impactPoint),
    fighterHalfWidth, fighterHeight: Math.min(70, 43 + 22 * HEIGHT / box.height)});
}

function arenaCharacterScale(height) {
  return height < 520 ? Math.min(.78, height / HEIGHT) : height / HEIGHT;
}

function drawArena(arena, projectile = null, guide = null, ghost = null, impact = null, camera = null, settleView) {
  const performanceLevel = arenaPerformance.level;
  const performanceCompact = performanceLevel >= 2;
  const box = canvas.getBoundingClientRect();
  if (!box.width || !box.height) return;
  const pixelRatio = Math.min(window.devicePixelRatio || 1, touchScreen.matches ? 1.5 : 2);
  const width = Math.round(box.width * pixelRatio);
  const height = Math.round(box.height * pixelRatio);
  if (canvas.width !== width || canvas.height !== height) {
    canvas.width = width;
    canvas.height = height;
  }
  let view = camera ?? visibleArena();
  const stillImpact = !impact && !projectile && staticFeedback?.shot === arena.shot && arena.last;
  const safe = hudFrame(box);
  const hudBottom = safe.top * box.height;
  const safeBottom = safe.bottom * box.height;
  const automaticFrame = !manualCamera && tacticalZoom === 1 && (arena.outcome === null || stillImpact);
  if (projectile || impact || automaticFrame) {
    view = fitArenaCamera(arena, view, safe, box, {impact, projectile, guide, stillImpact});
  }
  if (settleView) view = settleView(view, safe, box);
  if (impact && !reduced.matches && performanceLevel === 0 &&
      (arena.last.damage >= 24 || arena.last.special === 'pow')) {
    const shake = Math.max(0, 1 - impact.elapsed / 140) * (touchScreen.matches ? .65 : 1.3);
    view = {...view, x: view.x - Math.sin(impact.elapsed / 12) * shake,
      y: view.y - Math.cos(impact.elapsed / 14) * shake * .45};
  }
  const {scaleX, scaleY} = view;
  const theme = document.documentElement.dataset.theme;
  const dark = theme === 'dark' || !theme && matchMedia('(prefers-color-scheme: dark)').matches;
  const landscape = landscapeFrame({width, height, terrain: arena.terrain, map: arena.map,
    mapSeed: arena.mapSeed, dark, revision: arena.terrainRevision});
  ctx.setTransform(width / WIDTH, 0, 0, height / HEIGHT, 0, 0);
  ctx.fillStyle = '#263a30';
  ctx.fillRect(0, 0, WIDTH, HEIGHT);
  ctx.scale(scaleX, scaleY);
  ctx.translate(-view.x, -view.y);
  drawLandscapeLayers(ctx, landscape, view, {depth: !reduced.matches && performanceLevel === 0});
  const hideAir = reduced.matches || performanceCompact || (arena.outcome !== null && !impact);
  drawMapFeatures(ctx, arena, impact?.elapsed, !hideAir && performanceLevel === 0,
    hideAir || performanceLevel > 0 ? undefined : view);
  // A camada de ambiente acompanha o mapa por CSS, sem recalcular as partículas.
  if (air.scale !== scaleX || air.scaleY !== scaleY || air.x !== view.x || air.y !== view.y) {
    airCanvas.style.transform = `scale(${scaleX},${scaleY}) translate(${-view.x / WIDTH * 100}%,${-view.y / HEIGHT * 100}%)`;
    air.scale = scaleX;
    air.scaleY = scaleY;
    air.x = view.x;
    air.y = view.y;
  }
  if (airCanvas.hidden !== hideAir) airCanvas.hidden = hideAir;
  if (airCanvas.hidden && arena.map === 'conves' && arena.mapSeed != null) drawPennant(ctx, arena.wind, 0);
  if ((projectile || impact) && canAnimateAir()) refreshAir(arena, performance.now(), true);
  // Keep the sprites and badges proportional when the landscape stage is unusually wide.
  const characterScale = arenaCharacterScale(box.height);
  const spriteX = characterScale * WIDTH / box.width;
  const spriteY = characterScale * HEIGHT / box.height;
  const unitX = WIDTH / (box.width * scaleX);
  const unitY = HEIGHT / (box.height * scaleY);
  const powerView = {unitX, unitY, compact: touchScreen.matches || box.height < 460 || performanceCompact, reducedMotion: reduced.matches};
  drawMissionObjectives(ctx, arena, unitX, unitY, impact || (stillImpact && arena.last.missionStrike));
  drawPrecisionTarget(ctx, arena, unitX, unitY);
  const openedChest = impact?.openedChest;
  if (arena.chest || (openedChest && impact.elapsed < 580)) {
    const {x: cx, y: cy, reward} = arena.chest ?? openedChest;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(unitX, unitY);
    if (!paintCombatArt(ctx, arena.chest ? 'chest' : 'chest-open', 0, 1, {size: 51})) {
      ctx.fillStyle = '#6d431b';
      ctx.strokeStyle = '#361f16';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.roundRect(-18, -12, 36, 25, [8, 8, 4, 4]);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#f6b946';
      ctx.beginPath();
      ctx.roundRect(-17, -12, 34, 12, [7, 7, 2, 2]);
      ctx.fill();
      ctx.fillRect(-13, -7, 3, 18);
      ctx.fillRect(10, -7, 3, 18);
      ctx.fillStyle = '#fff0b2';
      ctx.fillRect(-13, -8, 26, 2);
      ctx.fillRect(-3, -1, 6, 7);
      ctx.fillStyle = '#44281d';
      ctx.fillRect(-1, 1, 2, 3);
    }
    if (arena.chest) {
      ctx.fillStyle = '#172824';
      ctx.strokeStyle = '#f0c674';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.roundRect(-30, 18, 60, 18, 5);
      ctx.fill();
      ctx.stroke();
      ctx.font = '800 11px system-ui';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#ffe4a2';
      ctx.fillText(reward === 'hp' ? '+10 vida' : reward === 'pow' ? '+30 POW' : 'Recarga', 0, 31);
    }
    ctx.restore();
  }
  if (ghost) {
    const [x, y] = ghost.point;
    drawLastAimMark(ctx, ghost, {view, box, unitX, unitY, hudBottom, safeBottom});
    const closest = arena.precision?.attempt?.closest;
    if (closest && Math.hypot(closest[0] - x, closest[1] - y) > 9) {
      ctx.beginPath();
      ctx.ellipse(closest[0], closest[1], 3 * unitX, 2 * unitY, 0, 0, Math.PI * 2);
      ctx.fillStyle = '#a1d8cf';
      ctx.fill();
    }
  }
  const separate = !projectile && !impact && arena.outcome === null;
  const decisive = impact ? impact.decisive : stillImpact ? staticFeedback.decisive : null;
  const feature = arena.map === 'ilhas' ? mapFeature(arena) : null;
  const positions = arena.fighters.map((fighter, i) => {
    const active = i === arena.turn && arena.outcome === null;
    const x = active ? projectile?.muzzleX ?? guide?.x ?? fighter.x : fighter.x;
    const hop = active && projectile?.special === 'salto' && projectile.stride
      ? 12 * spriteY * Math.sin(Math.PI * projectile.stride) : 0;
    const y = (impact?.fighters[i].y ?? fighterGround(arena, fighter, x, feature)) - hop;
    const platform = fighter.platform === 'island' && feature && Math.abs(x - feature.x) <= feature.width / 2 ? feature : null;
    return {active, x, y, platform, hp: impact?.fighters[i].hp ?? fighter.hp};
  });
  const group = Boolean(arena.mission) || arena.fighters.length > 2;
  const targets = impact ? shotTargets(arena.last) : [];
  const raidTargets = impact || stillImpact ? arena.last.missionStrike?.hits ?? [] : [];
  const facing = projectile?.facing ?? shotDirection(arena, guide?.facing);
  const visibleFighter = i => arena.precision ? i === 0 : !group || positions[i].hp > 0 ||
    raidTargets.some(target => target.seat === i) ||
    Boolean(impact && (targets.some(target => target.seat === i) || arena.last.falls?.some(fall => fall.seat === i)));
  positions.forEach(({x, platform}, i) => {
    if (visibleFighter(i)) drawShadow(ctx, arena, x, spriteX, spriteY, platform);
  });
  const materials = impact?.materials ?? (stillImpact ? staticFeedback.materials : []);
  for (const [index, material] of materials.entries()) {
    if (!material || materials.slice(0, index).some(other => other?.material === material.material &&
        Math.hypot(other.point[0] - material.point[0], other.point[1] - material.point[1]) < 7)) continue;
    drawDebris(ctx, {...material, ...powerView, elapsed: impact?.elapsed ?? 0});
  }
  if (impact && arena.last.support?.shield > 0 && !reduced.matches && !performanceCompact) {
    const recipient = positions[arena.last.support.seat];
    const progress = Math.min(1, impact.elapsed / 450);
    if (progress < 1) paintCombatArt(ctx, 'shield', recipient.x, recipient.y - 26 * spriteY,
      {unitX, unitY, size: 48 + progress * 72, alpha: .8 * (1 - progress)});
  }
  if (impact && !arena.last.support) {
    const point = arena.last.impact;
    const compact = powerView.compact || impact.compact;
    const weaponPow = isWeaponPow(impact.profile.id, arena.last.special);
    if (!reduced.matches) {
      paintCombatImpact(ctx, {point, elapsed: impact.elapsed, unitX, unitY, profile: impact.profile,
        special: arena.last.special, damage: arena.last.damage, compact});
    }
    if (!reduced.matches && !performanceCompact) {
      if (!weaponPow) {
        paintWeaponArt(ctx, {weapon: impact.profile.id, point, elapsed: impact.elapsed, unitX, unitY,
          compact, special: arena.last.special});
      }
      const teleport = arena.last.teleport;
      if (teleport?.moved && impact.elapsed < 420) {
        const ground = arenaGroundAt(arena, teleport.from);
        const portal = {unitX, unitY, size: compact ? 50 : 66, alpha: .86 * (1 - impact.elapsed / 420)};
        paintCombatArt(ctx, 'portal', teleport.from, ground - 12 * unitY, portal);
        paintCombatArt(ctx, 'portal', arena.fighters[arena.last.seat].x, positions[arena.last.seat].y - 10 * unitY, portal);
      }
      if (point && ['duna', 'lumo', 'saltoVento'].includes(arena.last.special)) {
        paintPowerArt(ctx, {special: arena.last.special, x: point[0], y: point[1] - 12 * unitY,
          elapsed: impact.elapsed, unitX, unitY, compact});
      }
    }
    const surface = materials.at(-1)?.material;
    const directHit = point && (targets.some(target => target.damage > 0 &&
      Math.hypot(point[0] - positions[target.seat].x, point[1] - positions[target.seat].y + 12) < 18) ||
      arena.last.missionHits?.some(hit => hit.damage > 0 && Math.hypot(point[0] - hit.x, point[1] - hit.y) < 18));
    drawImpact(ctx, {point: arena.last.impact, elapsed: impact.elapsed, unitX, unitY,
      profile: impact.profile, special: arena.last.special, damage: arena.last.damage, reducedMotion: reduced.matches,
      ground: groundColor(arena.map), compact, surface, contact: directHit ? 'hit' : surface ? 'ground' : 'object'});
    for (const [index, shot] of (impact.extraShots ?? []).entries()) {
      const surface = materials[index]?.material;
      if (!powerView.compact && !reduced.matches && !performanceCompact) {
        paintWeaponArt(ctx, {weapon: impact.profile.id, point: shot.impact, elapsed: impact.elapsed,
          unitX, unitY, compact: true, special: shot.special});
      }
      drawImpact(ctx, {point: shot.impact, elapsed: impact.elapsed, unitX, unitY,
        profile: impact.profile, special: shot.special, damage: shot.damage,
        ground: groundColor(arena.map), compact: true, reducedMotion: reduced.matches, surface,
        contact: surface ? 'ground' : 'object'});
    }
  }
  const labelRaised = i => positions.some((other, j) => j !== i && visibleFighter(j) &&
    Math.abs(positions[i].x - other.x) < 110 * unitX && Math.abs(positions[i].y - other.y) < 26 * unitY &&
    (positions[i].y < other.y || positions[i].y === other.y && i < j));
  for (const layer of actorLayers.slice(positions.length)) layer.node.hidden = true;
  arena.fighters.forEach((fighter, i) => {
    const {active, x, y} = positions[i];
    const layer = actorLayers[i];
    if (!visibleFighter(i)) { layer.node.hidden = true; layer.step = null; return; }
    const angle = active ? (projectile?.angle ?? Number($('angle').value)) : 45;
    const options = {seat: i, angle, active, reduced: reduced.matches, compact: powerView.compact, dust: groundColor(arena.map),
      turnColor: active && separate ? fighterColor(arena, i) : undefined,
      facing: active ? facing : shotDirection(arena, undefined, i),
      variant: arena.fighters.slice(0, i).some(other => other.kit === fighter.kit)};
    if (separate) {
      placeActor(layer, (x - view.x) / unitX, (y - view.y) / unitY,
        characterScale * scaleY, Math.max(1.5, pixelRatio));
      layer.fighter = {...fighter, x: 0};
      layer.options = options;
      paintActor(layer, performance.now());
    } else {
      layer.node.hidden = true;
      layer.step = null;
      ctx.save();
      ctx.transform(spriteX, 0, 0, spriteY, x * (1 - spriteX), y * (1 - spriteY));
      const damage = targets.find(target => target.seat === i)?.damage || 0;
      const surprised = impact && i === arena.last.seat && isWideMiss(arena.last);
      const drop = impact?.fighters[i].drop || 0;
      const settles = drop > 10 ? Math.min(1, impact.elapsed / 530) : 0;
      const recoil = active && projectile?.elapsed >= 0 ? Math.max(0, 1 - projectile.elapsed / 215) ** 2 : 0;
      const decided = typeof arena.outcome === 'number' || arena.outcome === 'missionWon' || arena.outcome === 'missionLost';
      const result = decided && (!impact || impact.elapsed > 400) ? (didWin(arena, i) ? 1 : -1) : 0;
      drawCharacter(ctx, {...fighter, x}, y, {...options, now: performance.now(),
        stride: active ? projectile?.stride : null, direction: projectile?.direction,
        recoil, preparation: active && projectile?.elapsed < 0 ? projectile.preparation : 0,
        reaction: damage ? Math.max(0, 1 - impact.elapsed / 310) * Math.min(1, .4 + damage / 32) : 0,
        dizzy: damage >= 20 && impact.elapsed < 550,
        surprise: surprised ? Math.max(0, 1 - impact.elapsed / 270) : 0,
        burial: Math.min(1, Math.max(0, drop - 10) / 22) * 6.75 * settles ** 2 * (1 - settles),
        result});
      ctx.restore();
    }
    if (fighter.shield > 0 || (active && projectile?.special === 'casca' && projectile.elapsed >= 0)) {
      if (!performanceCompact) paintCombatArt(ctx, 'shield', x, y - 26 * spriteY,
        {unitX, unitY, size: 67 * characterScale, alpha: .56});
      drawFighterPower(ctx, {...powerView, special: 'casca', x, y,
        bodyHeight: (fighter.kit === 'casca' ? 46 : 57) * characterScale * scaleY});
    }
    if (active && (guide?.impulse && !layer.step || projectile?.special === 'salto' && projectile.elapsed < 150)) {
      const direction = projectile?.direction || 0;
      const moving = direction !== 0 && projectile?.elapsed < 0;
      drawFighterPower(ctx, {...powerView, special: 'salto', x, y, direction,
        phase: moving ? 'moving' : 'armed', elapsed: moving ? projectile.stride * 270 : 0});
    }
  });
  if (decisive) {
    const position = decisive.kind === 'critical' ? positions[decisive.seat] : null;
    const [x, y] = position ? [position.x, position.y - 22 * spriteY] : decisive.point;
    drawDecisiveImpact(ctx, {x, y, elapsed: impact?.elapsed ?? 0, kind: decisive.kind, ...powerView});
  }
  const badges = [];
  const labels = [];
  arena.fighters.forEach((fighter, i) => {
    const {x, y, active, hp} = positions[i];
    if (!visibleFighter(i)) return;
    const lift = labelRaised(i) ? 28 : 0;
    const name = combatName(arena, i);
    ctx.save();
    ctx.scale(unitX, unitY);
    const bounds = [view.x / unitX + 6, view.x / unitX + box.width - 6];
    const badgeBottom = Math.max(view.y / unitY + 30, (y - 68 * spriteY) / unitY - lift);
    const badge = drawFighterBadge(ctx, {x: x / unitX, y: badgeBottom, name, life: hp, value: fighter.hp, active, seat: i, bounds,
      color: arena.mode === 'duplas' ? teamColors[teamForSeat(i)] : undefined});
    ctx.restore();
    badges[i] = badge;
    if (guide && active) placePowerMarker(badge, view, unitX, unitY, box);
    const receivedRepair = impact && arena.last.support?.seat === i ? arena.last.support.healed : 0;
    const repair = receivedRepair || active && projectile?.repair || (i === staticRepair?.seat && arena.shot === staticRepair.shot ? staticRepair.amount : 0);
    if (repair) {
      const elapsed = receivedRepair ? impact.elapsed : projectile?.elapsed ?? 0;
      if (!powerView.compact && !reduced.matches && elapsed < 410) {
        paintCombatArt(ctx, 'heal', x, y - 24 * spriteY,
          {unitX, unitY, size: 58, alpha: .9 * (1 - elapsed / 410)});
      }
      if (projectile) labels.push({seat: i, point: [x, y], kind: 'heal', amount: repair, elapsed});
    }
  });
  if (!guide) $('selected-power-marker').hidden = true;
  if (projectile) {
    const actor = positions[arena.turn];
    if (projectile.elapsed < 190) paintArmedShot(ctx,
      projectile.special, facing, actor, spriteY, unitX, unitY);
    if (projectile.powWindup !== undefined) {
      if (!performanceCompact) paintCombatArt(ctx, 'aura', actor.x, actor.y - 26 * spriteY,
        {unitX, unitY, size: 51 + 29 * projectile.powWindup / weaponPowActivationDuration, alpha: .8});
      drawWeaponPowActivation(ctx, {weapon: projectile.profile.id, x: actor.x, y: actor.y - 29 * spriteY,
        elapsed: projectile.powWindup, ...powerView});
    }
    const support = rangedSupport(projectile.special);
    if (projectile.elapsed >= 0 && support) drawSupportProjectile(ctx, projectile, unitX, unitY);
    if (projectile.elapsed >= 0 && !support) {
      const special = projectile.special;
      const spread = special === 'duplo' || special === 'triplo' || special === 'leque';
      if (!reduced.matches && !performanceCompact && projectile.elapsed < 220 &&
          (spread || special === 'brisa' || special === 'nevoa')) {
        const [x, y] = projectile.path[0];
        paintCombatArt(ctx, spread ? 'spread' : 'wind', x, y,
          {unitX, unitY, size: 50, alpha: .52 * (1 - projectile.elapsed / 220)});
      }
      if (!reduced.matches) {
        const [x, y] = projectile.path[0];
        paintWeaponGesture(ctx, {weapon: projectile.profile.id, x, y, unitX, unitY, facing: facing,
          angle: projectile.angle, elapsed: projectile.elapsed, compact: powerView.compact || projectile.compact});
      }
      if (!reduced.matches && !performanceCompact && !isWeaponPow(projectile.profile.id, projectile.special)) {
        paintPowerArt(ctx, {special: projectile.special, x: actor.x, y: actor.y - 26 * unitY,
          elapsed: projectile.elapsed, unitX, unitY, compact: powerView.compact});
      }
      drawMuzzle(ctx, {origin: projectile.path[0], direction: facing, angle: projectile.angle,
        elapsed: projectile.elapsed, profile: projectile.profile, special: projectile.special, unitX, unitY,
        compact: powerView.compact || projectile.compact});
      drawShotWake(ctx, projectile.profile, projectile.path, projectile.index, projectile.point, unitX, unitY, projectile.special,
        {compact: powerView.compact || projectile.compact});
      if (!reduced.matches) paintFlightArt(ctx,
        {...projectile, weapon: projectile.profile.id, unitX, unitY, compact: powerView.compact || projectile.compact});
      drawProjectile(ctx, projectile.profile, projectile.point, projectile.tail, unitX, unitY,
        projectile.special, projectile.elapsed, {compact: powerView.compact || projectile.compact});
      for (const ray of projectile.rays ?? []) {
        drawShotWake(ctx, projectile.profile, ray.path, ray.index, ray.point, unitX, unitY, 'leque', {compact: true});
        drawProjectile(ctx, projectile.profile, ray.point, ray.tail, unitX, unitY,
          'leque', projectile.elapsed, {compact: true});
      }
    }
    if (projectile.elapsed >= 0 && projectile.special !== 'casca' && projectile.special !== 'salto') {
      drawPowerEffect(ctx, {special: projectile.special, x: actor.x,
        y: actor.y, elapsed: projectile.elapsed, ...powerView});
    }
  }
  if (impact || stillImpact) {
    const defender = primaryTarget(arena.last);
    const {feedback, landing} = arena.last;
    const label = impactConsequence(arena, materials.at(-1))?.label ??
      (feedback === 'short' ? 'Caiu curto' : feedback === 'long' ? 'Passou do alvo' : '');
    if (landing && label && !defender?.damage && !defender?.absorbedDamage) {
      paintImpactReadout(ctx, {
        key: 3,
        label,
        x: Math.max(view.x + 85 * unitX, Math.min(view.x + (box.width - 85) * unitX, landing[0])),
        y: Math.max(view.y + 100 * unitY, Math.min(view.y + (box.height - 30) * unitY, landing[1] + 24 * unitY)),
        unitX, unitY, elapsed: impact?.elapsed ?? 220,
      });
    }
  }
  if (impact) {
    const shooter = positions[arena.last.seat];
    if (impact.healed > 0 && !reduced.matches && !performanceCompact) {
      if (impact.elapsed < 470) paintCombatArt(ctx, 'heal', shooter.x, shooter.y - 30 * unitY,
        {unitX, unitY, size: 58, alpha: .9 * (1 - impact.elapsed / 470)});
      paintWeaponArt(ctx, {weapon: 'kitmedico', point: [shooter.x, shooter.y - 24 * unitY],
        elapsed: impact.elapsed, unitX, unitY, compact: powerView.compact});
    }
    for (const entry of targets) {
      if (!entry.damage && !(entry.absorbedDamage > 0)) continue;
      drawHitResponse(ctx, {...positions[entry.seat], ...powerView, elapsed: impact.elapsed, shield: entry.absorbedDamage > 0,
        bodyHeight: (arena.fighters[entry.seat].kit === 'casca' ? 46 : 57) * characterScale * scaleY});
    }
    for (const fall of arena.last.falls ?? []) {
      const position = positions[fall.seat];
      const rise = Math.min(1, impact.elapsed / 510);
      if (!reduced.matches && !performanceCompact) {
        const x = fall.voidFall ? fall.fromX : position.x;
        const y = fall.voidFall ? fall.fromY + rise * 48 * unitY : position.y;
        paintCombatArt(ctx, 'fall', x, y - 18 * unitY, {unitX, unitY, size: 55, alpha: .82 * (1 - rise)});
      }
    }
  }
  for (const {seat: victimSeat, damage} of targets) {
    if (!(damage > 0)) continue;
    const victim = positions[victimSeat];
    if (arena.fighters[victimSeat].hp === 0 && (group || arena.outcome === arena.last.seat)) {
      if (!reduced.matches && !performanceCompact && impact.elapsed < 550) {
        paintCombatArt(ctx, 'knockout', victim.x, victim.y - 29 * spriteY,
          {unitX, unitY, size: 78, alpha: .86 * (1 - impact.elapsed / 550)});
      }
    }
  }
  if (impact || stillImpact) {
    labels.push(...combatLabels(arena.last, impact ? targets : shotTargets(arena.last), positions,
      impact?.healed ?? staticFeedback?.healed, impact?.elapsed ?? 0));
  }
  drawCombatLabels(ctx, labels, badges, {view, box, unitX, unitY, hudBottom, safeBottom, reduced: reduced.matches});
  if (projectile?.point) drawHighShotMarkers(ctx, projectile, view, box, unitX, unitY, safe);
  return {width, height, view, unitX, unitY, spriteX, spriteY};
}

function isWideMiss(shot) {
  return shot.damage === 0 && ['short', 'long', 'miss'].includes(shot.feedback);
}

function turnsUntilReady(remaining) {
  if (remaining < 1) return '';
  return remaining === 1 ? 'Falta 1 turno' : `Faltam ${remaining} turnos`;
}

function renderGame(arena, previous, {repeatPractice = false} = {}) {
  show('game');
  if (arena.outcome !== null && $('arena-info-panel').open) $('arena-info-panel').close();
  achievements.showArena();
  if ($('game').dataset.map !== arena.map) $('game').dataset.map = arena.map;
  $('game').toggleAttribute('data-precision', Boolean(arena.precision));
  const match = practice ? 'practice' : local?.id || state.matchId;
  if (mobilePowers.matches && match !== mobileHintMatch) {
    mobileHintMatch = match;
    mobileHintVisible = true;
    try {
      const shown = Number(localStorage.getItem('arco_mobile_charge_hints')) || 0;
      mobileHintVisible = shown < 3;
      if (mobileHintVisible) localStorage.setItem('arco_mobile_charge_hints', String(shown + 1));
    } catch {}
  }
  if (performanceMatch !== match) resetPerformance(match);
  const shotNumber = arena.precision?.attempts ?? arena.shot;
  const previousNumber = previous?.precision?.attempts ?? previous?.shot;
  const shotKey = match + ':' + shotNumber;
  const newTurn = aimMatch === match && (repeatPractice || shotKey !== lastShot) &&
    previousNumber === shotNumber - 1;
  const newShot = newTurn && arena.last?.points?.length;
  const newMissionStrike = newTurn && Boolean(arena.last?.missionStrike);
  const projectiles = newShot && arena.last.projectiles;
  const fanShots = projectiles?.length && arena.last.special === 'leque' ? projectiles : null;
  // A partial salvo still has a final snapshot, even if the individual flights are unavailable.
  const completeVolley = !projectiles?.length || projectiles.every((shot, index) =>
    shot?.points?.length && (fanShots || index === projectiles.length - 1 ||
      Array.isArray(shot.after?.terrainPatch) && Array.isArray(shot.after?.fighters)));
  const onlineTurn = !local && !practice && arena.outcome === null;
  const presentationLeft = onlineTurn ? state.unlockAt - table.serverNow : Infinity;
  const animateShot = !reduced.matches && newShot && completeVolley && presentationLeft >= minOnlinePresentation;
  if (onlineTurn && flight && !animateShot && shotKey !== lastShot) {
    cancelAnimationFrame(flight);
    flight = 0;
    finishTurnPresentation = null;
    airborneArena = null;
    $('game').removeAttribute('data-flight');
    playWeaponSound.flightStop();
  }
  const repair = newShot && (arena.last.special === 'reparo' || arena.last.items?.includes('reparo'))
    ? Math.min(15, 100 - previous.fighters[arena.last.seat].hp) : 0;
  playWeaponSound.setBattleActive(arena.outcome === null || animateShot || flight, arena.map);
  const shieldSpent = newShot && (arena.last.targets
    ? arena.last.targets.some(target => target.absorbedDamage !== undefined)
    : shotTargets(arena.last).some(target => previous.fighters[target.seat].shield > 0));
  if (newShot) shieldFeedbackShot = shieldSpent ? shotKey : '';
  const animating = Boolean(animateShot || flight);
  tacticalMap.setDisabled(animating || arena.outcome !== null || activeCharge != null);
  tacticalMap.sync();
  const turnAvailable = updateTurnClock(arena, match, animating);
  const seat = practice ? 0 : local ? (local.computer ? 0 : arena.turn) : state.seat;
  const listenerSeat = seat;
  const own = arena.fighters[seat];
  const canFire = !animating && turnAvailable && arena.outcome === null && (practice || (local
    ? arena.turn === seat && !$('exit-dialog').open
    : connected && !state.pause?.active && !pending &&
      activeCombatants({players: state.players, data: state}).every(p => p.online) && own.hp > 0 && arena.turn === seat));
  const practiceFinished = Boolean(practice && arena.outcome !== null && !animating);
  $('game').toggleAttribute('data-practice-finished', practiceFinished);
  battleHud.hidden = !canFire && !practiceFinished;
  battleHud.inert = !canFire && !practiceFinished;
  if (!flight || animateShot) $('game').dataset.hudPhase = animateShot ? 'flight' : canFire ? 'aim' : 'wait';
  const retryItems = ownWindJumpRetry();
  const canUseSpecials = canFire && !arena.precision && !retryItems;
  $('fire').setAttribute('aria-label', retryItems ? 'Disparar Salto de Vento' : 'Disparar');
  $('aim-direction').hidden = !arena.mission && arena.fighters.length <= 2;
  $('aim-direction').disabled = !canFire || Boolean(activeCharge);
  moveStick.hidden = animating || arena.outcome !== null;
  moveStick.setAttribute('aria-label', canFire && !arena.precision
    ? 'Joystick. Arraste para os lados para mover ou na vertical para olhar o mapa.'
    : 'Câmera. Arraste para cima ou para baixo para olhar o mapa.');
  if (!canFire) {
    $('selected-power-marker').hidden = true;
    if (stick?.axis === 'x') resetStick();
    setModifierPanel(false);
    hideSpecialHint();
  }
  $('practice-kit-wrap').hidden = !practice;
  $('reset').hidden = !practice;
  if ($('repeat-shot')) {
    $('repeat-shot').hidden = !practice || !practiceSnapshot;
    $('repeat-shot').disabled = Boolean(animateShot || flight);
  }
  if ($('practice-last-ref')) {
    const showRef = practice && arena.last && arena.last.angle !== undefined;
    $('practice-last-ref').hidden = !showRef;
    if (showRef) text('practice-last-ref', `${arena.last.angle}° · ${arena.last.power}%`);
  }
  if (animateShot) airborneArena = previous;
  const hit = newShot ? terrainHit(previous, arena, {withRadius: true}) : null;
  showShotReadout(airborneArena || arena, seat, !airborneArena && shieldFeedbackShot === shotKey, newShot && !animateShot
    ? shotHealing(arena, previous, repair) : undefined, !animateShot ? hit : null);
  if (!animating && (aimMatch !== match || practice || arena.outcome !== null || !clockFrame().preparing)) showWind(arena);
  const setSlotState = (slotId, {checked, used, locked, lockedBadge}) => {
    const slot = $(slotId);
    if (!slot) return;
    const state = checked ? 'selected' : used ? 'used' : locked ? 'locked' : !canFire ? 'waiting' : 'available';
    slot.dataset.state = state;
    if (slotId === 'pow-slot') return;
    if ($(slotId + '-state')) text(slotId + '-state', checked ? 'Selecionado' : used ? 'Usado' : locked ? lockedBadge : '');
    if (checked) slot.dataset.badge = '✓';
    else if (used) slot.dataset.badge = 'Usado';
    else if (locked && lockedBadge) slot.dataset.badge = lockedBadge;
    else delete slot.dataset.badge;
  };
  const powerId = own.power || own.kit;
  const power = POWERS[powerId];
  const skillSlot = $('skill-slot');
  const skillGroup = $(powerId === 'casca' || powerId === 'salto' ? 'support-powers' : 'projectile-powers');
  if (skillSlot.parentElement !== skillGroup) skillGroup.prepend(skillSlot);
  text('skill-name', power.name);
  setPowerIcon($('skill-icon'), powerId);
  text('skill-icon-mobile', POWER_FALLBACKS[powerId]);
  skillSlot.title = power.name;
  text('skill-detail', own.used ? 'Poder usado neste duelo.' : power.detail);
  $('skill').disabled = !canUseSpecials || own.used;
  if ($('skill').disabled) $('skill').checked = false;
  setSlotState('skill-slot', {checked: $('skill').checked, used: own.used, locked: false});
  const turns = (own.turns || 0) + 1;
  const reparoEl = $('item-reparo'), saltoVentoEl = $('item-salto-vento'), powEl = $('use-pow');
  const hasModifiers = !arena.precision && (!own.supportItems || SHOT_MODIFIERS.some(modifier => own.supportItems.includes(modifier.id)));
  $('shot-modifiers-toggle').hidden = !hasModifiers || desktopPowerRail.matches || mobilePowers.matches;
  if (desktopPowerRail.matches) setModifierPanel(canFire && hasModifiers);
  for (const modifier of SHOT_MODIFIERS) {
    const input = modifierControls.get(modifier.id);
    input.parentElement.hidden = Boolean(own.supportItems && !own.supportItems.includes(modifier.id));
    const used = modifierUsed(own, modifier), locked = !used && turns < modifier.turn;
    input.disabled = input.parentElement.hidden || !canUseSpecials || used || locked;
    if (input.disabled || aimSeat !== seat || shotKey !== lastShot) input.checked = false;
    setSlotState('modifier-' + modifier.id, {checked: input.checked, used, locked, lockedBadge: turnsUntilReady(modifier.turn - turns)});
  }
  for (const item of RANGED_SUPPORT_ITEMS) {
    const input = modifierControls.get(item.id);
    input.parentElement.hidden = !availableSupport(arena, item.id) || !own.supportItems?.includes(item.id);
    const used = modifierUsed(own, item);
    input.disabled = input.parentElement.hidden || !canUseSpecials || used;
    if (input.disabled || aimSeat !== seat || shotKey !== lastShot) input.checked = false;
    setSlotState(input.parentElement.id, {checked: input.checked, used, locked: false});
  }
  if (reparoEl) {
    reparoEl.parentElement.hidden = Boolean(own.supportItems && !own.supportItems.includes('reparo'));
    const used = Boolean(own.items?.reparo), locked = !used && turns < repairTurn;
    reparoEl.disabled = reparoEl.parentElement.hidden || !canUseSpecials || locked || used;
    if (reparoEl.disabled) reparoEl.checked = Boolean(canFire && retryItems?.includes('reparo'));
    setSlotState('reparo-slot', {checked: reparoEl.checked, used, locked, lockedBadge: turnsUntilReady(repairTurn - turns)});
    text('item-reparo-note', used ? 'Usado.' : (locked ? `Libera no seu ${repairTurn}º turno. ${turnsUntilReady(repairTurn - turns)}. ` : '') +
      'Recupera até 15 de vida assim que você dispara.');
  }
  if (saltoVentoEl) {
    saltoVentoEl.parentElement.hidden = Boolean(own.supportItems && !own.supportItems.includes('saltoVento'));
    const used = Boolean(own.items?.saltoVento);
    saltoVentoEl.disabled = saltoVentoEl.parentElement.hidden || !canUseSpecials || used;
    if (saltoVentoEl.disabled) saltoVentoEl.checked = Boolean(canFire && retryItems);
    setSlotState('salto-vento-slot', {checked: saltoVentoEl.checked, used, locked: false});
    const detail = mapFeature(arena)?.kind === 'island' ? islandJumpNotice : '';
    text('item-salto-vento-note', used ? 'Já usado.' :
      ('Lança um marcador para se reposicionar. Se não houver pouso, você mantém o item. ' + detail).trimEnd());
  }
  if (powEl) {
    const displayArena = airborneArena || arena;
    const powVal = displayArena.fighters[seat].pow || 0;
    const locked = powVal < 60;
    powEl.disabled = !canUseSpecials || locked;
    if (powEl.disabled) powEl.checked = false;
    setSlotState('pow-slot', {checked: powEl.checked, used: false, locked});
    showPow(powVal);
    syncPowReadiness(displayArena, match, seat);
  }
  for (const id of [...sliders, 'fire', 'angle-down', 'angle-up']) $(id).disabled = !canFire;
  if (aimMatch !== match) {
    shotReplay.set(null);
    resetTacticalCamera();
    viewportOffset = {x: 0, y: 0};
    if (!local && !practice) rememberedAim.fill(null);
    clearTimeout(supplyTimer);
    note('supply-notice');
    text('impact-announcement', '');
    Object.assign(air, {time: 0, drift: 0, last: performance.now()});
    previousShots.fill(null);
    aimMatch = match;
    clearTimeout(mapBannerTimer);
    note('map-banner', MAPS[arena.map]?.name || '');
    mapBannerTimer = setTimeout(() => note('map-banner'), 1800);
  }
  if (!practice && newShot && completeVolley && arena.outcome !== null) {
    shotReplay.set({before: previous, after: arena, name: combatName(arena, arena.last.seat)});
  }
  if (previous && !previous.chest && arena.chest && !animateShot) announceChest(arena.chest);
  if (!animateShot && !flight) announceChestExpiration(arena, previous);
  arena.fighters.forEach((_, playerSeat) => {
    if (arena.lastBySeat?.[playerSeat]) previousShots[playerSeat] = arena.lastBySeat[playerSeat];
  });
  if (arena.last?.points?.length) previousShots[arena.last.seat] = arena.last;
  if (!canFire || aimSeat !== seat || shotKey !== lastShot) cancelCharge();
  if (repeatPractice || aimSeat !== seat || shotKey !== lastShot) {
    movement = 0;
    $('skill').checked = false;
    if (!retryItems) reparoEl.checked = saltoVentoEl.checked = false;
    powEl.checked = false;
    aimSeat = seat;
    const aim = rememberedAim[seat] || defaults;
    $('angle').value = aim.angle;
    $('power').value = adjBox.checked ? aim.power : 0;
  }
  syncSpecialSelectionVisuals();
  syncMobilePowers(canFire);
  showAim(false);

  lastShot = shotKey;
  const weaponId = newShot ? arena.fighters[arena.last.seat]?.weapon : null;
  const weaponPow = isWeaponPow(weaponId, arena.last?.special);
  const powLabel = weaponPow ? weaponPowName(weaponId) : '';
  if (newShot) {
    hideCombatCue();
    clearTimeout(staticFeedbackTimer);
    staticFeedback = null;
    clearTimeout(staticRepairTimer);
    staticRepair = null;
    const special = arena.last.special;
    const support = rangedSupport(special);
    const cue = specialProfile(special) || (special === 'saltoVento' && {label: 'Salto de Vento', color: '#b7ddff'});
    if (support) announceCombatCue(support.icon, support.name, '#a0dfca');
    else if (cue) announceCombatCue(special, powLabel || cue.label, cue.color);
  }
  const shieldBlocked = shieldSpent && (arena.last.absorbedDamage ?? arena.last.damage) > 0;
  if ((newShot || newMissionStrike) && !animateShot) {
    resetTacticalCamera();
    viewportOffset = {x: 0, y: 0};
    announceImpact();
    clearTimeout(staticFeedbackTimer);
    staticFeedback = {shot: arena.shot, healed: newShot ? shotHealing(arena, previous, repair) : 0,
      decisive: decisiveImpact(arena, previous),
      materials: newShot ? shotMaterialEffects(previous, arena.terrain,
        completeVolley && projectiles?.length ? projectiles : [arena.last]) : []};
    staticFeedbackTimer = setTimeout(() => {
      staticFeedback = null;
      if (!flight && activeScreen === 'game') paintAim(practice || local?.arena || state?.arena);
    }, 850);
  }
  if (newShot && !animateShot) {
    playWeaponSound.flightStop();
    playWeaponSound(weaponId, 'launch', arena.last.special, null,
      {position: audioPosition(arena.last.seat, arena)});
    const received = arena.last.support;
    if (repair > 0 || received?.healed > 0) {
      staticRepair = {seat: received?.seat ?? arena.last.seat, shot: arena.shot, amount: received?.healed ?? repair};
      if (repair > 0) announceRepair(arena, arena.last.seat, repair);
      staticRepairTimer = setTimeout(() => {
        staticRepair = null;
        if (!flight && activeScreen === 'game') paintAim(practice || local?.arena || state?.arena);
      }, repairFeedbackDuration);
    }
    soundShotLanding(arena, previous, weaponId, hit, shieldBlocked, Math.max(0, staticFeedback.healed - repair),
      staticFeedback.decisive);
  }
  if (animateShot) {
    $('game').setAttribute('data-flight', '');
    clearTimeout(ambientFrame);
    const visibleAim = aimFrame;
    resetTacticalCamera();
    aimFrame = null;
    previewCanvas.hidden = true;
    cancelAnimationFrame(flight);
    finishTurnPresentation = null;
    const profile = weaponProfile(arena.last?.special === 'saltoVento' ? 'cometa' : weaponId);
    const start = performance.now();
    const windupCamera = visibleAim?.view ?? visibleArena();
    let camera = windupCamera;
    const centered = arenaViewport({x: 0, y: 0}, arena.map);
    const nextFighter = arena.outcome === null ? arena.fighters[arena.turn] : null;
    const recoveryTarget = nextFighter ? focusCamera([nextFighter.x, fighterGround(arena, nextFighter) - 20],
      arena.map, 1, .55) : centered;
    const flightScale = Math.max(1, Math.min(windupCamera.scaleX + .06, touchScreen.matches ? 1.12 : 1.2));
    let lastCameraTime = start, recoveryCamera;
    const settleCamera = (target, now, response) => {
      const elapsed = Math.max(0, Math.min(48, now - lastCameraTime));
      camera = blendCamera(camera, target, 1 - Math.exp(-elapsed / response));
      lastCameraTime = now;
      return camera;
    };
    endMapDrag();
    resetStick();
    arenaPerformance.beginActivity();
    const seat = arena.last.seat;
    // O ponto inicial do projétil vem do servidor e precede possíveis quedas no impacto.
    const toX = projectiles?.[0]?.points?.[0]?.[0] ?? arena.last.points[0][0];
    const fromX = !repeatPractice && seat === visibleAim?.seat ? visibleAim.x : previous.fighters[seat].x;
    const moving = fromX !== toX;
    const impulse = moving && arena.last.special === 'salto';
    const stepDirection = Math.sign(toX - fromX);
    drawMiniMap($('mini-map'), previous);
    const moveDuration = weaponPow ? weaponPowActivationDuration
      : impulse ? 270 : 200;
    const launchArena = repair ? {
      ...previous,
      fighters: previous.fighters.map((fighter, i) => i === seat ? {...fighter, hp: fighter.hp + repair} : fighter),
    } : previous;
    const shots = !fanShots && projectiles?.length ? projectiles : [arena.last];
    const fastTurns = usesEasyPacing();
    let snapshot = launchArena;
    const clips = shots.map((shot, index) => {
      const final = index === shots.length - 1;
      const before = snapshot;
      let after = arena;
      if (!final) {
        const terrain = projectileTerrain(before, shot, arena.terrain);
        after = {...before, terrain, chest: shot.after.chest, mapState: shot.after.mapState ?? before.mapState,
          mission: shot.after.mission ?? before.mission,
          fighters: before.fighters.map((fighter, i) => ({...fighter, ...shot.after.fighters[i]}))};
      }
      const missionStrike = final ? arena.last.missionStrike : null;
      const landed = {...after, last: missionStrike ? {...shot, missionStrike} : shot};
      const drops = landed.fighters.map(fighter => {
        const column = Math.max(0, Math.min(landed.terrain.length - 1, Math.round(fighter.x / 4)));
        return landed.terrain[column] - before.terrain[column];
      });
      const healed = shotHealing(landed, before);
      const blocked = shots.length === 1 ? shieldBlocked : shot.absorbedDamage > 0;
      const travel = flightDuration(shot.points) * (shots.length === 3 ? .34 : shots.length === 2 ? .5 : 1);
      const hasImpact = Boolean(shot.impact || fanShots?.some(ray => ray.impact) || healed || blocked || missionStrike);
      const finalImpact = weaponPow && shot.impact ? 1100 : shots.length > 1 || practice ? impactDuration : 1050;
      const decisive = decisiveImpact(landed, before);
      const powTarget = weaponPow && shot.damage > 0 ? landed.fighters[primaryTarget(shot)?.seat] : null;
      const landingPoint = decisive?.point ?? (powTarget ? [powTarget.x, fighterGround(landed, powTarget) - 22]
        : shot.impact ?? shot.landing ?? shot.points.at(-1));
      const landingView = flightCamera(landingPoint, landingPoint, flightScale);
      const knockout = decisive?.kind === 'knockout';
      const pacing = fastTurns ? easyTurnPacing(shot, {knockout}) : null;
      const eventToRead = hasImpact || knockout || shot.falls?.length;
      let linger;
      if (pacing) linger = eventToRead ? (final ? pacing.impact : pacing.between) : pacing.miss;
      else if (final) linger = hasImpact || knockout ? finalImpact : 340;
      else linger = hasImpact ? 385 : 160;
      snapshot = landed;
      return {before, landed, shot, drops, healed, blocked, travel, duration: travel + linger, pacing, decisive, landingView,
        materials: shotMaterialEffects(before, landed.terrain, fanShots ?? [shot]),
        hit: shots.length === 1 ? hit : terrainHit(before, landed, {withRadius: true}), launchPlayed: false, impactPlayed: false, final};
    });
    const duration = moveDuration + clips.reduce((total, clip) => total + clip.duration, 0);
    const playbackRate = onlineTurn ? Math.max(1, duration / Math.max(1, state.unlockAt - table.serverNow)) : 1;
    let clipIndex = 0, clipOffset = 0, windupPlayed = false;
    const animate = (now, finishNow = false) => {
      const compact = sampleArenaFrame(now) >= 2;
      const jumpToImpact = finishNow || reduced.matches || (onlineTurn && table.serverNow >= state.unlockAt);
      if (jumpToImpact) clipIndex = clips.length - 1;
      const elapsed = jumpToImpact ? clips[clipIndex].duration
        : Math.max(0, now - start) * playbackRate - moveDuration - clipOffset;
      if (elapsed < 0) {
        const progress = 1 + elapsed / moveDuration;
        const eased = progress * progress * (3 - 2 * progress);
        const muzzleX = Math.round(fromX + (toX - fromX) * (impulse ? eased : progress));
        if (!windupPlayed && (weaponPow || impulse)) {
          windupPlayed = true;
          playWeaponSound.event(weaponPow ? 'weapon-pow-windup' : 'movement-impulse',
            {weapon: weaponId, position: audioPosition(seat, previous)});
        }
        drawArena(previous, {muzzleX, stride: moving ? progress : null, angle: arena.last.angle, elapsed, special: arena.last.special, profile,
          powWindup: weaponPow ? elapsed + moveDuration : undefined, facing: arena.last.facing, preparation: eased,
          direction: stepDirection}, null, null, null, windupCamera, target => settleCamera(target, now, 158));
        flight = requestAnimationFrame(animate);
        return;
      }
      const clip = clips[clipIndex];
      const {shot, before, landed, travel, duration, healed, hit, decisive, materials, landingView} = clip;
      const path = shot.points;
      if (!clip.launchPlayed) {
        clip.launchPlayed = true;
        $('game').dataset.hudPhase = 'flight';
        if (repair && clipIndex === 0) {
          airborneArena = launchArena;
          showShotReadout(launchArena, aimSeat);
          announceRepair(launchArena, seat, repair);
        }
        playWeaponSound(weaponId, 'launch', clipIndex ? null : shot.special, null,
          {position: audioPosition(seat, arena)});
        playWeaponSound.flightStart(weaponId, shot.special, audioPosition(seat, arena));
      }
      if (!clip.impactPlayed && elapsed >= travel) {
        clip.impactPlayed = true;
        $('game').dataset.hudPhase = 'impact';
        playWeaponSound.flightStop();
        airborneArena = clip.final ? null : landed;
        drawMiniMap($('mini-map'), landed);
        showShotReadout(clip.final ? arena : landed, aimSeat, clip.final && shieldSpent, healed, materials.at(-1));
        announceImpact();
        showPow(landed.fighters[aimSeat].pow || 0);
        syncPowReadiness(landed, match, listenerSeat);
        soundShotLanding(landed, before, weaponId, hit, clip.blocked, healed, decisive);
        if (!before.chest && landed.chest) announceChest(landed.chest);
        announceChestExpiration(landed, before);
      }
      if (elapsed >= duration) {
        if (!clip.final) {
          clipIndex++;
          clipOffset += onlineTurn ? duration : elapsed;
          flight = requestAnimationFrame(animate);
          return;
        }
        playWeaponSound.flightStop();
        airborneArena = null;
        flight = 0;
        finishTurnPresentation = null;
        turnHighlightAt = performance.now();
        $('game').removeAttribute('data-flight');
        viewportOffset = reduced.matches ? {x: 0, y: 0}
          : {x: recoveryTarget.x - centered.x, y: recoveryTarget.y - centered.y};
        if (fastTurns && local?.arena === arena && arena.outcome === null) {
          // Os 20 s jogáveis começam após o impacto, mesmo se a animação demorou.
          localUnlockAt = (localPausedAt ?? Date.now()) + (reduced.matches ? 0 : clip.pacing.preparation);
        }
        render();
        arenaPerformance.endFlight({
          canSample: () => activeScreen === 'game' && !flight && !activeCharge && !reduced.matches &&
            performanceMatch === match && arena.outcome === null,
          onChange: () => {
            showPerformanceLevel();
            const current = practice || local?.arena || state?.arena;
            if (current) paintAim(current);
          },
        });
        if (local?.computer) scheduleComputer();
        return;
      }
      if (elapsed >= travel) {
        const impactElapsed = elapsed - travel;
        const linger = duration - travel;
        const hold = decisive?.kind === 'knockout' ? Math.min(650, linger * .75) : 0;
        const returnTime = Math.min(clip.pacing?.recovery ?? (weaponPow && shot.impact ? 380 : 420), linger - hold);
        const returnStart = duration - returnTime;
        let follow = target => settleCamera(target, now, 125);
        if (clip.final && nextFighter && returnTime > 0 && elapsed >= returnStart) {
          recoveryCamera ??= camera;
          const t = (elapsed - returnStart) / returnTime;
          follow = (_target, safe, box) => blendCamera(recoveryCamera,
            fitArenaCamera(arena, recoveryTarget, safe, box), t * t * (3 - 2 * t));
        }
        const frame = impactFrame(landed, before, impactElapsed);
        frame.fighters.forEach((fighter, i) => { fighter.drop = clip.drops[i]; });
        drawArena(landed, null, null, null, {...frame,
          elapsed: impactElapsed, profile, healed, compact, materials, decisive, shieldSpent: clip.blocked,
          openedChest: shot.chestReward && before.chest,
          extraShots: fanShots?.slice(0, -1)}, landingView, follow);
      } else {
        const index = elapsed / travel * (path.length - 1);
        const point = path[Math.floor(index)];
        const next = path[Math.ceil(index)];
        const dot = point.map((coordinate, i) => coordinate + (next[i] - coordinate) * (index % 1));
        const rays = fanShots?.slice(0, -1).map(ray => {
          const index = elapsed / travel * (ray.points.length - 1);
          const from = ray.points[Math.floor(index)], to = ray.points[Math.ceil(index)];
          return {path: ray.points, index, tail: ray.points[Math.max(0, Math.floor(index) - 1)],
            point: from.map((coordinate, axis) => coordinate + (to[axis] - coordinate) * (index % 1))};
        });
        playWeaponSound.flightProgress(Math.hypot(next[0] - point[0], next[1] - point[1]),
          1 - dot[1] / HEIGHT, {x: dot[0] / WIDTH});
        const ahead = path[Math.min(path.length - 1, Math.ceil(index) + 4)];
        let cameraPoint = dot;
        if (rays?.length) {
          let weight = 1, x = dot[0], y = dot[1];
          for (const {point} of rays) {
            const influence = Math.max(0, 1 - Math.hypot(point[0] - dot[0], point[1] - dot[1]) / 108);
            weight += influence;
            x += point[0] * influence;
            y += point[1] * influence;
          }
          cameraPoint = [x / weight, y / weight];
        }
        const approach = Math.max(0, Math.min(1, (elapsed / travel - .76) / .24));
        const target = blendCamera(flightCamera(cameraPoint, ahead, flightScale), landingView, approach ** 2 * .5);
        drawArena(before, {point: dot, tail: path[Math.max(0, Math.floor(index) - 1)], repair: clipIndex === 0 ? repair : 0,
          profile, path, index, special: shot.special, muzzleX: toX, angle: fanShots?.at(-1).angle ?? shot.angle,
          facing: shot.facing, elapsed, compact, rays, cameraPoint},
          null, null, null, target, frame => settleCamera(frame, now, 105));
      }
      flight = requestAnimationFrame(animate);
    };
    if (onlineTurn) finishTurnPresentation = () => {
      cancelAnimationFrame(flight);
      animate(performance.now(), true);
    };
    flight = requestAnimationFrame(animate);
  } else if (!flight) {
    paintAim(arena);
    if (canAnimateAir() && !$('shot-form').hasAttribute('data-charging')) {
      paintAir(airCtx, arena, air, touchScreen.matches);
    }
    scheduleAmbient();
  }
  if (!practice && !flight) renderResult(arena, seat);
}

function showPow(value) {
  const slot = $('pow-slot');
  slot.style.setProperty('--charge', value / 60);
  slot.toggleAttribute('data-full', value >= 60);
  text('pow-label', value >= 60 ? 'Tiro POW pronto' : `Tiro POW (${value}/60)`);
  slot.title = $('pow-label').textContent;
}

function weaponPowName(weapon) {
  return 'POW ' + (weapon === 'ventosa' ? 'da ' : 'do ') + WEAPONS[weapon].name;
}

function syncPowReadiness(arena, match, seat) {
  if (powReadinessMatch !== match) {
    powReadinessMatch = match;
    powReadiness = arena.fighters.map(fighter => (fighter.pow || 0) >= 60);
    return;
  }
  arena.fighters.forEach((fighter, index) => {
    const ready = (fighter.pow || 0) >= 60;
    const canHear = practice ? index === 0 : local?.computer ? index === 0 : local ? true : index === seat;
    if (powReadiness[index] === false && ready && canHear) playWeaponSound.event('pow-ready');
    powReadiness[index] = ready;
  });
}

function didWin(arena, seat) {
  return arena.outcome === 'missionWon' || wonMatch(arena, seat);
}

function resultCue(arena, seat, againstComputer = false) {
  if (arena.outcome === 'missionWon') return 'victory';
  if (arena.outcome === 'missionLost') return 'defeat';
  if (arena.outcome === 'draw' || arena.outcome === 'abandoned') return 'game-over';
  if (typeof arena.outcome !== 'number') return '';
  if (againstComputer) return arena.outcome === 0 ? 'victory' : 'defeat';
  return seat === null ? 'game-over' : wonMatch(arena, seat) ? 'victory' : 'defeat';
}

function shotHealing(arena, before, repair = 0) {
  const {last} = arena;
  const {seat} = last;
  if (last.rawDamage !== undefined) {
    const chest = last.chestReward === 'hp' ? last.chestGain ?? 0 : 0;
    return repair + (last.healed ?? 0) + chest;
  }
  return Math.max(0, arena.fighters[seat].hp - before.fighters[seat].hp);
}

function renderMissionStatus(arena) {
  const card = $('mission-status');
  const {mission} = arena;
  card.hidden = !mission;
  if (!mission) return;
  const spec = missionSpec(mission);
  const destroyed = mission.hp.filter(hp => !hp).length;
  const targets = missionTargets(arena);
  const boss = targets.find(target => target.boss);
  const hold = mission.revision === 2 ? spec.hold : spec.hold && mission.limit;
  const targetsStatus = 'Alvos ' + destroyed + '/' + mission.hp.length;
  const progress = hold ? 'Defesa ' + Math.min(hold, arena.shot) + '/' + hold + ' turnos · ' + targetsStatus : targetsStatus;
  text('mission-title', spec.name);
  text('mission-progress', progress + (spec.protection ? ' · ' + spec.protection.name + ' ' + mission.integrity + '%' : '') +
    (boss ? ' · ' + boss.name + ' ' + boss.hp + ' PV' : ''));
  const zones = missionStrikeZones(arena);
  const strike = mission.strike;
  const turns = strike && Math.max(1, strike.turn - arena.shot);
  const alert = arena.outcome ? arena.outcomeReason : zones.length
    ? (strike.name || 'Ofensiva') + ' em ' + turns + (turns === 1 ? ' turno' : ' turnos') +
      (zones.some(zone => zone.shelter) ? ' · Abrigo na ilha móvel' : ' · Área marcada') : '';
  text('mission-alert', alert);
  const event = arena.last?.missionStrike;
  const hits = event?.hits ?? [];
  const lostLife = hits.reduce((sum, hit) => sum + (hit.damage ?? 0), 0);
  const absorbed = hits.reduce((sum, hit) => sum + (hit.absorbedDamage ?? hit.absorbed ?? 0), 0);
  text('mission-event', event ? ['Ofensiva: ' + (event.name || 'Ataque inimigo'),
    hits.length ? hits.length + (hits.length === 1 ? ' atingido' : ' atingidos') : 'Equipe ilesa',
    lostLife ? '−' + lostLife + ' PV da equipe' : '',
    absorbed ? absorbed + ' absorvidos' : '',
    event.protectionDamage ? 'Defesa −' + event.protectionDamage + '%' : '',
    event.brokePlank ? 'Tábua rompida' : '',
  ].filter(Boolean).join(' · ') : '');
  card.setAttribute('aria-label', [spec.name, spec.objective, progress,
    ...targets.map(target => target.name + ' com ' + target.hp + ' PV'), alert].filter(Boolean).join('. '));
}

function readStoredPrecisionBest(map) {
  try { return readPrecisionRecord(JSON.parse(localStorage.getItem('arco_precision_best_v1_' + map))); }
  catch { return null; }
}

function precisionBest(map) {
  if (!precisionBests.has(map)) precisionBests.set(map, readStoredPrecisionBest(map));
  return precisionBests.get(map);
}

function recordPrecisionBest(arena) {
  const attempt = arena.precision.attempt;
  achievements.award(precisionAchievement(arena.map, attempt));
  const best = precisionBest(arena.map);
  const saved = readStoredPrecisionBest(arena.map);
  if (saved && saved.distance <= attempt.distance && (!best || saved.distance < best.distance)) {
    precisionBests.set(arena.map, saved);
    return;
  }
  if (best && best.distance <= attempt.distance) return;
  const record = precisionRecord(attempt);
  precisionBests.set(arena.map, record);
  try { localStorage.setItem('arco_precision_best_v1_' + arena.map, JSON.stringify(record)); } catch {}
}

for (const map of Object.keys(PRECISION_CHALLENGES)) {
  achievements.award(precisionAchievement(map, readStoredPrecisionBest(map)));
}

const precisionDistance = new Intl.NumberFormat('pt-BR', {maximumFractionDigits: 1});
function renderPrecisionStatus(arena) {
  $('precision-status').hidden = !arena.precision;
  if (!arena.precision) return false;
  achievements.showPrecision('precision:' + arena.map);
  const {name, tip} = PRECISION_CHALLENGES[arena.map];
  const attempt = arena.precision.attempt;
  const best = precisionBest(arena.map);
  const distance = entry => precisionDistance.format(entry.distance) + ' m do centro';
  text('precision-title', name);
  text('precision-tip', tip);
  text('precision-attempt', attempt ? (attempt.hit ? 'Acerto' : 'Fora do alvo') + ' · ' + distance(attempt) : '');
  text('precision-best', best ? 'Melhor · ' + distance(best) + ' · ' + best.angle + '° · ' + best.power + '%' : 'Melhor · sem tentativas');
  text('shot-count', 'Tentativas: ' + arena.precision.attempts);
  text('shot-status', '');
  fighterReadout = 'Desafio de precisão · ' + name;
  canvas.setAttribute('aria-label', fighterReadout);
  playWeaponSound.setTension(0);
  return true;
}

function showShotReadout(arena, seat, shieldSpent = false, healed, material) {
  if (renderPrecisionStatus(arena)) {
    renderMissionStatus(arena);
    return;
  }
  const fighters = arena.fighters;
  const group = Boolean(arena.mission) || fighters.length > 2;
  const lowestLife = Math.min(...fighters.filter(fighter => !group || fighter.hp > 0).map(fighter => fighter.hp));
  playWeaponSound.setTension(arena.outcome === null ? Math.max(0, Math.min(1, (42 - lowestLife) / 42)) : 0);
  fighterReadout = fighters.map((fighter, i) => {
    const wIcon = WEAPONS[fighter.weapon]?.icon || '🧱';
    const status = group && !fighter.hp ? 'Eliminado' : fighter.hp + ' de vida';
    return wIcon + ' ' + combatName(arena, i) + ' · ' + status +
      (arena.mode === 'duplas' ? ' · ' + teamName(i) : '');
  }).join('. ');
  canvas.setAttribute('aria-label', 'Arena. ' + fighterReadout);
  const limit = turnLimit(arena);
  const shotNumber = arena.outcome !== null ? arena.shot : Math.min(limit, arena.shot + 1);
  let count = practice ? 'Disparos: ' + arena.shot : 'Turno ' + shotNumber + ' de ' + limit;
  if (!practice && group && arena.outcome === null && !fighters[seat].hp)
    count += ' · Você foi eliminado';
  if (!practice && !arena.mission && arena.outcome === null && arena.shot >= limit - 5) {
    const teams = arena.mode === 'duplas';
    const life = teams ? teamLife(arena) : fighters.map(fighter => fighter.hp);
    const best = Math.max(...life);
    const leaders = life.flatMap((hp, i) => hp === best ? [i] : []);
    count += leaders.length > 1 ? ' · Empate' : ' · ' +
      (teams ? teamNames[leaders[0]] : combatName(arena, leaders[0])) + ' vencendo';
  }
  text('shot-count', arena.mode === 'duplas' ? '2×2 · ' + count : count);
  renderMissionStatus(arena);
  const last = arena.last;
  const actor = last && combatName(arena, last.seat);
  const targetName = i => i === seat && (!local || local.computer || practice) ? 'você' : combatName(arena, i);
  const targets = last && !last.reason ? shotTargets(last) : [];
  const damageReadout = targets.filter(target => target.damage > 0)
    .map(target => target.damage + ' de dano a ' + targetName(target.seat)).join(' e ');
  const special = specialProfile(last?.special);
  const support = last?.support;
  const supportNameInShot = rangedSupport(last?.special)?.name;
  const supportReadout = support && (support.seat == null ? supportNameInShot + ' de ' + actor + ' não atingiu um aliado.'
    : support.healed > 0 ? combatName(arena, support.seat) + ' recuperou ' + support.healed + ' PV com o apoio de ' + actor + '.'
      : support.shield > 0 ? combatName(arena, support.seat) + ' recebeu Escudo de ' + actor + '.'
        : combatName(arena, support.seat) + (last.special === 'reparoAliado' ? ' já estava com vida cheia.' : ' já estava protegido.'));
  const feedback = supportReadout || (last?.teleport
    ? actor + (last.teleport.moved ? ' pousou com Salto de Vento.' : ' não encontrou pouso para o Salto de Vento.')
    : damageReadout ? actor + ' causou ' + damageReadout + '.'
      : last ? displayedShotFeedback(arena, 'O disparo de ' + actor, material) : '');
  const shieldActive = arena.outcome === null && fighters.some(fighter => fighter.hp > 0 && fighter.shield > 0);
  const shieldFeedback = targets.filter(target => target.absorbedDamage !== undefined ||
      !group && shieldSpent)
    .map(target => {
      const owner = 'O escudo de ' + combatName(arena, target.seat);
      if (target.absorbedDamage > 0) return owner + ' absorveu ' + target.absorbedDamage + ' de dano.';
      if (target.absorbedDamage === 0) return owner + ' terminou sem absorver dano.';
      return owner + (target.damage > 0 ? ' reduziu o dano.' : ' terminou.');
    }).join(' ');
  const activePower = shieldActive ? (arena.mission ? 'Escudo ativo até receber um ataque.' : 'Escudo ativo até o próximo tiro rival.') : '';
  const missionHits = last?.missionHits?.map(hit => `${hit.name} perdeu ${hit.damage} PV${hit.destroyed ? ' e caiu' : ''}`).join(' · ');
  const selfDamage = last?.selfHit?.damage > 0
    ? `${combatName(arena, last.selfHit.seat)} perdeu ${last.selfHit.damage} PV no próprio disparo.` : '';
  const strike = last?.missionStrike;
  const raidFeedback = strike ? [strike.name || 'Ofensiva inimiga', ...(strike.hits ?? []).map(hit => {
    const absorbed = hit.absorbedDamage ?? hit.absorbed;
    return combatName(arena, hit.seat) + ' perdeu ' + hit.damage + ' PV' +
      (absorbed > 0 ? ' e teve ' + absorbed + ' absorvidos' : '') + (hit.moved ? ' e foi empurrado' : '');
  }),
    strike.protectionDamage ? 'Objetivo perdeu ' + strike.protectionDamage + ' de integridade' : ''].filter(Boolean).join(' · ') : '';
  const protectionFeedback = last?.protectionDamage ? 'Objetivo perdeu ' + last.protectionDamage + ' de integridade' : '';
  const fallFeedback = last?.falls?.filter(fall => fall.voidFall).map(fall =>
    `${combatName(arena, fall.seat)} ${group && arena.rule === 'demolicao'
      ? 'foi eliminado ao cair.' : 'caiu e perdeu ' + fall.damage + ' de vida.'}`).join(' ');
  const weapon = last && arena.fighters[last.seat].weapon;
  const powerLabel = last && isWeaponPow(weapon, last.special) ? weaponPowName(weapon) : special?.label;
  const usedPower = last?.items?.length === 2 ? actor + ' combinou ' + last.items.map(supportName).join(' e ')
    : powerLabel && !(activePower && last.special === 'casca') ? `${actor} usou ${powerLabel}` : '';
  const highlight = hitLabel(last?.damage);
  const status = $('shot-status');
  if (healed !== undefined || status.dataset.shot !== String(arena.shot)) {
    status.dataset.healed = healed || 0;
    status.dataset.shot = arena.shot;
  }
  const healing = actor && Number(status.dataset.healed) > 0 ? `${actor} recuperou ${status.dataset.healed} de vida` : '';
  const feature = mapFeature(arena);
  const warning = arena.outcome === null && (feature?.kind === 'gust' && feature.active ? 'Rajada neste turno'
    : MAPS[arena.map].windScale ? 'Atenção às rajadas do cânion' : '');
  text('shot-status', [usedPower, highlight, missionHits || feedback, selfDamage, fallFeedback, healing, shieldFeedback, activePower, protectionFeedback, raidFeedback, warning].filter(Boolean).join(' · '));
}

function announceImpact() {
  text('impact-announcement', [$('shot-status').textContent, fighterReadout, $('shot-count').textContent]
    .filter(Boolean).join(' · '));
}

function canAnimateAir() {
  const charging = $('shot-form').hasAttribute('data-charging');
  return canAnimateArena() && !airCanvas.hidden && arenaPerformance.level < 2 &&
    (!charging || !touchScreen.matches && arenaPerformance.level === 0);
}

function canAnimateArena() {
  return !mapDrag && !document.hidden && !reduced.matches && !$('shot-form').inert &&
    !$('exit-dialog').open && !$('help-dialog').open && !state?.pause?.active &&
    (practice || local || connected);
}

function refreshAir(arena, now, quiet) {
  const mobile = touchScreen.matches;
  const lighterBackground = arenaPerformance.level > 0;
  const interval = lighterBackground ? (quiet ? 360 : 250) : quiet ? (mobile ? 200 : 135) : (mobile ? 132 : 95);
  if (now - air.last < interval) return;
  advanceAir(air, now, arena.wind);
  paintAir(airCtx, arena, air, lighterBackground || mobile || quiet, quiet || lighterBackground);
}

function scheduleAmbient() {
  clearTimeout(ambientFrame);
  if (reduced.matches || activeScreen !== 'game' || flight || document.hidden ||
      (practice || local?.arena || state?.arena)?.outcome !== null) return;
  const stepping = actorLayers.some(layer => layer.step) || performance.now() - turnHighlightAt < 440;
  const mobile = touchScreen.matches;
  const charging = $('shot-form').hasAttribute('data-charging');
  ambientFrame = setTimeout(() => {
    const arena = practice || local?.arena || state?.arena;
    if (arena && aimFrame && !flight && canAnimateArena()) {
      const now = performance.now();
      const stillCharging = $('shot-form').hasAttribute('data-charging');
      if (canAnimateAir()) refreshAir(arena, now, stillCharging);
      if (!stillCharging) {
        for (const layer of actorLayers) {
          if (layer.node.hidden || !layer.options) continue;
          paintActor(layer, now);
        }
      }
    }
    scheduleAmbient();
  }, charging ? (mobile ? 200 : 135) : stepping ? 38 : mobile ? 134 : 100);
}

document.addEventListener('visibilitychange', () => {
  if (document.hidden) resetStick();
  arenaPerformance.resetTiming();
  scheduleAmbient();
});
reduced.addEventListener('change', () => {
  if (activeScreen === 'game' && !flight) render();
});

function drawResultPoses(arena, now = 240) {
  const node = $('result-poses');
  const draw = arena.outcome === 'draw';
  node.hidden = typeof arena.outcome !== 'number' && !draw && !arena.mission;
  if (node.hidden) return;
  const pen = node.getContext('2d');
  pen.clearRect(0, 0, node.width, node.height);
  pen.save();
  pen.scale(2, 2);
  if (draw) paintCombatArt(pen, 'draw', 80, 27, {size: 41});
  arena.fighters.forEach((fighter, i) => {
    const group = arena.fighters.length > 2;
    const x = group ? (i + .5) * 160 / arena.fighters.length : i ? 114 : 46;
    if (!draw) paintCombatArt(pen, didWin(arena, i) ? 'victory' : 'defeat', x, 20, {size: group ? 29 : 38});
    pen.save();
    pen.translate(x, 70);
    const scale = group ? .68 : 1;
    pen.scale(scale, scale);
    drawCharacter(pen, {...fighter, x: 0}, 0, {seat: i, now,
      facing: group ? (x < 80 ? 1 : -1) : undefined,
      variant: arena.fighters.slice(0, i).some(other => other.kit === fighter.kit),
      result: draw ? 0 : didWin(arena, i) ? 1 : -1, reduced: reduced.matches, showWeapon: false});
    pen.restore();
  });
  pen.restore();
}

function renderResult(arena, seat) {
  const dialog = $('result-dialog');
  if (arena.outcome === null) {
    if (dialog.open) dialog.close();
    $('result-details').open = false;
    return;
  }
  const won = arena.outcome === 'missionWon' ||
    (local && !local.computer ? typeof arena.outcome === 'number' : wonMatch(arena, local ? 0 : seat));
  achievements.showResult(missionAchievement(arena), won);
  if (!dialog.open) {
    drawResultPoses(arena);
    if (!reduced.matches && (typeof arena.outcome === 'number' || arena.outcome === 'missionWon')) {
      const start = performance.now();
      const cheer = () => {
        if (!dialog.open || reduced.matches || document.hidden) return;
        const elapsed = performance.now() - start;
        drawResultPoses(arena, elapsed);
        if (elapsed < 1450) ambientFrame = setTimeout(cheer, 80);
      };
      ambientFrame = setTimeout(cheer, 80);
    }
  }
  const names = arena.fighters.map((_, i) => combatName(arena, i));
  resultStats.replaceChildren(...arena.fighters.map((fighter, i) => {
    const section = document.createElement('section');
    section.className = 'result-player-stats';
    const heading = document.createElement('h3');
    heading.textContent = arena.mode === 'duplas' ? names[i] + ' · ' + teamName(i) : names[i];
    const data = fighter.stats || {};
    const hits = data.hits || 0;
    const shots = data.shots || 0;
    const used = {...data.specials};
    const equipped = fighter.power || fighter.kit;
    if (fighter.used) used[equipped] ??= 1;
    for (const {id} of SUPPORT_ITEMS) {
      if (fighter.items?.[id]) used[id] ??= 1;
    }
    if (arena.lastBySeat?.[i]?.special === 'pow') used.pow ??= 1;
    const specials = Object.entries(used).map(([id, count]) => {
      const label = id === 'pow' ? weaponPowName(fighter.weapon || 'tijolo')
        : POWERS[id]?.name ?? SUPPORT_ITEMS.find(item => item.id === id)?.name ?? id;
      return count > 1 ? label + ' ×' + count : label;
    });
    const specialization = weaponSpecialization(fighter.weapon, fighter.specialization);
    const values = [
      ...(specialization ? [['Arma', WEAPONS[fighter.weapon].name + ' · ' + specialization.name]] : []),
      ['Turnos', fighter.turns || 0],
      ['Projéteis de ataque', shots],
      ['Projéteis que acertaram', hits],
      ['Projéteis que erraram', Math.max(0, shots - hits)],
      ['Dano direto causado', data.damageDealt || 0],
      ...(data.enemyFalls ? [['Quedas adversárias provocadas', data.enemyFalls], ['PV perdidos nessas quedas', data.enemyFallDamage || 0]] : []),
      ['Vida restante', fighter.hp],
      ['Especiais usados', specials.join(', ') || 'Nenhum'],
    ];
    const list = document.createElement('dl');
    for (const [label, value] of values) {
      const pair = document.createElement('div');
      const term = document.createElement('dt');
      const detail = document.createElement('dd');
      term.textContent = label;
      detail.textContent = String(value);
      pair.append(term, detail);
      list.append(pair);
    }
    section.append(heading, list);
    return section;
  }));
  resultStatsPages.show(resultStats.children, {keepPage: dialog.open});
  const teams = arena.mode === 'duplas';
  if (arena.mission) {
    const destroyed = arena.mission.hp.filter(hp => !hp).length;
    text('result-score', arena.outcomeReason + ' · ' + destroyed + '/' + arena.mission.hp.length + ' alvos derrubados');
  } else if (teams) {
    const life = teamLife(arena);
    const score = state.teamScore ?? [0, 0];
    text('result-score', teamNames.map((name, i) => name + ' · ' + life[i] + ' PV · ' +
      score[i] + (score[i] === 1 ? ' vitória' : ' vitórias')).join(' | '));
  } else {
    const life = arena.fighters.map((fighter, i) => names[i] + ' ' + fighter.hp).join(' × ');
    text('result-score', !local && arena.outcomeReason ? life + ' · ' + arena.outcomeReason : life);
  }
  if (local) {
    text('result-title', arena.outcome === 'draw' ? 'Empate' : names[arena.outcome] + ' venceu!');
    const limit = turnLimit(arena);
    const reason = arena.outcomeReason ?? (arena.fighters.some(fighter => fighter.hp <= 0) ? 'Nocaute'
      : arena.shot >= limit ? 'Limite de turnos' : '');
    text('result-hint', [reason, `Turno ${arena.shot}/${limit}`].filter(Boolean).join(' · '));
    text('rematch', 'Jogar novamente');
    $('rematch').hidden = $('rematch').disabled = false;
    if (resultId !== local.id && !$('exit-dialog').open) {
      resultId = local.id;
      const cue = resultCue(arena, null, local.computer);
      if (cue) playWeaponSound.event(cue, {character: arena.fighters[cue === 'victory' ? 0 : 1]?.kit});
      if (!dialog.open) dialog.showModal();
    }
    return;
  }
  text('result-title', arena.outcome === 'missionWon' ? 'Missão concluída' : arena.outcome === 'missionLost' ? 'Missão encerrada'
    : arena.outcome === 'draw' ? 'Empate' : arena.outcome === 'abandoned' ? 'Duelo encerrado'
    : (teams ? teamName(arena.outcome) : names[arena.outcome]) + ' venceu!');
  const accepted = state.ready?.includes(identity?.id);
  const participants = rematchParticipants();
  const waiting = participants.filter(player => !state.ready?.includes(player.id));
  const departed = participants.some(player => player.left);
  const offline = participants.filter(player => !player.left && !player.online);
  const everyoneReady = waiting.length === 0;
  text('rematch', everyoneReady ? (arena.mission ? 'Começar missão' : 'Começar revanche')
    : arena.mission ? 'Refazer missão' : 'Jogar novamente');
  $('rematch').hidden = arena.outcome === 'abandoned';
  $('rematch').disabled = !connected || Boolean(pending) || participants.length < 2 ||
    departed || offline.length > 0 || Boolean(accepted && !everyoneReady);
  text('result-hint', arena.outcome === 'abandoned' ? 'O outro jogador saiu.'
    : participants.length < 2 ? 'É preciso ter duas pessoas para refazer a missão.'
      : departed ? 'A revanche precisa de todos os participantes da partida.'
        : !connected || offline.some(player => player.id === identity?.id) ? 'Reconectando… Sua sala continua salva.'
          : offline.length ? 'Aguardando a reconexão de ' + offline.map(player => player.name).join(', ') + '.'
            : accepted && !everyoneReady ? 'Aguardando ' + waiting.map(player => player.name).join(', ') + '.' : '');
  if (state.matchId !== resultId && !$('exit-dialog').open && !$('help-dialog').open) {
    resultId = state.matchId;
    const cue = resultCue(arena, seat);
    if (cue) playWeaponSound.event(cue, {character: arena.fighters[cue === 'defeat' && !arena.mission ? arena.outcome : seat]?.kit});
    if (!dialog.open) dialog.showModal();
  }
}

function resetTacticalCamera() {
  cancelAnimationFrame(tacticalFrame);
  tacticalFrame = 0;
  tacticalTransition = null;
  tacticalZoom = 1;
  manualCamera = false;
}

function beginManualCamera(arena) {
  if (manualCamera) return;
  const view = aimFrame?.view ?? visibleArena();
  resetTacticalCamera();
  const center = arenaViewport({x: 0, y: 0}, arena.map);
  tacticalZoom = view.scaleX / center.scaleX;
  viewportOffset = {x: view.x - center.x, y: view.y - center.y};
  manualCamera = true;
}

function frameAim(point) {
  const arena = practice || local?.arena || state?.arena;
  if (!arena || flight) return;
  const from = aimFrame?.view ?? visibleArena();
  resetTacticalCamera();
  const center = arenaViewport({x: 0, y: 0}, arena.map);
  tacticalZoom = point ? 1.2 : 1;
  const framed = point ? focusCamera(point, arena.map, tacticalZoom) : center;
  viewportOffset = {x: framed.x - center.x, y: framed.y - center.y};
  if (reduced.matches || arenaPerformance.level >= 2) { paintAim(arena); return; }
  tacticalTransition = {from, start: performance.now()};
  function settle() {
    if (activeScreen !== 'game' || flight) { resetTacticalCamera(); return; }
    paintAim(practice || local?.arena || state?.arena || arena);
    tacticalFrame = tacticalTransition ? requestAnimationFrame(settle) : 0;
  }
  tacticalFrame = requestAnimationFrame(settle);
}

function visibleArena() {
  const map = (practice || local?.arena || state?.arena)?.map;
  const center = arenaViewport({x: 0, y: 0}, map);
  const target = cameraFrame(center.x + viewportOffset.x, center.y + viewportOffset.y, center.scaleX * tacticalZoom);
  if (!tacticalTransition) return target;
  const progress = Math.min(1, (performance.now() - tacticalTransition.start) / 190);
  if (progress === 1 || reduced.matches) { tacticalTransition = null; return target; }
  return blendCamera(tacticalTransition.from, target, 1 - (1 - progress) ** 3);
}

function paintShotPreview(trajectory) {
  const points = trajectory?.points ?? [];
  previewCanvas.hidden = !aimFrame?.guide;
  if (previewCanvas.hidden) return;
  const {width, height, view, unitX, unitY, spriteX, spriteY, guide} = aimFrame;
  const {scaleX, scaleY} = view;
  if (previewCanvas.width !== width) previewCanvas.width = width;
  if (previewCanvas.height !== height) previewCanvas.height = height;
  previewCtx.resetTransform();
  previewCtx.clearRect(0, 0, width, height);
  previewCtx.setTransform(width / WIDTH * scaleX, 0, 0, height / HEIGHT * scaleY,
    -view.x * width / WIDTH * scaleX, -view.y * height / HEIGHT * scaleY);
  const start = 30, end = 180, spacing = 12;
  const facing = guide.facing;
  const radians = guide.angle * Math.PI / 180;
  const dx = Math.cos(radians) * facing * spriteX / unitX;
  const dy = -Math.sin(radians) * spriteY / unitY;
  const originX = (guide.x + facing * 10 * spriteX) / unitX;
  const originY = (guide.y + 16 - 17 * spriteY) / unitY;
  const muzzle = 23;
  const tip = muzzle + (points.length ? 34 : 66) / Math.hypot(dx, dy);
  const angleStartX = originX + dx * muzzle;
  const angleStartY = originY + dy * muzzle;
  const angleEndX = originX + dx * tip;
  const angleEndY = originY + dy * tip;
  const angleDX = angleEndX - angleStartX;
  const angleDY = angleEndY - angleStartY;
  const angleLengthSquared = angleDX ** 2 + angleDY ** 2;
  let length = 0, nextDot = start;
  previewCtx.save();
  previewCtx.scale(unitX, unitY);
  previewCtx.fillStyle = '#c7f3ff';
  previewCtx.strokeStyle = '#172b2d';
  previewCtx.lineWidth = 2;
  const dot = (x, y) => {
    const sx = x / unitX, sy = y / unitY;
    const projection = ((sx - angleStartX) * angleDX + (sy - angleStartY) * angleDY) / angleLengthSquared;
    const nearest = Math.max(0, Math.min(1, projection));
    // Keep the visible trajectory on its real path and skip marks touching the angle guide.
    if (Math.hypot(sx - angleStartX - nearest * angleDX, sy - angleStartY - nearest * angleDY) < 10) return;
    previewCtx.beginPath();
    previewCtx.arc(sx, sy, 2.7, 0, 2 * Math.PI);
    previewCtx.stroke();
    previewCtx.fill();
  };
  for (let i = 1; i < points.length; i++) {
    const [fromX, fromY] = points[i - 1];
    const [px, py] = points[i];
    const segment = Math.hypot((px - fromX) / unitX, (py - fromY) / unitY);
    if (!segment) continue;
    while (nextDot <= length + segment) {
      if (nextDot > end) break;
      const t = (nextDot - length) / segment;
      previewCtx.globalAlpha = 1 - (nextDot - start) / (end - start) * .32;
      dot(fromX + (px - fromX) * t, fromY + (py - fromY) * t);
      nextDot += spacing;
    }
    if (nextDot > end) break;
    length += segment;
  }
  if (nextDot === start && length > 0) dot(...points.at(-1));
  previewCtx.globalAlpha = 1;
  previewCtx.setLineDash([7, 5]);
  previewCtx.lineCap = 'round';
  previewCtx.beginPath();
  previewCtx.moveTo(angleStartX, angleStartY);
  previewCtx.lineTo(angleEndX, angleEndY);
  previewCtx.strokeStyle = '#142923';
  previewCtx.lineWidth = 5;
  previewCtx.stroke();
  previewCtx.strokeStyle = '#ffe3a2';
  previewCtx.lineWidth = 2.5;
  previewCtx.stroke();
  previewCtx.restore();
}

function refreshAimGuides(arena, options = shotOptions()) {
  let trajectory;
  if (arena && !arena.classicAim && aimFrame?.guide && !$('fire').disabled && aimSeat === arena.turn &&
      $('shot-form').hasAttribute('data-charging')) {
    const shot = {...options, power: Math.max(manualPowerMin, options.power)};
    const signature = JSON.stringify(shot);
    if (trajectoryPreview?.arena !== arena || trajectoryPreview.signature !== signature) {
      trajectoryPreview = {arena, signature, trajectory: aim(arena, shot)};
    }
    trajectory = trajectoryPreview.trajectory;
  } else {
    trajectoryPreview = null;
  }
  paintShotPreview(trajectory);
}

function queueAimRefresh() {
  if (aimRefreshFrame) return;
  aimRefreshFrame = requestAnimationFrame(now => {
    aimRefreshFrame = 0;
    if (activeScreen !== 'game' || flight || !aimFrame?.guide) return;
    const arena = practice || local?.arena || state?.arena;
    if (!arena || arena.turn !== aimSeat || $('fire').disabled) return;
    const options = shotOptions();
    aimFrame.guide.angle = options.angle;
    const layer = actorLayers[aimSeat];
    if (layer?.options && !layer.node.hidden && !mapDrag) {
      layer.options.angle = options.angle;
      paintActor(layer, now);
    }
    refreshAimGuides(arena, options);
  });
}

function paintAim(arena) {
  cancelAnimationFrame(aimRefreshFrame);
  aimRefreshFrame = 0;
  const previous = previousShots[aimSeat];
  const canAim = !$('fire').disabled && aimSeat === arena.turn;
  const options = shotOptions();
  const x = canAim ? movementTarget(arena, options.move) : null;
  const guide = canAim && {
    x, y: fighterGround(arena, arena.fighters[arena.turn], x) - 16, angle: options.angle,
    facing: shotDirection(arena, options.direction),
    impulse: options.skill && (arena.fighters[arena.turn].power || arena.fighters[arena.turn].kit) === 'salto',
  };
  const point = previous?.impact ?? previous?.landing ?? arena.precision?.attempt?.closest;
  aimFrame = drawArena(arena, null, guide, canAim && point ? {point, missed: !previous?.impact} : null);
  const weapon = arena.fighters[arena.last?.seat]?.weapon;
  if (reduced.matches && aimFrame && staticFeedback?.shot === arena.shot && isWeaponPow(weapon, arena.last?.special)) {
    const {unitX, unitY} = aimFrame;
    drawWeaponPowImpact(ctx, {weapon, point: arena.last.impact, elapsed: 0, unitX, unitY, compact: true, reducedMotion: true});
  }
  if (!mapDrag) drawMiniMap($('mini-map'), arena, guide?.x);
  if (aimFrame && guide) Object.assign(aimFrame, {seat: arena.turn, x: guide.x, guide});
  refreshAimGuides(arena, options);
}

function powerTrackPosition(value) {
  const {min, max} = $('power');
  const fraction = (value - Number(min)) / (Number(max) - Number(min));
  return Math.max(0, Math.min(1, fraction));
}

function showPower(power) {
  text('power-value', power + '%');
  $('power-fill').style.transform = 'scaleX(' + powerTrackPosition(power) + ')';
}

function renderTimeline(arena, shot) {
  const timeline = $('timeline');
  timeline.hidden = !usesTimeline(arena) || arena.outcome !== null;
  if (timeline.hidden) return;
  const order = timelineOrder(arena, shot);
  if (!shot) {
    const current = order.findIndex(entry => entry.seat === arena.turn);
    if (current > 0) order.unshift(order.splice(current, 1)[0]);
  }
  const surcharge = shot && shotSupportItems(shot).length === 2 ? ' (' + ITEM_COMBO_SURCHARGE + ' da combinação)' : '';
  const first = order[0] && combatName(arena, order[0].seat);
  const delay = shot ? shotDelay(shot, arena) : 0;
  const label = $('timeline-label');
  const description = shot ? 'Próxima vez prevista: ' + first + '. +' + delay + ' de atraso no disparo' + surcharge
    : 'Linha do Tempo. Na vez: ' + first;
  text('timeline-label', shot ? 'Próx. ' + first + ' · +' + delay : 'Na vez: ' + first);
  label.setAttribute('aria-label', description);
  label.title = description;
  const entries = order.map(({seat, delay}) => ({
    label: combatName(arena, seat), delay, kit: arena.fighters[seat].kit,
    current: seat === arena.turn, color: fighterColor(arena, seat),
  }));
  const list = $('timeline-order');
  const signature = JSON.stringify(entries);
  if (list.dataset.order === signature) return;
  list.dataset.order = signature;
  list.replaceChildren(...entries.map(({label, delay, color, current, kit}) => {
    const item = document.createElement('li');
    item.toggleAttribute('data-current', current);
    if (current) item.setAttribute('aria-current', 'true');
    const portrait = document.createElement('img');
    portrait.className = 'timeline-portrait';
    portrait.alt = '';
    portrait.width = portrait.height = 24;
    portrait.decoding = 'async';
    portrait.src = './art/' + kit + '.png';
    const name = document.createElement('span');
    name.textContent = label;
    name.title = label;
    const value = document.createElement('strong');
    value.textContent = String(delay);
    value.setAttribute('aria-label', delay + ' de atraso');
    if (color) item.style.setProperty('--timeline-color', color);
    item.append(portrait, name, value);
    return item;
  }));
}

function showAim(redraw = true) {
  const arena = practice || local?.arena || state?.arena;
  if (!arena) return;
  const fighter = arena.fighters[aimSeat];
  const enabled = !$('fire').disabled;
  const range = moveLimit(fighter.power || fighter.kit, $('skill').checked && !$('skill').disabled, fighter.kit);
  movement = Math.max(-range, Math.min(range, movement));
  const options = shotOptions();
  const items = shotSupportItems(options);
  const repairing = items.includes('reparo');
  const support = rangedSupport(items[0]);
  const itemRule = arena.itemCombos ? 'Até 2 itens por disparo' : '1 item por disparo';
  const selectedItems = items.map(supportName).join(' + ');
  note('support-turn-note', !enabled || arena.precision ? '' : supportComboNotice ||
    (support ? support.name + ' · Mire em um aliado' : selectedItems ? 'Selecionado: ' + selectedItems : itemRule));
  text('support-item-rule', itemRule);
  renderTimeline(airborneArena || arena, enabled && !flight ? options : undefined);
  const power = fighter.power || fighter.kit;
  const impulse = enabled && options.skill && power === 'salto';
  note('power-ready', enabled && options.skill && !mobilePowers.matches
    ? impulse ? `Impulso · até ${range} m` : powerReadyText[power] : '');
  $('shot-form').toggleAttribute('data-impulse', impulse);
  $('fire-help').hidden = mobilePowers.matches && (!mobileHintVisible || adjBox.checked || repairing);
  text('fire-help', support ? 'Mire em um aliado' : repairing ? 'Reparo ao disparar'
    : adjBox.checked ? 'Defina a força' : 'Segure e solte');
  const facing = shotDirection(arena, options.direction);
  text('aim-direction', facing < 0 ? '←' : '→');
  $('aim-direction').setAttribute('aria-label', facing < 0
    ? 'Mirando à esquerda. Virar para a direita' : 'Mirando à direita. Virar para a esquerda');
  text('angle-value', options.angle + '°');
  $('angle-needle').style.transform = 'rotate(' + -options.angle + 'deg)';
  showPower(options.power);
  const movable = enabled && !arena.precision;
  const displacement = movable ? movementTarget(arena, movement) - fighter.x : 0;
  text('move-value', (displacement < 0 ? '← ' : displacement > 0 ? '→ ' : '') + Math.abs(displacement) + ' m');
  for (const [id, direction] of [['move-left', -1], ['move-right', 1]]) {
    const next = Math.max(-range, Math.min(range, movement + direction * 6));
    $(id).disabled = !movable || movementTarget(arena, next) - fighter.x === displacement;
  }
  const previous = previousShots[aimSeat];
  const mark = $('power-mark');
  mark.hidden = previous?.power == null;
  if (!mark.hidden) {
    const position = powerTrackPosition(previous.power);
    mark.style.left = position * 100 + '%';
    mark.toggleAttribute('data-end', position >= .85);
  }
  $('aim-history').hidden = previous?.angle == null || previous?.power == null;
  $('use-last-aim').hidden = $('aim-history').hidden;
  $('use-last-aim').disabled = !enabled || Boolean(flight || activeCharge);
  if (!$('aim-history').hidden) {
    text('last-shot-angle', previous.angle + '°');
    text('last-shot-power', previous.power + '%');
  }
  if (redraw && !flight) paintAim(arena);
}

function render(previous) {
  const arena = practice || local?.arena || state?.arena;
  if (arena) renderGame(arena, previous);
  else if (table || attempt) renderLobby();
}

function send(type, fields = {}) {
  if (pending) return;
  // O rascunho continua disponível enquanto o servidor confirma esta combinação.
  const command = {type, ...fields};
  if (Array.isArray(fields.supportItems)) command.supportItems = [...fields.supportItems];
  if (!table?.send(command)) return;
  pending = {...command, revision: state.revision};
  if (type === 'kit') lobbyChoiceNotice = '';
  note('notice');
  render();
}

function clearLobbyRetry() {
  clearTimeout(lobbyRetryTimer);
  lobbyRetryTimer = null;
}

function lobbyChoiceFailed(message) {
  clearLobbyRetry();
  pending = null;
  lobbyChoiceNotice = message;
}

function retryLobbyChoice() {
  if (pending?.retry !== 'sync' || !connected || exitPending || state?.phase !== 'lobby' ||
      state.revision === pending.revision || !identity?.id || state.players?.[state.seat]?.id !== identity.id) return;
  const {revision, retry, ...command} = pending;
  if (!table?.send(command)) return;
  clearLobbyRetry();
  pending = {...command, revision: state.revision, retry: 'sent'};
  lobbyChoiceNotice = 'Sala atualizada. Salvando suas escolhas…';
}

function recoverLobbyChoice(message, run) {
  if (message !== 'A partida foi atualizada. Aguarde a sincronização e tente novamente.' ||
      pending?.type !== 'kit' || typeof pending.confirmed !== 'boolean' || state?.phase !== 'lobby' || exitPending) return false;
  if (pending.retry) {
    lobbyChoiceFailed('A sala mudou novamente. Suas escolhas estão guardadas. Tente novamente.');
    render();
    return true;
  }
  pending.retry = 'sync';
  const expected = pending;
  lobbyChoiceNotice = 'Atualizando a sala. Suas escolhas estão guardadas…';
  render();
  // A fila de transporte ainda libera o pedido rejeitado depois de onError.
  clearLobbyRetry();
  lobbyRetryTimer = setTimeout(() => {
    if (generation !== run || pending !== expected || exitPending) return;
    lobbyChoiceFailed('Não foi possível atualizar a sala a tempo. Suas escolhas estão guardadas. Tente novamente.');
    render();
  }, 12000);
  setTimeout(() => {
    if (generation !== run || pending !== expected || exitPending) return;
    if (state?.revision === expected.revision) table?.reconnect();
    else {
      retryLobbyChoice();
      render();
    }
  }, 0);
  return true;
}

function closeSession() {
  if (practice) endHudTrial();
  resetPerformance('');
  resetTacticalCamera();
  tacticalMap.close();
  shotReplay.set(null);
  haptics.reset();
  hideCombatCue();
  clearTimeout(staticFeedbackTimer);
  staticFeedback = null;
  clearTimeout(staticRepairTimer);
  staticRepair = null;
  mobilePaletteTurn = '';
  $('selected-power-marker').hidden = true;
  playWeaponSound.chargeEnd(false);
  playWeaponSound.flightStop();
  playWeaponSound.setBattleActive(false);
  playWeaponSound.stopAll();
  generation++;
  clearTimeout(cpuTimer);
  clearTimeout(mapBannerTimer);
  clearTimeout(ambientFrame);
  clearTimeout(turnTimer);
  clearTimeout(turnBannerTimer);
  note('turn-banner');
  turnKey = lastClockSync = '';
  clockTurn = aimDirection = undefined;
  localPausedAt = undefined;
  activeCharge = interruptedChargeId = null;
  powReadinessMatch = '';
  powReadiness = [null, null];
  airborneArena = null;
  local = null;
  cancelAnimationFrame(flight);
  viewportOffset = {x: 0, y: 0};
  flight = 0;
  finishTurnPresentation = null;
  $('game').removeAttribute('data-flight');
  table?.close();
  table = state = identity = pending = practice = null;
  lobbyDraft = null;
  clearLobbyRetry();
  lobbyChoiceNotice = '';
  attempt = code = null;
  connected = false;
  lastShot = resultId = '';
  aimSeat = aimMatch = null;
  rememberedAim.fill(null);
  previousShots.fill(null);
  exitPending = false;
  for (const id of ['result-dialog', 'exit-dialog']) if ($(id).open) $(id).close();
  note('connection-status');
  note('notice');
  $('retry').hidden = true;
}

function openTable(options) {
  closeSession();
  attempt = options;
  const run = generation;
  renderLobby();
  table = connectCloudTable({
    prefix: 'arco', endpoint: 'arco', ...options,
    onLeaveStatus(status, message) {
      if (generation !== run) return;
      if (status === 'confirmed') { finishExit(message); return; }
      const dialog = $('exit-dialog');
      const wasPending = exitPending;
      exitPending = true;
      text('exit-title', 'Saindo da partida');
      $('exit-description').hidden = true;
      $('exit-cancel').hidden = status !== 'identity';
      text('exit-cancel', 'Voltar ao menu');
      $('exit-confirm').disabled = status === 'sending';
      text('exit-confirm', 'Tentar novamente');
      if (!dialog.open) dialog.showModal();
      note('exit-status', message);
      if (!wasPending) $('exit-status').focus();
    },
    onIdentity(value) { if (generation === run) identity = value; },
    onRoom(value) { if (generation === run) { code = value; setRoomHash(code); render(); } },
    onState(value) {
      if (generation !== run) return;
      if (value.removed || value.phase === 'closed') {
        clearCloudSession('arco', code);
        closeSession();
        setRoomHash();
        show('menu');
        note('notice', 'A sala foi encerrada.');
        return;
      }
      const before = state;
      const previous = before?.matchId === value.matchId ? before?.arena : undefined;
      const arena = arenaWithEffectiveDamage(value.arena, previous);
      if (arena !== value.arena) value = {...value, arena};
      if (pending) {
        const confirmedKit = pending.type === 'kit' && value.kits?.[value.seat] === pending.kit &&
          (value.powers?.[value.seat] ?? value.kits?.[value.seat]) === pending.power
          && (!value.weapons || value.weapons[value.seat] === pending.weapon)
          && (!value.specializations || (value.specializations[value.seat] ?? null) === (pending.specialization ?? null))
          && (!value.loadout || value.loadoutReady?.[value.seat] === pending.confirmed &&
            value.supportItems?.[value.seat]?.join() === pending.supportItems?.join());
        const awaitingRelease = pending.chargeId && value.chargeId === pending.chargeId;
        if (pending.type === 'kit' ? confirmedKit || value.phase !== 'lobby' : !awaitingRelease && value.revision !== pending.revision ||
            pending.type === 'message' && value.ready?.includes(identity?.id)) {
          if (pending.type === 'kit') {
            clearLobbyRetry();
            lobbyChoiceNotice = '';
          }
          pending = null;
        }
      }
      if (!previous || value.arena?.shot !== previous.shot) $('skill').checked = false;
      if (value.loadoutReady?.[value.seat]) lobbyDraft = null;
      state = value;
      if (value.windJumpNotice && !before?.windJumpNotice) {
        announceSupply(value.windJumpRetry
          ? value.windJumpNotice + ' O tempo extra é só para esse Salto.'
          : value.windJumpNotice, 3200);
        soundInvalidInput();
      }
      if (value.players?.[value.seat] && !value.players[value.seat].left) {
        achievements.award(missionAchievement(value.arena));
      }
      if (value.phase === 'lobby') {
        if (!before) playWeaponSound.event('room-connected');
        else if (value.players.filter(player => !player.left).length > before.players.filter(player => !player.left).length) {
          playWeaponSound.event('room-peer-joined');
        }
        const priorReady = before?.loadoutReady?.[value.seat];
        const nowReady = value.loadoutReady?.[value.seat];
        if (typeof priorReady === 'boolean' && priorReady !== nowReady) {
          if (pending?.type !== 'kit') lobbyChoiceNotice = '';
          playWeaponSound.event(nowReady ? 'loadout-ready' : 'loadout-edit');
        }
      }
      // A pausa cancela o gesto no aparelho. Libere a reserva ao retomar a mesma vez.
      if (interruptedChargeId && connected && !value.pause?.active) {
        const chargeId = interruptedChargeId;
        interruptedChargeId = null;
        if (value.chargeId === chargeId && !pending && !activeCharge) {
          send('cancelCharge', {chargeId, round: value.matchId});
        }
      }
      retryLobbyChoice();
      render(previous);
    },
    onConnection(value) {
      if (generation !== run) return;
      if (value && state && !connected) playWeaponSound.event('room-reconnected');
      connected = value;
      if (!value) {
        if (pending?.type === 'kit' && typeof pending.confirmed === 'boolean') {
          lobbyChoiceFailed('A confirmação foi interrompida. Suas escolhas estão guardadas. Tente novamente ao reconectar.');
        } else pending = null;
      }
      render();
    },
    onStatus(value) { if (generation === run) note('connection-status', connectionStatusText(value, {confirmed: Boolean(state)})); },
    onError(value) {
      if (generation !== run) return;
      if (recoverLobbyChoice(value, run)) return;
      if ($('notice').hidden || $('notice').textContent !== value) playWeaponSound.event('room-error');
      if (pending?.type === 'kit' && typeof pending.confirmed === 'boolean') {
        lobbyChoiceFailed('Não foi possível salvar suas escolhas. Tente novamente.');
      } else pending = null;
      if (activeCharge?.chargeId && state?.chargeId !== activeCharge.chargeId) {
        activeCharge = null;
        cancelCharge();
      }
      if (/sala.*(?:expirou|não encontrada|encerrada)|participação.*(?:não foi encontrada|foi encerrada)/i.test(value)) {
        const invite = code;
        clearCloudSession('arco', invite);
        closeSession();
        setRoomHash();
        openSetup(false, invite, true);
      } else {
        $('retry').hidden = false;
        render();
      }
      note('notice', value);
    },
    onRecovered() { if (generation === run) { note('notice'); $('retry').hidden = true; } },
  });
}

function clearCodeError() {
  note('join-code-error');
  $('join-code').removeAttribute('aria-invalid');
}
$('join-code').addEventListener('input', clearCodeError);
let lastInvalidSound = -Infinity;
function soundInvalidInput() {
  const now = performance.now();
  if (now - lastInvalidSound < 150) return;
  lastInvalidSound = now;
  playWeaponSound.event('invalid-input');
}
$('room-form').addEventListener('invalid', soundInvalidInput, true);

function focusSetupField(id) {
  const input = $(id);
  $('room-form').dispatchEvent(new CustomEvent('arco:show-field', {detail: input}));
  input.focus();
}

function openSetup(create, invite = '', editInvite = false) {
  note('notice');
  clearCodeError();
  $('name-wrap').hidden = false;
  $('name').required = true;
  $('setup-opponent-wrap').hidden = true;
  $('setup-mode-wrap').hidden = !create;
  syncSetupMode();
  $('difficulty-wrap').hidden = true;
  text('setup-kit-title', 'Sua escolha');
  $('code-field').hidden = create || (Boolean(invite) && !editInvite);
  $('join-code').required = !create;
  $('join-code').value = invite;
  $('setup-kit-wrap').hidden = !create;
  $('setup-settings').hidden = !create;
  $('setup-settings').open = false;
  text('setup-title', create ? 'Partida online' : 'Entrar na sala');
  text('room-submit', create ? 'Criar sala' : 'Entrar na sala');
  $('room-form').onsubmit = event => {
    event.preventDefault();
    const roomCode = $('join-code').value.trim().toLowerCase();
    if (!create && !validCode(roomCode)) {
      soundInvalidInput();
      note('join-code-error', 'Confira o código. Ele começa com arco-.');
      $('join-code').setAttribute('aria-invalid', 'true');
      if (!$('code-field').hidden) focusSetupField('join-code');
      return;
    }
    const name = $('name').value.trim();
    if (!name) { soundInvalidInput(); focusSetupField('name'); return; }
    try { localStorage.setItem('prisma_player_name', name); } catch {}
    openTable({create, roomCode, name,
      config: create ? {loadout: true, kit: $('setup-kit').value, power: $('setup-power').value,
        weapon: $('setup-weapon').value, ...resolveMatchSettings(), mode: $('setup-mode').value, mission: $('setup-mission').value,
        friendlyFire: $('setup-friendly-fire').checked, itemCombos: $('setup-item-combos').checked} : undefined,
      saved: create ? null : readCloudSession('arco', roomCode)});
  };
  show('setup');
}

function finishExit(message = '') {
  closeSession();
  setRoomHash();
  show('menu');
  note('notice', message);
}

function exit() {
  if (exitPending) { table?.reconnect(); return; }
  table?.leave();
  if (!state) finishExit();
}

function resetPractice(resetAim = false) {
  resetTacticalCamera();
  hideCombatCue();
  clearTimeout(staticFeedbackTimer);
  staticFeedback = null;
  clearTimeout(staticRepairTimer);
  staticRepair = null;
  cancelAnimationFrame(flight);
  flight = 0;
  $('game').removeAttribute('data-flight');
  airborneArena = null;
  lastShot = '';
  aimMatch = null;
  resetPerformance('practice');
  if (resetAim) rememberedAim.fill(null);
  syncPowerMode();
  const map = $('practice-map').value;
  const classicAim = $('practice-classic-aim').checked;
  practice = $('practice-mode').value === 'precision' ? newPrecisionArena(map, classicAim)
    : newArena([$('practice-kit').value, 'casca'], 0, FREE_PRACTICE_BREEZE,
      [$('practice-power').value, 'casca'], map, [$('practice-weapon').value, 'tijolo'],
      undefined, undefined, {classicAim});
  $('skill').checked = false;
  render();
}

function openLocalSetup(computer) {
  note('notice');
  $('name-wrap').hidden = $('code-field').hidden = true;
  $('name').required = $('join-code').required = false;
  $('setup-kit-wrap').hidden = false;
  $('setup-settings').hidden = false;
  $('setup-settings').open = false;
  $('setup-mode-wrap').hidden = true;
  syncSetupMode();
  $('setup-opponent-wrap').hidden = computer;
  $('difficulty-wrap').hidden = !computer;
  text('setup-title', computer ? 'Contra o computador' : '2 jogadores');
  text('setup-kit-title', computer ? 'Sua escolha' : 'Jogador 1');
  text('setup-opponent-title', computer ? 'Computador' : 'Jogador 2');
  text('room-submit', 'Jogar');
  $('room-form').onsubmit = event => {
    event.preventDefault();
    startConfiguredMatch(computer, $('difficulty').value);
    enterArenaFullscreen();
  };
  show('setup');
}

function saveQuickChoice(choices) {
  quickChoice = choices;
  try {
    localStorage.setItem('arco_quick_choice', JSON.stringify(choices));
  } catch {}
}

function randomKey(options, previous) {
  const keys = Object.keys(options).filter(key => key !== previous);
  return keys[Math.floor(Math.random() * keys.length)];
}

function drawQuickMatch() {
  const draw = {
    map: randomKey(MAPS, previousQuickDraw.map),
    kit: randomKey(KITS, previousQuickDraw.kit),
    weapon: randomKey(WEAPONS, previousQuickDraw.weapon),
    power: randomKey(POWERS, previousQuickDraw.power),
    opponentKit: randomKey(KITS, previousQuickDraw.opponentKit),
    opponentWeapon: randomKey(WEAPONS, previousQuickDraw.opponentWeapon),
    opponentPower: randomKey(POWERS, previousQuickDraw.opponentPower),
  };
  previousQuickDraw = draw;
  try { localStorage.setItem('arco_quick_draw', JSON.stringify(draw)); } catch {}
  return {...draw, rule: 'padrao'};
}

function startConfiguredMatch(computer, difficulty, quick = false) {
  const chosen = quick ? drawQuickMatch() : {kit: $('setup-kit').value, power: $('setup-power').value, weapon: $('setup-weapon').value,
    ...resolveMatchSettings()};
  if (computer && !quick) saveQuickChoice({kit: chosen.kit, power: chosen.power, weapon: chosen.weapon, map: chosen.map});
  closeSession();
  setRoomHash();
  local = {
    computer, difficulty, quick, first: 0,
    names: computer ? ['Você', 'Computador'] : ['Jogador 1', 'Jogador 2'],
    kits: [chosen.kit, chosen.opponentKit ?? (computer ? randomKey(KITS) : $('opponent-kit').value)],
    powers: [chosen.power, chosen.opponentPower ?? (computer ? randomKey(POWERS) : $('opponent-power').value)],
    weapons: [chosen.weapon, chosen.opponentWeapon ?? (computer ? randomKey(WEAPONS) : $('opponent-weapon').value)],
    map: chosen.map, rule: chosen.rule, classicAim: chosen.classicAim,
  };
  startLocal();
}

function startLocal(replay = false) {
  hideCombatCue();
  cancelAnimationFrame(flight);
  clearTimeout(cpuTimer);
  flight = 0;
  $('game').removeAttribute('data-flight');
  airborneArena = null;
  rememberedAim.fill(null);
  syncPowerMode();
  if (replay) local.first = local.computer ? 0 : 1 - local.first;
  local.id = crypto.randomUUID();
  resetPerformance(local.id);
  local.arena = newArena(local.kits, local.first, undefined, local.powers, local.map, local.weapons, local.rule, undefined, {classicAim: local.classicAim});
  if (local.computer && local.difficulty === 'easy') local.arena.practiceAssist = true;
  render();
  scheduleComputer();
}

function scheduleComputer() {
  clearTimeout(cpuTimer);
  if (!local?.computer || local.arena.turn !== 1 || local.arena.outcome !== null ||
    flight || clockFrame().paused || Date.now() < localUnlockAt) return;
  const match = local.id;
  const expectedArena = local.arena;
  const wait = usesEasyPacing() ? easyTurnPacing(expectedArena.last).computerWait : reduced.matches ? 800 : 1800;
  cpuTimer = setTimeout(() => {
    if (local?.id !== match || local.arena !== expectedArena) return;
    const clock = clockFrame();
    if (clock.paused || clock.preparing) return;
    if (clock.expired) {
      advanceLocalTurn('timeout');
      return;
    }
    const previous = local.arena;
    local.arena = fire(previous, chooseComputerShot(previous, Math.random, local.difficulty));
    render(previous);
  }, wait);
}

$('pass-turn').onclick = () => {
  if ($('pass-turn').disabled || $('shot-form').inert || $('exit-dialog').open) return;
  const arena = local?.arena || state?.arena;
  if (!arena || activeCharge) return;
  const clock = clockFrame();
  if (clock.paused || clock.preparing || clock.retry || !clock.seconds) return;
  cancelCharge();
  if (local) advanceLocalTurn('pass');
  else send('pass', {round: state.matchId});
};

function updateLobbyChoice() {
  const kit = $('lobby-kit').value;
  if (!kit) return;
  const weapon = $('lobby-weapon').value;
  const menu = $('lobby-specialization');
  const specialization = showLobbySpecializations(weapon, menu.dataset.weapon === weapon ? menu.value : null);
  const choices = {kit, power: $('lobby-power').value || kit, weapon, specialization};
  if (state?.loadout && lobbyDraft) {
    Object.assign(lobbyDraft, choices);
    lobbyChoiceNotice = '';
  } else send('kit', choices);
}

for (const item of SUPPORT_ITEMS) {
  const label = document.createElement('label');
  const input = document.createElement('input');
  input.type = 'checkbox';
  input.value = item.id;
  const caption = document.createElement('span');
  const name = document.createElement('strong');
  name.textContent = item.name;
  const detail = document.createElement('small');
  detail.textContent = item.detail + (item.delay ? ' +' + item.delay + ' na Linha do Tempo.' : item.turn > 1 ? ' Turno ' + item.turn + '.' : '');
  caption.append(name, detail);
  label.append(input, powerIcon(rangedSupport(item.id)?.icon ?? (item.bonus ? 'dano' : item.id),
    item.bonus ? item.icon : item.id === 'reparo' ? '+15' : item.id === 'reparoAliado' ? '+20' : ''), caption);
  $('lobby-items').append(label);
  input.onchange = () => {
    if (!lobbyDraft || pending) return;
    playWeaponSound.event('ui-select');
    lobbyDraft.supportItems = Array.from($('lobby-items').querySelectorAll('input:checked'), entry => entry.value);
    lobbyChoiceNotice = '';
    renderLobby();
  };
}
$('lobby-confirm').onclick = () => {
  if (!state?.loadout || pending || !connected) return;
  if (state.loadoutReady[state.seat]) {
    const seat = state.seat;
    send('kit', {kit: state.kits[seat], power: state.powers[seat], weapon: state.weapons[seat],
      specialization: state.specializations?.[seat] ?? null,
      supportItems: state.supportItems[seat], confirmed: false});
  } else if (lobbyDraft?.supportItems?.length === 3) {
    send('kit', {...lobbyDraft, confirmed: true});
  }
};

$('quick-play').onclick = () => { startConfiguredMatch(true, 'easy', true); enterArenaFullscreen(); };
$('computer-menu').onclick = () => openLocalSetup(true);
$('local-menu').onclick = () => openLocalSetup(false);
$('create-menu').onclick = () => openSetup(true);
$('join-menu').onclick = () => openSetup(false);
function startPractice() {
  closeSession();
  setRoomHash();
  practiceSnapshot = null;
  resetPractice();
  enterArenaFullscreen();
}
$('practice').onclick = startPractice;
const hudPreferencesDialog = $('hud-preferences');
$('hud-practice').addEventListener('click', () => {
  if (activeScreen === 'game' && practice && (flight || activeCharge)) return;
  hudPreferencesDialog.close('preview');
  if (activeScreen !== 'game' || !practice) {
    $('practice-mode').value = 'free';
    startPractice();
  } else if (practice.precision) {
    $('practice-mode').value = 'free';
    practiceSnapshot = null;
    resetPractice();
  }
  if ($('arena-fullscreen-prompt').hidden) $('angle-down').focus({preventScroll: true});
});
const practiceConfigDialog = $('practice-config-dialog');
$('practice-config-open').onclick = () => practiceConfigDialog.showModal();
$('practice-config-close').onclick = () => practiceConfigDialog.close();
practiceConfigDialog.addEventListener('close', () => $('practice-config-open').focus());
$('practice-mode').onchange = $('practice-kit').onchange = $('practice-power').onchange = $('practice-map').onchange =
  $('practice-weapon').onchange = () => {
    playWeaponSound.event('ui-select');
    practiceSnapshot = null;
    resetPractice();
  };
for (const id of ['practice-mode', 'practice-kit', 'practice-power', 'practice-map', 'practice-weapon']) {
  $(id).setAttribute('aria-describedby', 'practice-settings-help');
  $(id).title = $('practice-settings-help').textContent;
}
$('practice-classic-aim').onchange = () => {
  if (!practice) return;
  practice.classicAim = $('practice-classic-aim').checked;
  if (practiceSnapshot?.arena) practiceSnapshot.arena.classicAim = practice.classicAim;
  refreshAimGuides(practice);
};
$('reset').onclick = () => { practiceSnapshot = null; resetPractice(true); };
$('repeat-shot').onclick = () => {
  if (!practice || !practiceSnapshot || flight || activeCharge || $('shot-form').inert) return;
  const {arena, command: {angle, power}} = practiceSnapshot;
  rememberedAim[0] = {angle, power};
  if (arena) {
    practice = fireFreePracticeShot(practiceSnapshot);
    renderGame(practice, arena, {repeatPractice: true});
    return;
  }
  adjBox.checked = true;
  syncPowerMode();
  $('angle').value = String(angle);
  $('power').value = String(adjBox.checked ? power : 0);
  showAim();
  if (practice.precision) text('precision-attempt', 'Mira restaurada · ' + angle + '° · ' + power + '%');
};
$('lobby-kit').onchange = updateLobbyChoice;
$('lobby-power').onchange = updateLobbyChoice;
$('lobby-weapon').onchange = updateLobbyChoice;
$('lobby-specialization').onchange = updateLobbyChoice;
$('start').onclick = () => { send('start'); enterArenaFullscreen(); };
$('leave-lobby').onclick = $('result-back').onclick = $('exit-confirm').onclick = exit;
const arenaMain = $('game').closest('main');
const fullscreenPrompt = $('arena-fullscreen-prompt');
const enterFullscreenButton = $('arena-enter-fullscreen');
const menuFullscreenButton = $('arco-menu-fullscreen');
const canRequestFullscreen = () => document.fullscreenEnabled && Boolean(arenaMain.requestFullscreen);
const inArcoFullscreen = () => document.fullscreenElement === arenaMain || document.fullscreenElement === document.documentElement;
function syncFullscreen() {
  const entered = inArcoFullscreen();
  const inGame = activeScreen === 'game';
  // Once portrait has unlocked the arena, rotation must not put a prompt over the live turn.
  playedInPortrait = inGame && (playedInPortrait || portraitArena.matches);
  const needsFullscreen = inGame && !playedInPortrait && canRequestFullscreen() && !entered && !fullscreenUnavailable;
  fullscreenPrompt.hidden = !needsFullscreen;
  enterFullscreenButton.disabled = fullscreenPending;
  if (menuFullscreenButton) {
    menuFullscreenButton.hidden = !canRequestFullscreen();
    menuFullscreenButton.setAttribute('aria-pressed', String(entered));
    menuFullscreenButton.setAttribute('aria-label', 'Tela cheia');
    menuFullscreenButton.title = entered ? 'Sair da tela cheia' : 'Entrar em tela cheia';
  }
  $('shot-form').inert = needsFullscreen;
  if (needsFullscreen && !fullscreenPending && fullscreenPrompt.getClientRects().length) enterFullscreenButton.focus();
}
function refreshAfterFullscreen() {
  if (activeScreen !== 'game') return;
  render();
  scheduleComputer();
}
portraitArena.addEventListener('change', () => {
  if (activeScreen !== 'game') return;
  // The held pointers use bounds from before the controls moved.
  cancelCharge();
  resetStick();
  endMapDrag();
  const wasBlocked = !fullscreenPrompt.hidden;
  syncFullscreen();
  if (wasBlocked && fullscreenPrompt.hidden) refreshAfterFullscreen();
});
async function enterArenaFullscreen() {
  if (!canRequestFullscreen() || fullscreenUnavailable || fullscreenPending || inArcoFullscreen()) return;
  fullscreenPending = true;
  syncFullscreen();
  try {
    await arenaMain.requestFullscreen();
    if (activeScreen === 'menu') await document.exitFullscreen();
    else fullscreenSession = true;
  } catch {
    if (navigator.userActivation?.isActive || activeScreen !== 'menu') fullscreenUnavailable = true;
  } finally {
    fullscreenPending = false;
    syncFullscreen();
    // Some browsers reject fullscreen without dispatching fullscreenchange. Refresh
    // the shared fire controls after either outcome so local turns don't stay disabled.
    refreshAfterFullscreen();
  }
}
enterFullscreenButton.onclick = enterArenaFullscreen;
if (menuFullscreenButton) {
  menuFullscreenButton.onclick = async () => {
    if (fullscreenPending) return;
    fullscreenPending = true;
    try {
      if (inArcoFullscreen()) await document.exitFullscreen();
      else await document.documentElement.requestFullscreen();
    } catch {
      // A abertura ocupa a janela mesmo sem permissão para tela cheia.
    } finally {
      fullscreenPending = false;
      syncFullscreen();
    }
  };
}
syncFullscreen();
document.addEventListener('fullscreenchange', () => {
  cancelCharge();
  syncFullscreen();
  refreshAfterFullscreen();
});
document.addEventListener('visibilitychange', () => {
  if (!local || activeScreen !== 'game') return;
  render();
  scheduleComputer();
});
$('leave-game').onclick = () => {
  cancelCharge();
  if (practice) { exit(); return; }
  clearTimeout(cpuTimer);
  text('exit-title', 'Sair da partida?');
  $('exit-description').hidden = false;
  $('exit-cancel').hidden = false;
  text('exit-cancel', 'Continuar jogando');
  $('exit-confirm').disabled = false;
  text('exit-confirm', 'Sair da partida');
  note('exit-status');
  let consequence = 'O duelo neste aparelho será encerrado.';
  if (!local) {
    const arena = state?.arena;
    if (!arena || arena.outcome !== null) {
      consequence = 'Você vai sair da sala.';
    } else if (!arena.mission && arena.fighters.length === 2) {
      consequence = 'A partida será encerrada para os dois jogadores.';
    } else {
      const remaining = arena.fighters.flatMap((fighter, seat) => seat !== state.seat && fighter.hp > 0 ? [seat] : []);
      if (arena.mission) {
        consequence = remaining.length ? 'Seus aliados que ainda estão em jogo podem continuar a missão.'
          : 'A missão será encerrada.';
      } else {
        const mayContinue = remaining.length > 1 && (arena.mode !== 'duplas' ||
          remaining.some(seat => teamForSeat(seat) !== teamForSeat(remaining[0])));
        consequence = mayContinue ? 'Os outros jogadores podem continuar sem você.'
          : 'A partida será encerrada com a sua saída.';
      }
    }
  }
  text('exit-description', consequence);
  $('exit-dialog').showModal();
};
$('exit-dialog').addEventListener('close', () => { if (local) { render(); scheduleComputer(); } });
$('exit-dialog').addEventListener('cancel', event => { if (exitPending) event.preventDefault(); });
$('exit-cancel').onclick = () => {
  if (exitPending) finishExit('Saída pendente. Use a identificação original para concluir pelo convite.');
  else $('exit-dialog').close();
};
function rematchParticipants() {
  return state.mode === 'coop' ? state.players.filter(player => !player.left) : state.players;
}

$('rematch').onclick = () => {
  if (local?.quick) { startConfiguredMatch(true, 'easy', true); return; }
  if (local) { startLocal(true); return; }
  if (rematchParticipants().every(player => state.ready.includes(player.id))) send('rematch');
  else send('message', {message: {type: 'prisma-rematch-ready', round: state.matchId}});
};
$('copy-code').onclick = () => window.PrismaCopy(code, {success: 'Código copiado!'});
$('copy-link').onclick = () => window.PrismaCopy(inviteUrl());
$('share-link').onclick = () => window.PrismaInvite.share({url: inviteUrl(), title: 'Arco · Prisma',
  text: 'Vamos jogar Arco?', copy: () => window.PrismaCopy(inviteUrl())});
$('retry').onclick = () => { if (state) table?.reconnect(); else if (attempt) openTable(attempt); };
for (const button of document.querySelectorAll('.back-menu')) button.onclick = exit;
const helpDialog = $('help-dialog');
const resetHelpPages = wireHelpPages(helpDialog);
let helpOpener;
for (const button of document.querySelectorAll('.how-to')) button.onclick = () => {
  helpOpener = button;
  resetHelpPages();
  helpDialog.showModal();
  helpDialog.scrollTop = 0;
};
helpDialog.addEventListener('close', () => { if (activeScreen !== 'game') helpOpener?.focus(); });
$('close-help').onclick = () => helpDialog.close();
$('help-practice').onclick = () => { helpDialog.close(); startPractice(); };
$('angle').oninput = () => {
  const {angle, power} = shotOptions();
  rememberedAim[aimSeat] = {angle, power: adjBox.checked ? power : (rememberedAim[aimSeat] || defaults).power};
  playWeaponSound.playAngleTick(angle, audioPosition(aimSeat));
  text('angle-value', angle + '°');
  $('angle-needle').style.transform = 'rotate(' + -angle + 'deg)';
  queueAimRefresh();
};
$('power').oninput = () => {
  const options = shotOptions();
  rememberedAim[aimSeat] = {angle: options.angle, power: options.power};
  refreshPowerPreview(options.power);
};
function stepBy(delta) {
  if (practice?.precision || activeCharge || !canUseBattleInput()) return;
  const layer = actorLayers[aimSeat];
  const {x, y} = layer;
  movement += delta;
  showAim();
  if (!Number.isFinite(x) || x === layer.x || layer.node.hidden) return;
  const impulse = $('shot-form').hasAttribute('data-impulse');
  playWeaponSound.event(impulse ? 'movement-impulse' : 'movement', {position: audioPosition(aimSeat)});
  if (reduced.matches) return;
  layer.step = {start: performance.now(), direction: Math.sign(delta),
    impulse,
    dx: (x - layer.x) / layer.size, dy: Math.max(-9, Math.min(9, (y - layer.y) / layer.size))};
  paintActor(layer, layer.step.start);
  scheduleAmbient();
}
$('aim-direction').onclick = () => {
  if (activeCharge) return;
  aimDirection = -shotDirection(visibleArena(), aimDirection);
  showAim();
};
$('move-left').onclick = () => stepBy(-6);
$('move-right').onclick = () => stepBy(6);
const moveStick = $('move-stick');
let stick = null;
const stickDeadZone = 12;
const stickReleaseZone = 8;
function resetStick() {
  if (stick) cancelAnimationFrame(stick.frame);
  const pointer = stick?.id;
  stick = null;
  if (pointer != null && moveStick.hasPointerCapture(pointer)) moveStick.releasePointerCapture(pointer);
  moveStick.style.removeProperty('--stick-x');
  moveStick.style.removeProperty('--stick-y');
  moveStick.removeAttribute('data-dragging');
}
function applyStick(now) {
  if (!stick || activeScreen !== 'game' || moveStick.hidden || $('shot-form').inert ||
      $('exit-dialog').open || $('help-dialog').open || $('result-dialog').open ||
      practiceConfigDialog.open || hudPreferencesDialog.open || tacticalMap.open || document.hidden) {
    resetStick();
    return;
  }
  stick.frame = requestAnimationFrame(applyStick);
  if (now < stick.nextStep) return;
  if (stick.axis === 'x') {
    if (battleHud.hidden || $('fire').disabled) return;
    if (Math.abs(stick.dx) < stickReleaseZone) return;
    stick.nextStep = now + 115;
    const button = $(stick.dx > 0 ? 'move-right' : 'move-left');
    if (!button.disabled) button.click();
    return;
  }
  if (stick.axis !== 'y' || Math.abs(stick.dy) < stickReleaseZone) return;
  const arena = practice || local?.arena || state?.arena;
  const box = canvas.getBoundingClientRect();
  if (!arena || !box.height) return;
  stick.nextStep = now + 34;
  beginManualCamera(arena);
  const before = visibleArena();
  const dy = Math.sign(stick.dy) * Math.min(4.5, (Math.abs(stick.dy) - stickReleaseZone) / 5 + 1);
  viewportOffset.y += dy;
  const after = visibleArena();
  viewportOffset.y += after.y - before.y - dy;
  if (after.y !== before.y) paintAim(arena);
}
moveStick.addEventListener('pointerdown', event => {
  if (event.button !== 0 || stick || $('shot-form').inert || tacticalMap.open) return;
  moveStick.setPointerCapture(event.pointerId);
  moveStick.setAttribute('data-dragging', '');
  stick = {id: event.pointerId, x: event.clientX, y: event.clientY, dx: 0, dy: 0, axis: null, frame: 0, nextStep: 0};
});
moveStick.addEventListener('pointermove', event => {
  if (stick?.id !== event.pointerId) return;
  stick.dx = event.clientX - stick.x;
  stick.dy = event.clientY - stick.y;
  if (!stick.axis) {
    const x = Math.abs(stick.dx), y = Math.abs(stick.dy);
    const canMove = !battleHud.hidden && !practice?.precision;
    if (canMove && x >= stickDeadZone && x > y * 1.25) stick.axis = 'x';
    else if (y >= stickDeadZone && (!canMove || y > x * 1.25)) stick.axis = 'y';
    if (stick.axis) applyStick(performance.now());
    if (!stick || !stick.axis) return;
  }
  const knob = value => Math.max(-17, Math.min(17, value));
  moveStick.style.setProperty('--stick-x', (stick.axis === 'x' ? knob(stick.dx) : 0) + 'px');
  moveStick.style.setProperty('--stick-y', (stick.axis === 'y' ? knob(stick.dy) : 0) + 'px');
});
for (const event of ['pointerup', 'pointercancel', 'lostpointercapture']) {
  moveStick.addEventListener(event, input => { if (stick?.id === input.pointerId) resetStick(); });
}
moveStick.addEventListener('keydown', event => {
  if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
  if (!canUseBattleInput() || !isBattleKeyEvent(event)) return;
  event.preventDefault();
  event.stopPropagation();
  const button = $(event.key === 'ArrowLeft' ? 'move-left' : 'move-right');
  if (!button.disabled) button.click();
});
window.addEventListener('blur', resetStick);
function battleDialogOpen() {
  return tacticalMap.open || document.querySelector('dialog[open]');
}

function canUseBattleInput() {
  const fire = $('fire');
  return activeScreen === 'game' && !$('shot-form').inert && !fire.disabled && fire.getClientRects().length > 0 &&
    !battleDialogOpen();
}

const cancelCharge = wireBattleControls({
  form: $('shot-form'), fire: $('fire'), angle: $('angle'), power: $('power'), powerFill: $('power-fill'),
  moveLeft: $('move-left'), moveRight: $('move-right'), angleDown: $('angle-down'), angleUp: $('angle-up'),
  canPlay: canUseBattleInput,
  onChargeStart: () => {
    if (!startCharge()) return false;
    arenaPerformance.beginActivity();
    return true;
  },
  onChargeCancel: discardCharge, onChargeFrame: sampleArenaFrame,
  isAdjustable: () => Boolean($('adjustable-power')?.checked),
  refresh: refreshPowerPreview
});
const adjBox = $('adjustable-power');
function refreshPowerPreview(power) {
  showPower(power);
  $('use-last-aim').disabled = $('fire').disabled || Boolean(flight || activeCharge || $('shot-form').hasAttribute('data-charging'));
  const arena = practice || local?.arena || state?.arena;
  tacticalMap.setDisabled(Boolean(flight || $('shot-form').hasAttribute('data-charging') || arena?.outcome != null));
  if ($('shot-form').hasAttribute('data-charging')) playWeaponSound.chargeProgress(power);
  if (!flight) queueAimRefresh();
}
function syncPowerMode() {
  cancelCharge();
  const manual = adjBox.checked;
  const input = $('power');
  $('shot-form').toggleAttribute('data-adjustable', manual);
  input.hidden = !manual;
  input.min = manual ? manualPowerMin : 0;
  input.value = manual ? (rememberedAim[aimSeat] || defaults).power : 0;
  text('fire-help', manual ? 'Defina a força' : 'Segure e solte');
}
syncPowerMode();
adjBox.onchange = () => {
  syncPowerMode();
  playWeaponSound.event('manual-toggle', {active: adjBox.checked, position: audioPosition()});
  showAim();
};
$('use-last-aim').onclick = () => {
  const arena = practice || local?.arena || state?.arena;
  const previous = previousShots[aimSeat];
  if (!arena || arena.turn !== aimSeat || !previous || $('fire').disabled || $('shot-form').inert ||
      flight || activeCharge || $('shot-form').hasAttribute('data-charging')) return;
  const {angle, power} = previous;
  const points = previous.projectiles?.[0]?.points ?? previous.points;
  const recorded = previous.facing ?? (points?.length > 1 ? Math.sign(points[1][0] - points[0][0]) : 0);
  aimDirection = shotDirection(arena, recorded);
  rememberedAim[aimSeat] = {angle, power};
  $('angle').value = angle;
  // A força restaurada fica disponível para conferência antes de disparar.
  adjBox.checked = true;
  syncPowerMode();
  showAim();
  announceSupply('Última mira aplicada · Força manual');
};
$('shot-form').onsubmit = event => {
  event.preventDefault();
  if (!canUseBattleInput()) return;
  const arena = practice || local?.arena || state?.arena;
  if (!arena) return;
  const manual = adjBox.checked;
  const releasing = 'releasing' in $('shot-form').dataset;
  const charge = releasing && activeCharge?.key === turnKey ? activeCharge : null;
  if ((activeCharge && !charge) || (manual && releasing)) return;
  if (!practice) {
    const clock = clockFrame();
    // Preserve a soltura de uma carga enviada cuja confirmação ainda está a caminho.
    const awaitingReservation = !local && charge?.chargeId && !state.chargeId && !clock.retry;
    const tooLate = (clock.timed && !clock.seconds && !charge) ||
      (!local && clock.expired && !awaitingReservation);
    if (clock.paused || clock.preparing || tooLate) {
      if (charge) discardCharge();
      return;
    }
  }
  if (!manual && !charge) {
    announceSupply('Segure Espaço e solte, ou ative Manual para disparar diretamente.', 3200);
    soundInvalidInput();
    return;
  }
  const shot = shotOptions();
  if (!manual) shot.power = Math.max(manualPowerMin, shot.power);
  const invalidJump = shotSupportItems(shot).includes('saltoVento') && !windJumpLanding(arena, aim(arena, shot));
  if (invalidJump && !charge?.chargeId) {
    discardCharge();
    announceSupply(WIND_JUMP_INVALID, 3200);
    soundInvalidInput();
    showAim();
    return;
  }
  supportComboNotice = '';
  playWeaponSound.chargeEnd(releasing);
  if (releasing && Number($('power').value) >= 100) haptics.pulse('charge');
  setMobilePowers(false);
  activeCharge = null;
  rememberedAim[aimSeat] = {angle: shot.angle, power: shot.power};
  if (local) {
    const previous = local.arena;
    local.arena = fire(previous, shot);
    render(previous);
    scheduleComputer();
    return;
  }
  if (!practice) {
    if (charge?.chargeId) shot.chargeId = charge.chargeId;
    send('fire', {...shot, round: state.matchId});
    return;
  }
  const previous = practice;
  practiceSnapshot = practice.precision ? {arena: null, command: shot} : captureFreePracticeShot(practice, shot);
  practice = practice.precision ? shootPrecision(practice, shot) : fireFreePracticeShot(practiceSnapshot);
  if (practice.precision) recordPrecisionBest(practice);
  renderGame(practice, previous);
};
new MutationObserver(() => { if (activeScreen === 'game' && !flight) render(); })
  .observe(document.documentElement, {attributes: true, attributeFilter: ['data-theme']});
canvas.addEventListener('pointerdown', event => {
  if (event.button !== 0 || !event.isPrimary || flight) return;
  mapDrag = {id: event.pointerId, x: event.clientX, y: event.clientY, dx: 0, dy: 0, frame: 0};
  canvas.setPointerCapture(event.pointerId);
  canvas.setAttribute('data-dragging', '');
});
function panMap() {
  mapDrag.frame = 0;
  const box = canvas.getBoundingClientRect();
  if (!box.width || !box.height) return;
  const arena = practice || local?.arena || state?.arena;
  if (!arena) return;
  beginManualCamera(arena);
  const before = visibleArena();
  const dx = mapDrag.dx * WIDTH / (box.width * before.scaleX);
  const dy = mapDrag.dy * HEIGHT / (box.height * before.scaleY);
  mapDrag.dx = mapDrag.dy = 0;
  viewportOffset.x += dx;
  viewportOffset.y += dy;
  const after = visibleArena();
  // Discard movement beyond the map edge so dragging back responds immediately.
  viewportOffset.x += after.x - before.x - dx;
  viewportOffset.y += after.y - before.y - dy;
  if (arena && !flight && (after.x !== before.x || after.y !== before.y)) paintAim(arena);
}
canvas.addEventListener('pointermove', event => {
  if (mapDrag?.id !== event.pointerId) return;
  mapDrag.dx += mapDrag.x - event.clientX;
  mapDrag.dy += mapDrag.y - event.clientY;
  mapDrag.x = event.clientX;
  mapDrag.y = event.clientY;
  if (!mapDrag.frame) mapDrag.frame = requestAnimationFrame(panMap);
});
function endMapDrag() {
  if (mapDrag?.frame) cancelAnimationFrame(mapDrag.frame);
  mapDrag = null;
  canvas.removeAttribute('data-dragging');
}
for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
  canvas.addEventListener(type, event => {
    if (mapDrag?.id !== event.pointerId) return;
    if (type === 'pointerup' && mapDrag.frame) {
      cancelAnimationFrame(mapDrag.frame);
      panMap();
    }
    endMapDrag();
  });
}
new ResizeObserver(() => {
  const arena = practice || local?.arena || state?.arena;
  if (activeScreen === 'game' && arena && !flight) paintAim(arena);
}).observe(canvas);
try { $('name').value = localStorage.getItem('prisma_player_name') || ''; } catch {}

function openLocationInvite() {
  const hash = location.hash.slice(1).toLowerCase();
  const last = hash ? null : readCloudSession('arco');
  const invite = hash || (last?.leaveIntent ? last.code : '');
  if (table || !validCode(invite)) return;
  const saved = last || readCloudSession('arco', invite);
  if (!hash) setRoomHash(invite);
  if (saved) openTable({name: saved.name, roomCode: invite, create: false, saved});
  else openSetup(false, invite);
}

function syncMenuResume() {
  const resume = $('arco-menu-resume');
  if (!resume) return;
  if (activeScreen !== 'menu') {
    disposeMenuResume?.();
    disposeMenuResume = null;
    resume.hidden = true;
    return;
  }
  disposeMenuResume ??= mountRoomResume(resume, {game: 'arco', navigate(url) {
    if (activeScreen !== 'menu' || table) return;
    setRoomHash(new URL(url, location.origin).hash.slice(1));
    openLocationInvite();
  }});
}
function refreshArt() { if (activeScreen === 'game' && !flight) render(); }
loadCharacters(refreshArt);
loadWeaponArt(refreshArt);
function ruleName(rule) {
  return Array.from($('setup-rule').options).find(option => option.value === rule)?.textContent || 'Duelo padrão';
}

function resolveMatchSettings() {
  const rule = $('setup-rule').value;
  const choices = rule === 'demolicao' ? demolitionMaps : Object.keys(MAPS);
  const selected = $('setup-map').value;
  return {rule, classicAim: $('setup-classic-aim').checked, map: choices.includes(selected) ? selected : choices[Math.floor(Math.random() * choices.length)]};
}

function syncSetupMode() {
  const online = !$('setup-mode-wrap').hidden;
  const coop = online && $('setup-mode').value === 'coop';
  $('setup-mission-wrap').hidden = !coop;
  $('setup-map-wrap').hidden = coop;
  const demolition = $('setup-rule').querySelector('[value=demolicao]');
  demolition.disabled = coop;
  if (coop && $('setup-rule').value === 'demolicao') $('setup-rule').value = 'padrao';
  $('setup-friendly-fire-wrap').hidden = !online || $('setup-mode').value !== 'duplas';
  $('setup-item-combos-wrap').hidden = !online || !['duplas', 'coop'].includes($('setup-mode').value);
  updateMapPreview();
}

function updateMapPreview() {
  const map = $('setup-map'), rule = $('setup-rule').value;
  const mission = !$('setup-mission-wrap').hidden ? MISSIONS[$('setup-mission').value] : null;
  text('setup-mission-objective', mission?.objective || '');
  const demolition = rule === 'demolicao';
  for (const option of map.options) {
    option.disabled = demolition && option.value !== 'random' && !demolitionMaps.includes(option.value);
  }
  if (map.selectedOptions[0]?.disabled) map.value = 'ilhas';
  text('setup-rule-detail', ruleDetails[rule]);
  text('setup-settings-summary', `${mission?.name || MAPS[map.value]?.name || 'Mapa aleatório'} · ${ruleName(rule)}` +
    ($('setup-classic-aim').checked ? ' · Mira clássica' : ''));
  if (!mission && !$('setup-settings').hidden && $('setup-settings').open) {
    previewMap($('map-preview'), demolition && map.value === 'random' ? 'ilhas' : map.value);
  }
}
$('setup-mode').addEventListener('change', syncSetupMode);
$('setup-mission').addEventListener('change', updateMapPreview);
$('setup-classic-aim').addEventListener('change', updateMapPreview);
$('setup-map').addEventListener('change', updateMapPreview);
$('setup-rule').addEventListener('change', updateMapPreview);
for (const id of ['setup-map', 'setup-rule', 'difficulty']) {
  $(id).dataset.audioCue = 'silent';
  $(id).addEventListener('change', () => playWeaponSound.event('ui-select'));
}
$('setup-settings').addEventListener('toggle', updateMapPreview);
loadLandscape(map => {
  if (activeScreen === 'setup' && (!map || $('setup-map').value === map || $('setup-map').value === 'random')) updateMapPreview();
  if (!map || (practice || local?.arena || state?.arena)?.map === map) refreshArt();
});

const CARD_ICONS = {
  brisa: '🌬️', duna: '🏜️', casca: '🐢', salto: '🦊',
  lumo: '🏮', nevoa: '🌙',
};
const POWER_FALLBACKS = {brisa: '💨', duna: '⛏️', casca: '🛡️', salto: '↗', lumo: '✹', nevoa: '⇄'};
const CARD_NOTES = {
  brisa: 'Abre crateras um pouco menores.',
  duna: 'Cratera maior, dano direto um pouco menor.',
  casca: 'Firme no chão, anda um pouco menos.',
  salto: 'Anda até 21 m e abre crateras menores.',
  lumo: 'Explorador com capacete de lanterna.',
  nevoa: 'Viajante com capa e capuz lilás.',
};
function setupArt(category, key, item) {
  const art = document.createElement('span');
  art.className = 'setup-card-art';
  art.dataset.art = category;
  art.setAttribute('aria-hidden', 'true');
  const fallback = category === 'power' ? powerIcon(key) : document.createElement('span');
  if (category !== 'power') fallback.textContent = item.icon || CARD_ICONS[key] || '🎯';
  const portrait = document.createElement('img');
  portrait.className = 'setup-card-portrait';
  portrait.alt = '';
  portrait.loading = 'lazy';
  portrait.decoding = 'async';
  const folder = category === 'weapon' ? 'arma-' : category === 'power' ? 'poder-' : 'personagem-';
  portrait.addEventListener('error', () => {
    if (category === 'power') {
      portrait.remove();
      return;
    }
    portrait.src = category === 'weapon' ? weaponArtUrl(key) : new URL('./art/' + key + '.png', import.meta.url);
    art.setAttribute('data-fallback', '');
  }, {once: true});
  portrait.addEventListener('load', () => fallback.remove(), {once: true});
  portrait.src = new URL('./art/menu/' + folder + key + '.jpg', import.meta.url);
  art.append(fallback, portrait);
  return art;
}

function initSetupChoices() {
  const dialog = $('setup-picker');
  const list = $('setup-picker-cards');
  const pickerPages = mountPickerPages(dialog, list);
  let trigger;
  $('setup-picker-close').onclick = () => dialog.close();
  dialog.addEventListener('close', () => trigger?.focus());
  const categories = [
    {id: 'kit', label: 'Personagem', items: KITS},
    {id: 'power', label: 'Habilidade', items: POWERS},
    {id: 'weapon', label: 'Arma', items: WEAPONS},
  ];
  for (const scope of ['setup', 'opponent', 'lobby']) {
    const refreshers = [];
    for (const {id, label, items} of categories) {
      const select = $(scope + '-' + id);
      const row = document.createElement('button');
      row.type = 'button';
      row.className = 'setup-choice';
      row.dataset.choice = id;
      row.dataset.audioCue = 'ui-panel';
      row.setAttribute('aria-haspopup', 'dialog');
      const summary = document.createElement('span');
      summary.className = 'setup-choice-text';
      const caption = document.createElement('small');
      caption.textContent = label;
      const name = document.createElement('strong');
      summary.append(caption, name);
      const change = document.createElement('span');
      change.className = 'setup-choice-arrow';
      change.setAttribute('aria-hidden', 'true');
      change.textContent = '›';
      row.append(summary, change);

      let displayed;
      function sync() {
        const item = items[select.value];
        row.disabled = select.disabled;
        if (displayed === select.value) return;
        displayed = select.value;
        row.querySelector('.setup-card-art')?.remove();
        if (item) row.prepend(setupArt(id, select.value, item));
        name.textContent = item?.name || 'Escolha';
        row.setAttribute('aria-label', 'Escolher ' + label.toLowerCase() + (item ? ' · ' + item.name : ''));
      }
      row.onclick = () => {
        trigger = row;
        text('setup-picker-title', 'Escolher ' + label.toLowerCase());
        dialog.dataset.choice = id;
        list.replaceChildren();
        for (const [key, item] of Object.entries(items)) {
          const option = document.createElement('button');
          option.type = 'button';
          option.className = 'setup-card';
          option.dataset.audioCue = 'ui-select';
          option.setAttribute('aria-pressed', String(select.value === key));
          const title = document.createElement('span');
          title.className = 'setup-card-head';
          title.textContent = item.name;
          const description = document.createElement('span');
          description.className = 'setup-card-desc';
          description.textContent = id === 'kit' ? CARD_NOTES[key] : item.detail;
          option.append(setupArt(id, key, item), title, description);
          option.onclick = () => {
            if (select.disabled) { dialog.close(); return; }
            select.value = key;
            select.dispatchEvent(new Event('change', {bubbles: true}));
            dialog.close();
          };
          list.append(option);
        }
        pickerPages.reset();
        dialog.showModal();
        list.querySelector('[aria-pressed="true"]')?.focus();
      };
      select.addEventListener('change', sync);
      $(scope + '-choices').append(row);
      refreshers.push(sync);
      sync();
    }
    choiceRefreshers[scope] = () => refreshers.forEach(refresh => refresh());
  }
}

for (const [key, item] of Object.entries(MAPS)) {
  const opt = document.createElement('option');
  opt.value = key;
  opt.textContent = item.name;
  $('setup-map').appendChild(opt);
  const mission = document.createElement('option');
  mission.value = key;
  mission.textContent = MISSIONS[key].name + ' · ' + item.name;
  $('setup-mission').appendChild(mission);
  $('practice-map').appendChild(opt.cloneNode(true));
}

for (const [key, item] of Object.entries(WEAPONS)) {
  const opt = document.createElement('option');
  opt.value = key;
  opt.textContent = item.name;
  $('setup-weapon')?.appendChild(opt);
  $('lobby-weapon').appendChild(opt.cloneNode(true));
  $('opponent-weapon').appendChild(opt.cloneNode(true));
  $('practice-weapon').appendChild(opt.cloneNode(true));
}
if (Object.hasOwn(WEAPONS, quickChoice.weapon)) $('setup-weapon').value = quickChoice.weapon;
if (Object.hasOwn(MAPS, quickChoice.map)) $('setup-map').value = quickChoice.map;
initSetupChoices();
openLocationInvite();
syncMenuResume();
addEventListener('hashchange', openLocationInvite);

const modifierControls = new Map();
const shortShotNames = {triplo: 'Triplo', leque: 'Leque', duplo: 'Duplo', reparoAliado: 'Curar aliado', escudoAliado: 'Proteger aliado'};
const battleItems = [...SHOT_MODIFIERS, ...RANGED_SUPPORT_ITEMS];
for (const [index, modifier] of battleItems.entries()) {
  const support = rangedSupport(modifier.id);
  const slot = document.createElement('label');
  slot.className = 'arena-slot';
  slot.id = (support ? 'support-' : 'modifier-') + modifier.id;
  if (support) slot.hidden = true;
  const input = document.createElement('input');
  input.id = slot.id + '-input';
  input.type = 'checkbox';
  input.className = 'arena-visually-hidden';
  input.setAttribute('aria-label', modifier.name);
  const key = document.createElement('kbd');
  key.className = 'modifier-key';
  key.textContent = String(index + 1);
  key.setAttribute('aria-hidden', 'true');
  const icon = document.createElement('span');
  icon.className = 'modifier-icon';
  icon.textContent = modifier.icon;
  icon.setAttribute('aria-hidden', 'true');
  const status = document.createElement('small');
  status.className = 'modifier-state';
  status.id = slot.id + '-state';
  input.setAttribute('aria-describedby', status.id);
  slot.append(input);
  if (!support) {
    input.dataset.characterShortcut = String(index + 1);
    slot.append(key, icon);
  }
  slot.append(powerIcon(support?.icon ?? (modifier.bonus ? 'dano' : modifier.id),
    modifier.bonus ? modifier.icon : modifier.id === 'reparoAliado' ? '+20' : ''), status);
  if (shortShotNames[modifier.id]) {
    const label = document.createElement('small');
    label.className = 'mobile-shot-name';
    label.textContent = shortShotNames[modifier.id];
    label.setAttribute('aria-hidden', 'true');
    slot.append(label);
  }
  $(support ? 'support-powers' : 'shot-modifiers').append(slot);
  modifierControls.set(modifier.id, input);
}
syncBattleShortcutLabels();
const specialBoxes = ['skill', 'item-reparo', 'item-salto-vento', 'use-pow', ...Array.from(modifierControls.values(), input => input.id)];
const islandJumpNotice = 'Se pousar na ilha móvel, caminhar fica limitado à plataforma. Para sair, é preciso outro Salto.';
function setMobilePowers(open) {
  const toggle = $('mobile-powers-toggle');
  const wasOpen = toggle.getAttribute('aria-expanded') === 'true';
  const panel = $('mobile-powers-panel');
  open = mobilePowers.matches && open;
  if (wasOpen && !open && panel.contains(document.activeElement) && !battleHud.hidden) toggle.focus();
  toggle.setAttribute('aria-expanded', String(open));
  panel.toggleAttribute('data-open', open);
  if (mobilePowers.matches) setModifierPanel(open);
}

function syncMobilePowers(canFire) {
  if (!mobilePowers.matches) return;
  const available = specialBoxes.filter(id => !$(id).disabled).length;
  const toggle = $('mobile-powers-toggle');
  const retry = ownWindJumpRetry();
  text('mobile-power-count', retry ? '' : String(available));
  toggle.setAttribute('aria-label', retry ? 'Ajuste da força do Salto de Vento' : 'Poderes, ' + available + ' disponíveis');
  toggle.hidden = !canFire;
  if (!canFire || activeCharge) {
    setMobilePowers(false);
    return;
  }
  if (mobilePaletteTurn !== turnKey) {
    mobilePaletteTurn = turnKey;
    setMobilePowers(false);
  }
}

function placePowerMarker(badge, view, unitX, unitY, box) {
  const marker = $('selected-power-marker');
  if (!marker.hasAttribute('data-armed')) return;
  const left = badge.left - view.x / unitX;
  const top = badge.top - view.y / unitY;
  if (top < -25 || top + 29 > box.height) {
    marker.hidden = true;
    return;
  }
  const x = left + badge.width + 4;
  marker.style.left = (x + 32 <= box.width - 4 ? x : Math.max(4, left - 36)) + 'px';
  marker.style.top = Math.max(4, top - 2) + 'px';
  marker.hidden = false;
}

$('mobile-powers-toggle').prepend(powerIcon('tiros'));
$('mobile-powers-toggle').onclick = () => {
  if (!activeCharge && !$('fire').disabled) setMobilePowers($('mobile-powers-toggle').getAttribute('aria-expanded') === 'false');
};
$('mobile-active-power').onclick = () => {
  if (activeCharge || $('fire').disabled) return;
  const selected = specialBoxes.map($).filter(control => control.checked && !control.disabled);
  if (!selected.length) return;
  $('mobile-powers-toggle').focus();
  if (selected.length === 1) return selected[0].click();
  for (const input of selected) input.checked = false;
  supportComboNotice = '';
  syncSpecialSelectionVisuals();
  showAim();
};
$('adjustable-power').addEventListener('change', () => setMobilePowers(false));
mobilePowers.addEventListener('change', () => {
  setMobilePowers(false);
  setModifierPanel(false);
  if (activeScreen === 'game' && !flight) render();
});
for (const [slot, icon, amount] of [
  ['reparo-slot', 'reparo', '+15'], ['salto-vento-slot', 'saltoVento'],
  ['pow-slot', 'pow'], ['manual-slot', 'manual'],
]) {
  document.getElementById(slot).append(powerIcon(icon, amount));
}
function setModifierPanel(open) {
  $('shot-modifiers').hidden = !open;
  $('shot-modifiers-toggle').setAttribute('aria-expanded', String(open));
  if (!open) hideSpecialHint();
}
desktopPowerRail.addEventListener('change', () => {
  setModifierPanel(false);
  if (activeScreen === 'game' && !flight) render();
});
$('shot-modifiers-toggle').onclick = () => setModifierPanel($('shot-modifiers').hidden);
const specialSlotMap = {
  'skill-slot': () => {
    const name = $('skill-name')?.textContent || 'Poder';
    const detail = $('skill-detail')?.textContent || '';
    const checked = $('skill')?.checked;
    return `${name}: ${detail}${checked ? ' Toque/clique de novo para desmarcar.' : ''}`;
  },
  'reparo-slot': () => `Reparo +15: ${$('item-reparo-note')?.textContent || ''}${$('item-reparo')?.checked ? ' Toque/clique de novo para desmarcar.' : ''}`,
  'salto-vento-slot': () => `Salto de Vento: ${$('item-salto-vento-note')?.textContent || ''}${$('item-salto-vento')?.checked ? ' Toque/clique de novo para desmarcar.' : ''}`,
  'pow-slot': () => {
    const label = $('pow-label')?.textContent || 'Tiro POW';
    const arena = practice || local?.arena || state?.arena;
    const weapon = arena?.fighters[aimSeat]?.weapon || 'tijolo';
    const summary = WEAPON_POW[weapon]?.summary || 'Disparo especial com bônus da arma.';
    return `${weaponPowName(weapon)}. ${label}. ${summary}${$('use-pow')?.checked ? ' Toque/clique de novo para desmarcar.' : ''}`;
  },
  'manual-slot': () => 'Força manual: ajuste a barra de força antes de disparar. Toque/clique de novo para voltar à carga.',
};
for (const modifier of battleItems) {
  specialSlotMap[modifierControls.get(modifier.id).parentElement.id] = () => {
    const input = modifierControls.get(modifier.id);
    const state = input.parentElement.dataset.state;
    return [modifier.name + '.', modifier.detail,
      state === 'used' ? 'Já usado.' : state === 'locked' ? input.parentElement.dataset.badge + ' seus.'
        : input.checked ? 'Toque de novo para desmarcar.' : 'Um uso por duelo.'].join(' ');
  };
}
let specialHintTimer = null;
function showSpecialHint(slotId, autoHide = false) {
  const hint = $('special-hint');
  const buildText = specialSlotMap[slotId];
  if (!hint || !buildText) return;
  clearTimeout(specialHintTimer);
  hint.toggleAttribute('data-projectile', Boolean($(slotId)?.closest('#projectile-powers')));
  hint.textContent = buildText();
  hint.hidden = false;
  if (autoHide) specialHintTimer = setTimeout(() => { hint.hidden = true; }, 3200);
}
function hideSpecialHint() {
  clearTimeout(specialHintTimer);
  const hint = $('special-hint');
  if (hint) {
    hint.hidden = true;
    hint.removeAttribute('data-projectile');
  }
}
function syncSpecialSelectionVisuals() {
  for (const id of specialBoxes) {
    const input = $(id);
    const slot = input?.closest('.arena-slot');
    if (!input || !slot) continue;
    if (input.checked) {
      slot.dataset.state = 'selected';
      if (slot.id !== 'pow-slot') slot.dataset.badge = '✓';
      if ($(slot.id + '-state')) text(slot.id + '-state', 'Selecionado');
    } else if (slot.dataset.state === 'selected') {
      slot.dataset.state = input.disabled ? 'waiting' : 'available';
      if (slot.id !== 'pow-slot') delete slot.dataset.badge;
      if ($(slot.id + '-state')) text(slot.id + '-state', '');
    }
  }
  const modifiers = SHOT_MODIFIERS.filter(modifier => modifierControls.get(modifier.id).checked);
  const selected = modifiers[0];
  const items = selectedSupportItems();
  const selectedControl = specialBoxes.map($).find(input => input.checked);
  const selectedIcon = selectedControl?.closest('.arena-slot').querySelector('.power-icon');
  const marker = $('selected-power-marker');
  const armed = Boolean(selectedIcon && !selectedControl.disabled && !$('fire').disabled);
  marker.toggleAttribute('data-armed', armed && !mobilePowers.matches);
  marker.toggleAttribute('data-pow', armed && selectedControl.id === 'use-pow');
  if (armed && !mobilePowers.matches) setPowerIcon(marker, selectedIcon.dataset.powerIcon, selectedIcon.dataset.amount);
  else marker.hidden = true;
  const activePower = $('mobile-active-power');
  activePower.hidden = !armed;
  if (armed) {
    const name = items.length ? items.map(supportName).join(' + ') : (selectedControl.id === 'skill' ? $('skill-name').textContent :
      selectedControl.id === 'use-pow' ? 'POW' : selectedControl.id === 'item-reparo' ? 'Reparo +15' : 'Salto de Vento');
    text('mobile-active-name', name);
    activePower.setAttribute('aria-label', 'Cancelar ' + name);
    setPowerIcon($('mobile-active-icon'), selectedIcon.dataset.powerIcon, selectedIcon.dataset.amount);
  }
  text('shot-modifiers-icon', selected?.icon || '✦');
  $('shot-modifiers-toggle').setAttribute('aria-label', selected ? 'Tiros. Selecionado: ' + modifiers.map(modifier => modifier.name).join(' + ') : 'Tiros');
  $('shot-modifiers-toggle').toggleAttribute('data-selected', Boolean(selected));
}
for (const slotId of Object.keys(specialSlotMap)) {
  const slot = $(slotId);
  if (!slot) continue;
  slot.addEventListener('mouseenter', () => showSpecialHint(slotId, false));
  slot.addEventListener('mouseleave', hideSpecialHint);
  slot.addEventListener('focusin', () => showSpecialHint(slotId, false));
  slot.addEventListener('focusout', hideSpecialHint);
  slot.addEventListener('pointerdown', event => {
    if (event.pointerType === 'touch') showSpecialHint(slotId, true);
  });
}
for (const id of specialBoxes) {
  $(id)?.addEventListener('change', () => {
    const input = $(id);
    const arena = practice || local?.arena || state?.arena;
    const combining = arena?.itemCombos && supportId(id);
    supportComboNotice = '';
    if (input.checked && combining) {
      supportComboNotice = supportComboError(selectedSupportItems());
      if (supportComboNotice) {
        input.checked = false;
        syncSpecialSelectionVisuals();
        showAim();
        return;
      }
    }
    const power = input.closest('.arena-slot')?.querySelector('.power-icon')?.dataset.powerIcon;
    if (power && !input.disabled) {
      const modifier = SHOT_MODIFIERS.find(entry => modifierControls.get(entry.id) === input);
      playWeaponSound.event(input.checked ? 'power-armed' : 'power-disarmed', {
        power: modifier?.id || power, position: audioPosition(),
      });
    }
    if (input.checked) {
      for (const other of specialBoxes) {
        if (other !== id && (!combining || !supportId(other))) $(other).checked = false;
      }
    }
    syncSpecialSelectionVisuals();
    const slot = $(id).closest('.arena-slot');
    if (slot && !mobilePowers.matches) showSpecialHint(slot.id, true);
    const choosingSecond = combining && input.checked && selectedSupportItems().length === 1;
    if (mobilePowers.matches && !choosingSecond) setMobilePowers(false);
    if (!mobilePowers.matches && !desktopPowerRail.matches && slot?.parentElement.id === 'shot-modifiers' && input.checked && !choosingSecond) {
      if (slot.contains(document.activeElement)) $('shot-modifiers-toggle').focus();
      setModifierPanel(false);
    }
    showAim();
    if (id === 'item-salto-vento' && input.checked && arena && mapFeature(arena)?.kind === 'island') {
      announceSupply(islandJumpNotice, 4500);
    }
  });
}
document.addEventListener('keydown', event => {
  if (activeScreen !== 'game' || battleDialogOpen() || !isBattleKeyEvent(event)) return;
  if (mobilePowers.matches && event.key === 'Escape' && $('mobile-powers-panel').hasAttribute('data-open')) {
    setMobilePowers(false);
    return;
  }
  if (!mobilePowers.matches && !desktopPowerRail.matches && event.key === 'Escape' && !$('shot-modifiers').hidden) {
    setModifierPanel(false);
    $('shot-modifiers-toggle').focus();
    return;
  }
  if (!/^[1-8]$/.test(event.key) || event.repeat || !characterShortcutsEnabled($('game')) || !canUseBattleInput()) return;
  const target = modifierControls.get(SHOT_MODIFIERS[Number(event.key) - 1].id);
  if (!target || target.disabled) return;
  event.preventDefault();
  target.checked = !target.checked;
  target.dispatchEvent(new Event('change'));
});
