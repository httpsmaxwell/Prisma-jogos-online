import {MAPS} from './game.mjs';
import {MISSIONS} from './missions.mjs';
import {PRECISION_CHALLENGES, readPrecisionRecord} from './practice-challenges.mjs';

const rewards = {
  colinas: {color: '#95e5a8', icon: '❧', mission: 'Guardião do Vale', precision: 'Mira da Colina'},
  dunas: {color: '#ffcd80', icon: '☀', mission: 'Sentinela da Areia', precision: 'Tiro da Crista'},
  ilhas: {color: '#a6dbff', icon: '✦', mission: 'Guardião das Balizas', precision: 'Mira do Céu'},
  conves: {color: '#eab0ff', icon: '⚓', mission: 'Capitão do Convés', precision: 'Tiro do Mastro'},
  praia: {color: '#86ede0', icon: '≈', mission: 'Farol da Costa', precision: 'Mira da Maré'},
  caverna: {color: '#c1b0ff', icon: '◆', mission: 'Coração de Quartzo', precision: 'Mira de Cristal'},
  canyon: {color: '#ffab91', icon: '↝', mission: 'Guardião da Rajada', precision: 'Tiro contra o Vento'},
  lagoa: {color: '#f8a8d7', icon: '◈', mission: 'Guardião da Lanterna', precision: 'Mira da Corrente'},
  ponte: {color: '#ebcfa6', icon: '▥', mission: 'Guarda da Ponte', precision: 'Tiro sob o Tabuleiro'},
};

export const ACHIEVEMENTS = Object.fromEntries(['mission', 'precision'].flatMap(kind =>
  Object.entries(rewards).map(([map, reward]) => {
    const id = kind + ':' + map;
    const task = kind === 'mission' ? 'Conclua ' + MISSIONS[map].name + '.'
      : 'Acerte o alvo em ' + PRECISION_CHALLENGES[map].name + '.';
    return [id, {id, kind, map: MAPS[map].name, name: reward[kind], icon: reward.icon, color: reward.color, task}];
  })));

export function missionAchievement(arena) {
  const id = 'mission:' + arena?.mission?.id;
  return arena?.outcome === 'missionWon' && Object.hasOwn(ACHIEVEMENTS, id) ? id : null;
}

export function precisionAchievement(map, attempt) {
  const id = 'precision:' + map;
  return Object.hasOwn(ACHIEVEMENTS, id) && readPrecisionRecord(attempt)?.hit ? id : null;
}

export function readAchievements(value) {
  const unlocked = Array.isArray(value?.unlocked)
    ? [...new Set(value.unlocked.filter(id => typeof id === 'string' && Object.hasOwn(ACHIEVEMENTS, id)))]
    : [];
  return {unlocked, equipped: unlocked.includes(value?.equipped) ? value.equipped : null};
}

export function unlockAchievement(progress, id) {
  if (!Object.hasOwn(ACHIEVEMENTS, id) || progress.unlocked.includes(id)) return progress;
  return {unlocked: [...progress.unlocked, id], equipped: progress.unlocked.length ? progress.equipped : id};
}

export function equipAchievement(progress, id) {
  if ((id !== null && !progress.unlocked.includes(id)) || id === progress.equipped) return progress;
  return {...progress, equipped: id};
}
