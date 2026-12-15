export const WIDTH = 640;
export const HEIGHT = 360;
export const turnDuration = 20_000;
export const turnPresentation = 4_000;
export const chargeDuration = 3800;
export const chargeWindow = 4500;
const chargeDeliveryMargin = 500;
export const KITS = {
  brisa: {name: 'Brisa', skill: 'Calmaria', detail: 'Ignora o vento neste disparo.'},
  duna: {name: 'Duna', skill: 'Escavação', detail: 'Abre uma cratera maior, mas causa menos dano.'},
  casca: {name: 'Casca', skill: 'Casulo', detail: 'Reduz pela metade o dano do próximo tiro rival, até 15 pontos.'},
  salto: {name: 'Salto', skill: 'Impulso', detail: 'Permite se deslocar até 36 m neste turno.'},
  lumo: {name: 'Lumo', skill: 'Pulso', detail: 'Neste disparo, o dano alcança mais longe, com força menor.'},
  nevoa: {name: 'Névoa', skill: 'Contravento', detail: 'Inverte o vento durante este disparo.'},
};

export const POWERS = Object.fromEntries(Object.entries(KITS).map(([id, kit]) =>
  [id, {name: kit.skill, detail: kit.detail}]));

const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
const wind = () => crypto.getRandomValues(new Uint32Array(1))[0] % 9 - 4;
const groundAt = (terrain, x) => terrain[clamp(Math.round(x / 4), 0, terrain.length - 1)];
const terrainBetween = (left, right, phase) => left + (right - left) * phase;
const validKit = id => Object.hasOwn(KITS, id);
const validPower = id => Object.hasOwn(POWERS, id);
const powerOf = fighter => fighter.power ?? fighter.kit;
export const moveLimit = (power, skill, kit) => {
  const base = kit === 'casca' ? 15 : kit === 'salto' ? 21 : 18;
  return skill && power === 'salto' ? 36 : base;
};

export const WEAPONS = {
  tijolo: {name: 'Tijolo', icon: '🧱', detail: 'Equilibrado: dano e cratera médios.', damageScale: 1, craterScale: 1},
  cesto: {name: 'Cesto de Frutas', icon: '🧺', detail: 'Projétil de frutas que abre uma cratera maior.', damageScale: 0.9, craterScale: 1.35},
  ventosa: {name: 'Ventosa', icon: '🪠', detail: 'Deixa uma cratera pequena.', damageScale: 0.9, craterScale: 0.35},
  arcoiris: {name: 'Canhão Arco-Íris', icon: '🌈', detail: 'Cratera bem maior, dano direto menor.', damageScale: 0.88, craterScale: 1.45},
  trovao: {name: 'Trovão', icon: '⚡', detail: 'Cratera mais estreita e dano direto maior.', damageScale: 1.05, craterScale: 0.85},
  kitmedico: {name: 'Kit Médico', icon: '🩺', detail: 'Cura +5 de vida ao acertar (até 2x).', damageScale: 0.88, craterScale: 0.9},
  cometa: {name: 'Cometa de Papel', icon: '🪁', detail: 'Voa mais longe com a mesma força. Causa menos dano.', damageScale: .84, craterScale: .85, speedScale: 1.14},
  sino: {name: 'Sino de Bolso', icon: '🔔', detail: 'O impacto alcança mais longe e abre uma cratera rasa.', damageScale: .8, craterScale: .58, splashScale: 1.24},
};

export const MAPS = {
  colinas: {name: 'Colinas da Brisa', detail: 'Duas colinas suaves com vale raso no centro.'},
  dunas: {name: 'Dunas da Duna', detail: 'Areia ondulada com crista alta no centro.'},
  ilhas: {name: 'Ilhas do Céu', detail: 'Cinco plataformas flutuantes em alturas diferentes.'},
  conves: {name: 'Convés do Salto', detail: 'Convés de madeira com mastro central.'},
  praia: {name: 'Praia da Casca', detail: 'Areia plana com concha gigante no centro.'},
  caverna: {name: 'Caverna de Cristal', detail: 'Chão rochoso com cristais brilhantes.'},
  canyon: {name: 'Cânion dos Ventos', detail: 'Mirantes em alturas diferentes e rajadas mais fortes.'},
  lagoa: {name: 'Lagoa das Lanternas', detail: 'Margens altas e uma corrente de ar que levanta o tiro sobre a água.'},
  ponte: {name: 'Ponte Suspensa', detail: 'Dispare sobre o piso ou pelo vão. As cordas são decorativas.'},
};

export const bridgeSpans = [[0, 36], [48, 112], [124, WIDTH / 4]];
const bridgeDeck = bridgeSpans[1];

function bridgeTop(column) {
  const x = column * 4;
  return 178 + 18 * (1 - ((x - WIDTH / 2) / 128) ** 2);
}

export function bridgeBottom(column) {
  return column >= bridgeDeck[0] && column <= bridgeDeck[1] ? bridgeTop(column) + 16 : HEIGHT;
}

function bridgeGroundAt(terrain, x) {
  const column = x / 4;
  const span = bridgeSpans.find(([first, last]) => column >= first && column <= last);
  if (!span) return null;
  const left = Math.floor(column), right = Math.ceil(column);
  const phase = column - left;
  return {
    top: terrainBetween(terrain[left], terrain[right], phase),
    bottom: terrainBetween(bridgeBottom(left), bridgeBottom(right), phase),
  };
}

function bridgeContact(terrain, fromX, fromY, toX, toY) {
  const steps = Math.ceil(Math.max(Math.abs(toX - fromX), Math.abs(toY - fromY))) || 1;
  for (let step = 1; step <= steps; step++) {
    const phase = step / steps;
    const x = terrainBetween(fromX, toX, phase), y = terrainBetween(fromY, toY, phase);
    const ground = bridgeGroundAt(terrain, x);
    if (ground && ground.top < ground.bottom && y >= ground.top && y <= ground.bottom) {
      return [Math.round(x), Math.round(y)];
    }
  }
  return null;
}

const skyIslands = [
  [16, 172, 250, 8],
  [196, 236, 209, 4],
  [264, 376, 170, 10],
  [404, 444, 226, 5],
  [468, 624, 250, 8],
];

export function islandSpans(terrain) {
  const spans = [];
  let first = null;
  for (let i = 0; i <= terrain.length; i++) {
    if (terrain[i] < HEIGHT) first ??= i;
    else if (first !== null) {
      spans.push([first, i - 1]);
      first = null;
    }
  }
  return spans;
}

export function islandDepth(terrain, first, last, column) {
  const along = (column - first) / Math.max(1, last - first);
  const depth = 9 + Math.min(89, (last - first) * 2.6) * Math.sin(Math.PI * along) ** .65;
  return Math.min(HEIGHT, terrain[column] + depth);
}

function buildTerrain(mapId) {
  const len = WIDTH / 4 + 1;
  return Array.from({length: len}, (_, i) => {
    const x = i * 4;
    const d = Math.abs(x - 320);
    if (mapId === 'dunas') {
      return Math.round(285 - 58 * Math.exp(-(d * d) / 3600) + 12 * Math.sin(i * Math.PI / 22));
    }
    if (mapId === 'ilhas') {
      const platform = skyIslands.find(([first, last]) => x >= first && x <= last);
      if (!platform) return HEIGHT;
      const [first, last, height, ridge] = platform;
      const along = (x - first) / (last - first);
      return Math.round(height - ridge * Math.sin(Math.PI * along) + 3 * Math.sin(Math.PI * 4 * along));
    }
    if (mapId === 'conves') {
      if (d <= 28) return 220;
      if (x < 24 || x > WIDTH - 24) return 310;
      return 276;
    }
    if (mapId === 'praia') {
      if (d <= 44) return 230;
      if (x < 36 || x > WIDTH - 36) return 304;
      return 282;
    }
    if (mapId === 'caverna') {
      return Math.round(286 - 24 * Math.cos(d * Math.PI / 160) + 8 * Math.sin(i * Math.PI / 14));
    }
    if (mapId === 'canyon') {
      return Math.round(307 - 87 * Math.exp(-(((x - 94) / 95) ** 2))
        - 48 * Math.exp(-(((x - 551) / 83) ** 2)) + 5 * Math.sin(x / 22));
    }
    if (mapId === 'lagoa') {
      const bank = d > 180 ? 72 : d > 115 ? 42 : d > 56 ? 18 : 0;
      return Math.round(312 - bank + 6 * Math.sin(x / 25));
    }
    if (mapId === 'ponte') {
      if (i <= bridgeSpans[0][1]) return Math.round(266 - x / 12 + 4 * Math.sin(x / 22));
      if (i >= bridgeSpans[2][0]) return Math.round(253 + (x - 496) / 21 + 4 * Math.sin(x / 22));
      if (i >= bridgeDeck[0] && i <= bridgeDeck[1]) return bridgeTop(i);
      return HEIGHT;
    }
    return Math.round(280 - 31 * Math.cos((i - 80) * Math.PI / 80) + 10 * Math.sin(i * Math.PI / 40) ** 2);
  });
}

function mapWind(map, breeze) {
  return map === 'canyon' ? Math.sign(breeze) * Math.ceil(Math.abs(breeze) * 1.5) : breeze;
}

export function newArena(kits, first = 0, breeze = wind(), powers = kits, mapId = 'colinas', weapons = ['tijolo', 'tijolo']) {
  const resolvedMap = Object.hasOwn(MAPS, mapId) ? mapId : 'colinas';
  const terrain = buildTerrain(resolvedMap);
  return {
    map: resolvedMap,
    terrain, wind: mapWind(resolvedMap, breeze), turn: first, shot: 0, last: null, outcome: null,
    fighters: kits.map((kit, i) => ({
      kit, power: validPower(powers[i]) ? powers[i] : kit,
      weapon: Object.hasOwn(WEAPONS, weapons[i]) ? weapons[i] : 'tijolo',
      heals: 0, pow: 0, turns: 0, items: {duplo: false, aviao: false, reparo: false, saltoVento: false, tiroForte: false},
      x: i ? 550 : 90, hp: 100, shield: 0, used: false,
      stats: {shots: 0, hits: 0, damageDealt: 0},
    })),
  };
}

export function aim(arena, {angle, power, move = 0, skill = false}) {
  const actor = arena.fighters[arena.turn];
  const rival = arena.fighters[1 - arena.turn];
  const active = skill && !actor.used;
  const intendedX = clamp(actor.x + move, arena.turn ? Math.max(332, rival.x + 24) : 12,
    arena.turn ? WIDTH - 12 : Math.min(308, rival.x - 24));
  const islands = arena.map === 'ilhas' ? islandSpans(arena.terrain) : [];
  const bridge = arena.map === 'ponte';
  const spans = bridge ? bridgeSpans : islands;
  const support = spans.find(([first, last]) => actor.x >= first * 4 - 2 && actor.x <= last * 4 + 2);
  const x = support ? clamp(intendedX, support[0] * 4, support[1] * 4) : intendedX;
  const y = groundAt(arena.terrain, x) - 16;
  const radians = angle * Math.PI / 180;
  const velocity = (2 + power * .115) * (WEAPONS[actor.weapon]?.speedScale ?? 1);
  const vx = (arena.turn ? -1 : 1) * Math.cos(radians) * velocity;
  const vy = -Math.sin(radians) * velocity;
  const equipped = active ? powerOf(actor) : null;
  const effectiveWind = equipped === 'brisa' ? 0 : equipped === 'nevoa' ? -arena.wind || 0 : arena.wind;
  const airflow = effectiveWind * .009;
  const points = [[x, y]];
  let updraft = 0;
  let impact = null;
  let lastX = x, lastY = y;
  for (let t = 1; t < 220; t++) {
    const px = x + vx * t + airflow * t * t;
    if (arena.map === 'lagoa' && px >= 250 && px <= 390) updraft += .72;
    const py = y + vy * t + .115 * t * t - updraft;
    if (bridge) {
      impact = bridgeContact(arena.terrain, lastX, lastY, px, py);
      if (impact) {
        points.push(impact);
        break;
      }
      lastX = px;
      lastY = py;
    }
    points.push([Math.round(px), Math.round(py)]);
    if (px < 0 || px > WIDTH || (bridge || arena.map === 'ilhas') && py > HEIGHT) break;
    const column = px / 4;
    const island = islands.find(([first, last]) => column >= first && column <= last);
    let groundHit = !bridge && py >= groundAt(arena.terrain, px);
    if (arena.map === 'ilhas') {
      groundHit = false;
      if (island) {
        const left = Math.floor(column), right = Math.ceil(column);
        const phase = column - left;
        const top = terrainBetween(arena.terrain[left], arena.terrain[right], phase);
        const bottom = terrainBetween(islandDepth(arena.terrain, ...island, left), islandDepth(arena.terrain, ...island, right), phase);
        groundHit = py >= top && py <= bottom;
      }
    }
    if (Math.hypot(px - rival.x, py - groundAt(arena.terrain, rival.x) + 12) < 14
      || groundHit) {
      impact = [Math.round(px), Math.round(py)];
      break;
    }
  }
  return {x, y, points, impact, wind: effectiveWind};
}

export function fire(arena, shot, nextWind = wind()) {
  const {angle, power, move, skill, item = null, pow = false} = shot;
  const shooter = arena.fighters[arena.turn];
  if (arena.outcome !== null) throw Error('O duelo terminou.');
  if (!Number.isInteger(angle) || angle < 8 || angle > 85
    || !Number.isInteger(power) || power < 10 || power > 100
    || !Number.isInteger(move) || Math.abs(move) > moveLimit(powerOf(shooter), skill, shooter.kit)
    || typeof skill !== 'boolean' || skill && shooter.used) throw Error('Confira os ajustes do disparo.');
  if ((skill ? 1 : 0) + (item ? 1 : 0) + (pow ? 1 : 0) > 1) throw Error('Apenas um especial por turno.');
  const minItemTurn = {duplo: 3, reparo: 5, saltoVento: 1, tiroForte: 1};
  if (item !== null && (!Object.hasOwn(minItemTurn, item) || shooter.items?.[item]
    || (shooter.turns || 0) + 1 < minItemTurn[item])) throw Error('Este item ainda não está disponível.');
  if (pow && (shooter.pow || 0) < 60) throw Error('POW ainda não está pronto.');

  const next = structuredClone(arena);
  const actor = next.fighters[arena.turn], rival = next.fighters[1 - arena.turn];
  actor.stats ??= {shots: 0, hits: 0, damageDealt: 0};
  rival.stats ??= {shots: 0, hits: 0, damageDealt: 0};
  actor.turns = (actor.turns || 0) + 1;
  if (item) (actor.items ??= {})[item] = true;
  if (item === 'reparo') actor.hp = Math.min(100, actor.hp + 15);
  if (pow) actor.pow = 0;
  const trajectory = aim(arena, shot);
  if (item === 'saltoVento') {
    const {points, impact, wind: effectiveWind, x: startX} = trajectory;
    const valid = Boolean(impact)
      && impact[0] >= 12 && impact[0] <= WIDTH - 12 && impact[1] < HEIGHT - 20
      && Math.hypot(impact[0] - rival.x, impact[1] - groundAt(next.terrain, rival.x) + 12) >= 14
      && Math.abs(impact[0] - rival.x) >= 24;
    actor.x = valid ? Math.round(impact[0]) : startX;
    const [endX, endY] = impact ?? points.at(-1);
    const summary = {
      points, impact, damage: 0, seat: next.turn, angle, power, wind: effectiveWind,
      turnWind: next.wind, feedback: valid ? 'teleport' : 'teleport_invalid',
      landing: [clamp(endX, 0, WIDTH), clamp(endY, 0, HEIGHT)],
      outSide: !impact ? (endX <= 0 ? 'left' : endX >= WIDTH ? 'right' : null) : null,
      special: 'saltoVento',
      teleport: {from: startX, to: actor.x, moved: valid},
    };
    next.last = summary;
    next.lastBySeat = {...(arena.lastBySeat ?? {}), [arena.turn]: summary};
    return finishTurn(next, nextWind);
  }
  if (skill) {
    actor.used = true;
    if (powerOf(actor) === 'casca') actor.shield = 15;
  }

  const first = applyProjectile(next, shot, trajectory);
  if (item === 'duplo') {
    // Store only the changed ground columns for replay between the two impacts.
    first.after = {
      fighters: next.fighters.map(({x, hp, pow, shield}) => ({x, hp, pow, shield})),
      terrainPatch: next.terrain.flatMap((height, index) => height === arena.terrain[index] ? [] : [[index, height]]),
      chest: next.chest ?? null,
    };
    // The first crater may change both the launch height and the next collision.
    const second = applyProjectile(next, shot, aim(next, {...shot, move: 0}));
    const damage = first.damage + second.damage;
    const summary = {...second, damage, feedback: damage > 0 ? 'damage' : second.feedback};
    if (first.absorbedDamage !== undefined || second.absorbedDamage !== undefined) {
      summary.absorbedDamage = (first.absorbedDamage ?? 0) + (second.absorbedDamage ?? 0);
    }
    next.last = {...summary, projectiles: [first, second]};
    next.lastBySeat = {...(arena.lastBySeat ?? {}), [arena.turn]: summary};
  } else {
    next.last = first;
    next.lastBySeat = {...(arena.lastBySeat ?? {}), [arena.turn]: first};
  }
  return finishTurn(next, nextWind);
}

function applyProjectile(next, shot, {x, points, impact, wind: effectiveWind}) {
  const {angle, power, skill, item = null, pow = false} = shot;
  const actor = next.fighters[next.turn], rival = next.fighters[1 - next.turn];
  const terrain = next.terrain;
  actor.x = x;
  actor.stats.shots = (actor.stats.shots || 0) + 1;
  let damage = 0;
  let absorbedDamage = 0;
  const hadShield = rival.shield > 0;
  if (impact) {
    const [ix, iy] = impact;
    const weapon = WEAPONS[actor.weapon] || WEAPONS.tijolo;
    const pulse = skill && powerOf(actor) === 'lumo';
    const damageScale = weapon.damageScale
      * (actor.kit === 'duna' ? 0.92 : 1)
      * (item === 'duplo' ? .65 : 1)
      * (item === 'tiroForte' ? 1.2 : 1)
      * (pow ? 1.5 : 1)
      * (pulse ? .78 : 1);
    const craterScale = weapon.craterScale
      * (actor.kit === 'brisa' || actor.kit === 'salto' ? 0.9 : actor.kit === 'duna' ? 1.1 : 1)
      * (pow ? 1.2 : 1);
    const distance = Math.hypot(ix - rival.x, iy - groundAt(terrain, rival.x) + 12);
    const cap = Math.round((skill && powerOf(actor) === 'duna' ? 24 : 37) * damageScale);
    const damageRadius = (next.practiceAssist && next.turn === 0 ? 96 : 60)
      * (weapon.splashScale ?? 1) * (pulse ? 1.28 : 1);
    let rawDamage = Math.max(0, Math.round(cap * (1 - distance / damageRadius)));
    if (skill && powerOf(actor) === 'duna' && rawDamage > 0) rawDamage += 5;
    if (hadShield && rawDamage > 0) {
      absorbedDamage = Math.min(rival.shield, Math.round(rawDamage * 0.5));
      rawDamage -= absorbedDamage;
    }
    const previousHp = rival.hp;
    damage = item === 'duplo' ? Math.min(previousHp, rawDamage) : rawDamage;
    rival.hp = Math.max(0, rival.hp - damage);
    if (damage + absorbedDamage > 0) actor.stats.hits = (actor.stats.hits || 0) + 1;
    actor.stats.damageDealt = (actor.stats.damageDealt || 0) + previousHp - rival.hp;
    if (damage > 0) {
      if (!pow) actor.pow = Math.min(60, (actor.pow || 0) + damage);
      rival.pow = Math.min(60, (rival.pow || 0) + damage);
    }
    if (actor.weapon === 'kitmedico' && damage > 0 && (actor.heals || 0) < 2) {
      actor.hp = Math.min(100, actor.hp + 5);
      actor.heals = (actor.heals || 0) + 1;
    }
    const radius = Math.round((skill && powerOf(actor) === 'duna' ? 55 : 28) * craterScale);
    const craterBase = Math.max(iy, groundAt(terrain, ix));
    next.terrain = terrain.map((height, i) => {
      if (next.map === 'ponte' && height >= bridgeBottom(i)) return height;
      const offset = Math.abs(i * 4 - ix);
      if (offset >= radius) return height;
      const carved = Math.min(HEIGHT - 20, craterBase + Math.round((radius - offset) * .55));
      return Math.max(height, next.map === 'ponte' ? Math.min(carved, bridgeBottom(i)) : carved);
    });
  }
  if (next.chest) {
    const hitChest = points.some(([px, py]) => Math.hypot(px - next.chest.x, py - next.chest.y) < 22);
    if (hitChest) {
      if (next.chest.reward === 'hp') actor.hp = Math.min(100, actor.hp + 10);
      else if (next.chest.reward === 'pow') actor.pow = Math.min(60, (actor.pow || 0) + 30);
      else if (next.chest.reward === 'kit' && actor.items) actor.items.reparo = false;
      next.chest = null;
    }
  }
  rival.shield = 0;
  const [endX, endY] = impact ?? points.at(-1);
  const pastTarget = (endX - rival.x) * (next.turn ? -1 : 1);
  const feedback = damage > 0 ? 'damage' : pastTarget < -26 ? 'short' : pastTarget > 26 ? 'long' : impact ? 'terrain' : 'miss';
  const landing = [clamp(endX, 0, WIDTH), clamp(endY, 0, HEIGHT)];
  const outSide = !impact ? (endX <= 0 ? 'left' : endX >= WIDTH ? 'right' : null) : null;
  return {points, impact, damage, seat: next.turn, angle, power, wind: effectiveWind,
    turnWind: next.wind, feedback, landing, outSide,
    special: skill ? powerOf(actor) : pow ? 'pow' : item,
    ...(hadShield ? {absorbedDamage} : {})};
}

export function passTurn(arena, reason = 'pass', nextWind = wind()) {
  if (arena.outcome !== null) throw Error('O duelo terminou.');
  const next = structuredClone(arena);
  const actor = next.fighters[next.turn];
  actor.turns = (actor.turns || 0) + 1;
  next.last = {seat: arena.turn, reason, turnWind: arena.wind};
  return finishTurn(next, nextWind);
}

function finishTurn(next, nextWind) {
  next.shot++;
  if (next.shot === 8 && !next.chestUsed && next.fighters[0].hp >= 20 && next.fighters[1].hp >= 20) {
    const rewards = [
      {reward: 'hp', label: '+10 vida'},
      {reward: 'pow', label: '+30 POW'},
      {reward: 'kit', label: 'Recarrega Kit'},
    ];
    const pick = rewards[next.shot % rewards.length];
    next.chest = {x: 320, y: 155, ...pick};
    next.chestUsed = true;
  }
  if (!next.fighters[1 - next.turn].hp) next.outcome = next.turn;
  else if (next.shot >= 30) {
    const difference = next.fighters[0].hp - next.fighters[1].hp;
    next.outcome = difference === 0 ? 'draw' : Number(difference < 0);
  }
  next.turn = 1 - next.turn;
  next.wind = mapWind(next.map, nextWind);
  return next;
}

export function shotFeedback(arena, shot = arena.last, actorLabel = '') {
  if (!shot) return 'Ajuste sua mira e dispare.';
  if (shot.reason === 'timeout') return 'O tempo acabou. A vez passou.';
  if (shot.reason === 'pass') return 'A vez foi passada.';
  const prefix = actorLabel || 'O disparo';
  if (shot.damage > 0) return `${prefix} causou ${shot.damage} de dano.`;
  if (shot.feedback === 'short') return `${prefix} caiu curto.`;
  if (shot.feedback === 'long') return `${prefix} passou do alvo.`;
  if (!shot.impact) {
    if (shot.outSide === 'left') return `${prefix} saiu pela esquerda.`;
    if (shot.outSide === 'right') return `${prefix} saiu pela direita.`;
    return `${prefix} saiu da arena.`;
  }
  return `${prefix} atingiu o terreno ou escudo.`;
}

export function chooseComputerShot(arena, random = Math.random, difficulty = 'easy') {
  const actor = arena.fighters[arena.turn];
  const rival = arena.fighters[1 - arena.turn];
  const equipped = powerOf(actor);
  const skill = !actor.used && (equipped === 'brisa' || equipped === 'nevoa' ? Math.abs(arena.wind) >= 3
    : equipped === 'casca' ? actor.hp <= 65 : arena.shot >= 3);
  const targetY = groundAt(arena.terrain, rival.x) - 12;
  const distance = Math.abs(rival.x - actor.x);
  const toward = arena.turn ? -1 : 1;
  const move = distance > 340 ? moveLimit(equipped, skill, actor.kit) * toward : 0;
  let choice = {angle: 45, power: 65, move, skill};
  let best = Infinity;
  for (let angle = 20; angle <= 80; angle += 5) {
    for (let power = 30; power <= 100; power += 5) {
      const candidate = {angle, power, move, skill};
      const {impact, points} = aim(arena, candidate);
      const [x, y] = impact ?? points.at(-1);
      const score = Math.hypot(x - rival.x, y - targetY) + (impact ? 0 : 50);
      if (score < best) {
        best = score;
        choice = candidate;
      }
    }
  }
  const easy = difficulty !== 'normal';
  const angleError = easy ? 20 : 5;
  const powerError = easy ? 25 : 7;
  const variation = range => Math.floor(random() * (2 * range + 1)) - range;
  return {...choice,
    angle: clamp(choice.angle + variation(angleError), 8, 85),
    power: clamp(choice.power + variation(powerError), 10, 100),
  };
}

function startTurnClock(data, time, presentation = 0) {
  const finished = data.arena.outcome !== null;
  delete data.chargeId;
  data.unlockAt = finished ? 0 : time + presentation;
  data.deadline = finished ? 0 : data.unlockAt + turnDuration;
}

function finishesCharge(data, command) {
  return Boolean(data.chargeId) && data.chargeId === command.chargeId &&
    (command.type === 'fire' || command.type === 'cancelCharge');
}

export const arcoAdapter = {
  game: 'arco',
  prefix: 'arco',
  maxPlayers: 2,
  fields: {
    kit: ['kit', 'power', 'weapon'], start: [], charge: ['chargeId'], cancelCharge: ['chargeId'],
    fire: ['angle', 'power', 'move', 'skill', 'item', 'pow', 'chargeId'], pass: [], rematch: [],
  },
  acceptPreviousRevision(state, seat, command) {
    // Soltar ou cancelar pode entrar na fila antes da confirmação do início da carga.
    if (state.phase === 'game' && command.revision === state.revision - 1)
      return finishesCharge(state.data, command);
    return state.phase === 'lobby' && command.type === 'start' && command.revision < state.revision
      && state.players[seat].id === state.leaderId;
  },
  create(config) {
    const kit = validKit(config?.kit) ? config.kit : 'brisa';
    const map = Object.hasOwn(MAPS, config?.map) ? config.map : 'colinas';
    const weapon = Object.hasOwn(WEAPONS, config?.weapon) ? config.weapon : 'tijolo';
    return {kits: [kit, null], powers: [validPower(config?.power) ? config.power : kit, null],
      weapons: [weapon, 'tijolo'], map, arena: null, matchId: null};
  },
  join(state) {
    state.data.powers ??= [...state.data.kits];
    state.data.kits[1] = null;
    state.data.powers[1] = null;
    if (state.data.weapons) state.data.weapons[1] = 'tijolo';
  },
  onLeave(state, seat) {
    if (state.phase === 'lobby') {
      // Encerrar se o criador sair evita deslocar a escolha do outro assento.
      if (seat === 0) state.phase = 'closed';
      else {
        state.data.kits[1] = null;
        if (state.data.powers) state.data.powers[1] = null;
        if (state.data.weapons) state.data.weapons[1] = 'tijolo';
      }
    } else if (state.data.arena && state.data.arena.outcome === null) {
      state.data.arena.outcome = 'abandoned';
      startTurnClock(state.data, 0);
    }
  },
  tick(state, time) {
    const {data, players} = state;
    if (state.phase !== 'game' || data.arena?.outcome !== null || players.some(p => !p.online || p.left)
      || !Number.isFinite(time) || !data.deadline || time < data.deadline) return false;
    data.arena = passTurn(data.arena, 'timeout');
    startTurnClock(data, time, turnPresentation);
    return true;
  },
  command(state, seat, command, time) {
    const {data, players} = state;
    if (command.type === 'kit' && state.phase === 'lobby') {
      const power = command.power ?? command.kit;
      if (!validKit(command.kit) || !validPower(power)) throw Error('Escolha um personagem e um poder disponíveis.');
      if (command.weapon != null && !Object.hasOwn(WEAPONS, command.weapon)) throw Error('Escolha uma arma disponível.');
      data.powers ??= [...data.kits];
      data.kits[seat] = command.kit;
      data.powers[seat] = power;
      if (command.weapon != null) {
        data.weapons ??= ['tijolo', 'tijolo'];
        data.weapons[seat] = command.weapon;
      }
      return;
    }
    if (command.type === 'start' || command.type === 'rematch') {
      if (command.type === 'start' && (state.phase !== 'lobby' || players[seat].id !== state.leaderId))
        throw Error('Somente o líder pode iniciar no lobby.');
      if (players.length !== 2 || players.some(p => !p.online || p.left) || !data.kits.every(validKit))
        throw Error('Aguarde os dois jogadores escolherem um personagem.');
      const first = command.type === 'rematch' ? 1 - data.first : crypto.getRandomValues(new Uint8Array(1))[0] % 2;
      data.arena = newArena(data.kits, first, undefined, data.powers, data.map, data.weapons);
      data.first = data.arena.turn;
      data.matchId = crypto.randomUUID();
      startTurnClock(data, time);
      state.phase = 'game';
      return;
    }
    if (!['charge', 'cancelCharge', 'fire', 'pass'].includes(command.type) || state.phase !== 'game' || data.arena.turn !== seat
      || command.round !== data.matchId || players.some(p => !p.online || p.left)) throw Error('Aguarde sua vez.');
    if (data.deadline && time < data.unlockAt) throw Error('Aguarde o início da sua vez.');
    // A pausa desloca unlockAt e deadline juntos. Só a carga em curso pode usar o tempo adicional.
    const normalDeadline = data.unlockAt + turnDuration;
    if (command.type === 'charge') {
      if (!data.deadline || data.chargeId || !Number.isFinite(time) || time < normalDeadline - chargeWindow ||
        time >= normalDeadline || typeof command.chargeId !== 'string' ||
        !/^[a-f\d]{8}-(?:[a-f\d]{4}-){3}[a-f\d]{12}$/i.test(command.chargeId))
        throw Error('Não foi possível iniciar a carga.');
      data.chargeId = command.chargeId;
      data.deadline = Math.max(normalDeadline, time + chargeDuration + chargeDeliveryMargin);
      return;
    }
    if (command.type === 'cancelCharge') {
      if (!finishesCharge(data, command)) throw Error('Esta carga não está mais ativa.');
      if (time < normalDeadline) {
        delete data.chargeId;
        data.deadline = normalDeadline;
      } else {
        data.arena = passTurn(data.arena, 'timeout');
        startTurnClock(data, time, turnPresentation);
      }
      return;
    }
    if (command.type === 'fire' && (data.chargeId || command.chargeId != null) && !finishesCharge(data, command))
      throw Error('Esta carga não está mais ativa.');
    if (command.type === 'pass' && data.deadline && time >= normalDeadline) throw Error('Tempo encerrado.');
    data.arena = command.type === 'fire' ? fire(data.arena, command) : passTurn(data.arena);
    startTurnClock(data, time, turnPresentation);
  },
  over: state => state.data.arena?.outcome != null && state.data.arena.outcome !== 'abandoned',
  round: state => state.data.matchId,
  view: ({data}, _seat, time) => structuredClone({...data, powers: data.powers ?? data.kits, now: time}),
};
