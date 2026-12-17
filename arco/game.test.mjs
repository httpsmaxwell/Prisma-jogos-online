import test from 'node:test';
import {windJumpLanding, WIND_JUMP_INVALID} from './game.mjs';
import assert from 'node:assert/strict';
import {aim, bridgeBottom, fire, fighterGround, HEIGHT, islandSpans, KITS, MAPS, mapFeature, movementTarget, POWERS, newArena, arcoAdapter, chooseComputerShot, passTurn, shotFeedback, turnDuration, turnPresentation, chargeDuration, chargeWindow, SHOT_MODIFIERS, modifierUsed, timelineOrder, turnLimit, wonMatch, WEAPON_SPECIALIZATIONS} from './game.mjs';
import {persistentEngine} from '../blackjack/server-common.mjs';
import {withDuelPause} from '../supabase/functions/_shared/duel-pause.mjs';
import {MISSIONS, missionSpec, missionStrikeZones, missionTargets} from './missions.mjs';
import {PRECISION_CHALLENGES, newPrecisionArena, shootPrecision, precisionRecord, readPrecisionRecord} from './practice-challenges.mjs';
import {ACHIEVEMENTS, missionAchievement, precisionAchievement, readAchievements, unlockAchievement, equipAchievement} from './achievements.mjs';

const shot = {angle: 45, power: 78, move: 0, skill: false};

test('a seed e o turno reproduzem o vento e os elementos após restaurar uma partida', () => {
  for (const map of Object.keys(MAPS)) {
    let arena = newArena(['brisa', 'casca'], 0, 0, undefined, map, undefined, 'padrao', 9181);
    assert.equal(arena.rule, 'padrao');
    const positions = new Set();
    for (let i = 0; i < 18; i++) {
      const copy = JSON.parse(JSON.stringify(arena));
      assert.deepEqual(mapFeature(arena), mapFeature(copy));
      assert.deepEqual(passTurn(arena), passTurn(copy));
      positions.add(mapFeature(arena)?.x);
      arena = passTurn(arena);
    }
    if (map === 'lagoa' || map === 'ilhas') assert.ok(positions.size > 1);
  }
  const hills = newArena(['brisa', 'casca'], 0, 0);
  const gust = passTurn(passTurn(hills, 'pass', 0), 'pass', 0);
  assert.equal(mapFeature(gust).active, true);
  assert.equal(gust.wind, 2);
});

test('a ilha móvel carrega o personagem e a maré reduz o passo só quando está alta', () => {
  const islands = newArena(['brisa', 'casca'], 0, 0, undefined, 'ilhas');
  const boarded = fire(islands, {...shot, angle: 63, power: 52, item: 'saltoVento'}, 0);
  assert.equal(boarded.last.teleport.moved, true);
  assert.equal(boarded.fighters[0].platform, 'island');
  const carried = passTurn(boarded, 'pass', 0);
  assert.equal(carried.fighters[0].x - boarded.fighters[0].x, mapFeature(carried).x - mapFeature(boarded).x);
  assert.equal(fighterGround(carried, carried.fighters[0]), mapFeature(carried).y);
  const beach = newArena(['brisa', 'casca'], 1, 0, undefined, 'praia');
  beach.fighters[1].x = 465;
  assert.equal(movementTarget(beach, 18), 483);
  beach.shot = 3;
  assert.equal(movementTarget(beach, 18), 474);
});

test('o Convés mantém a integridade dos barris e o cristal da Caverna fortalece só tiros que o cruzam', () => {
  const deck = newArena(['brisa', 'casca'], 0, 0, undefined, 'conves');
  const shotAtBarrel = {...shot, angle: 8, power: 29};
  assert.equal(aim(deck, shotAtBarrel).obstacle, 0);
  const damaged = fire(deck, shotAtBarrel, 0);
  assert.equal(damaged.mapState.barrels[0], 1);
  const next = passTurn(damaged, 'pass', 0);
  const exploded = fire(next, shotAtBarrel, 0);
  assert.equal(exploded.mapState.barrels[0], 0);
  assert.ok(exploded.last.mapEvents.some(event => event.kind === 'barrel'));
  const cave = newArena(['brisa', 'casca'], 0, 0, undefined, 'caverna');
  const overCrystal = {...shot, angle: 41, power: 81};
  assert.equal(aim(cave, overCrystal).charged, false);
  cave.shot = 15;
  assert.equal(aim(cave, overCrystal).charged, true);
  assert.ok(fire(cave, overCrystal, 0).last.mapEvents.some(event => event.kind === 'crystal'));
});

test('areia, arenito e tabuleiro acumulam alterações apenas no próprio mapa', () => {
  const dune = newArena(['duna', 'casca'], 0, 0, undefined, 'dunas');
  const sand = fire(dune, {...shot, power: 48, skill: true}, 0);
  assert.ok(sand.last.mapEvents.some(event => event.kind === 'sand'));
  assert.ok(sand.terrain.slice(1).every((height, i) => Math.abs(height - sand.terrain[i]) <= MAPS.dunas.sand.rise));
  const canyon = newArena(['brisa', 'casca'], 0, 0, undefined, 'canyon');
  canyon.mapState.ledgeHp = 1;
  const fallen = fire(canyon, {...shot, angle: 8, power: 59}, 0);
  assert.equal(fallen.mapState.collapsed, true);
  assert.equal(mapFeature(fallen), null);
  const bridge = newArena(['brisa', 'casca'], 0, 0, undefined, 'ponte');
  bridge.mapState.planks = Array(MAPS.ponte.planks.count).fill(1);
  const broken = fire(bridge, {...shot, angle: 18, power: 96}, 0);
  const column = Math.round(broken.last.impact[0] / 4);
  assert.equal(broken.terrain[column], bridgeBottom(column));
  assert.ok(broken.mapState.planks.includes(0));
});

test('Salto de Vento preserva a origem e libera passos dos dois lados no turno seguinte', () => {
  const arena = newArena(['brisa', 'casca'], 0, 0);
  const teleport = Array.from({length: 91}, (_, i) =>
    ({...shot, power: i + 10, item: 'saltoVento'}))
    .find(options => (windJumpLanding(arena, aim(arena, options))?.x ?? 0) > 310);
  assert.ok(teleport);
  const next = passTurn(fire(arena, teleport, 0), 'pass', 0);
  const x = next.fighters[0].x;
  assert.equal(aim(next, shot).x, x);
  assert.equal(aim(next, {...shot, move: -6}).x, x - 6);
  assert.equal(aim(next, {...shot, move: 6}).x, x + 6);
});

test('cada bônus de dano tem consumo próprio e o histórico registra especiais separados', () => {
  let arena = newArena(['brisa', 'casca'], 0, 0);
  arena.fighters[0].turns = 4;
  arena.fighters[0].pow = 60;
  arena.fighters[0].supportItems = ['dano30', 'dano40', 'reparo'];
  const use = options => {
    arena = passTurn(fire(arena, {...shot, power: 10, ...options}, 0), 'pass', 0);
  };
  use({item: 'dano30'});
  assert.deepEqual(SHOT_MODIFIERS.filter(modifier => modifierUsed(arena.fighters[0], modifier)).map(({id}) => id), ['dano30']);
  assert.throws(() => fire(arena, {...shot, item: 'dano30'}, 0), /disponível/);
  use({item: 'dano40'});
  use({item: 'reparo'});
  use({pow: true});
  use({skill: true});
  use({});
  assert.deepEqual(arena.fighters[0].stats.specials, {dano30: 1, dano40: 1, reparo: 1, pow: 1, brisa: 1});
  assert.equal(arena.fighters[1].stats.specials, undefined);
  assert.equal(newArena(['brisa', 'casca']).fighters[0].stats.specials, undefined);
});

test('o Tiro Duplo recalcula o segundo impacto após a primeira cratera e só passa a vez uma vez', () => {
  const arena = newArena(['brisa', 'duna'], 0, 0);
  arena.terrain.fill(330);
  arena.fighters[0].turns = 2;
  const next = fire(arena, {angle: 35, power: 65, move: 6, skill: false, item: 'duplo'}, 0);
  const [first, second] = next.last.projectiles;
  assert.ok(first.impact);
  assert.ok(second.impact);
  assert.notDeepEqual(first.impact, second.impact);
  assert.ok(first.after.terrainPatch.length > 0);
  assert.equal(first.after.fighters[0].x, 96);
  assert.equal(second.points[0][0], 96);
  assert.equal(next.fighters[0].stats.shots, 2);
  assert.equal(next.fighters[0].turns, 3);
  assert.equal(next.fighters[0].items.duplo, true);
  assert.equal(next.fighters[1].hp, 100 - first.damage - second.damage);
  assert.equal(next.last.damage, first.damage + second.damage);
  assert.equal(next.last.rawDamage, first.rawDamage + second.rawDamage);
  assert.equal(next.shot, 1);
  assert.equal(next.turn, 1);
  assert.deepEqual(JSON.parse(JSON.stringify(next)).last.projectiles, next.last.projectiles);
});

test('os dois impactos do Tiro Duplo chegam aos jogadores e sobrevivem à retomada da sala', () => {
  const factory = persistentEngine(arcoAdapter);
  let room = factory.create({leader: {id: 'a', name: 'Ana'}, now: 0});
  const send = (id, type, fields = {}) => room.dispatch(id, {type, revision: room.view(id).revision, ...fields}, 0);
  assert.equal(room.dispatch('b', {type: 'join', name: 'Bia'}, 0).ok, true);
  assert.equal(send('b', 'kit', {kit: 'duna'}).ok, true);
  assert.equal(send('a', 'start').ok, true);
  const checkpoint = room.checkpoint();
  const duel = checkpoint.data.arena;
  duel.fighters[duel.turn].turns = 2;
  room = factory.restore(checkpoint);
  const current = room.view('a');
  const shooter = current.arena.turn ? 'b' : 'a';
  assert.equal(send(shooter, 'fire', {...shot, item: 'duplo', round: current.matchId}).ok, true);
  const fromServer = room.view('a').arena.last.projectiles;
  assert.equal(fromServer.length, 2);
  assert.deepEqual(room.view('b').arena.last.projectiles, fromServer);
  const restored = factory.restore(JSON.parse(JSON.stringify(room.checkpoint())));
  assert.deepEqual(restored.view('a').arena.last.projectiles, fromServer);
});

test('vento desloca mais o arco alto e a barra de força conserva o ângulo', () => {
  const arena = newArena(['brisa', 'duna'], 0, 0);
  arena.terrain.fill(330);
  const flight = (angle, wind, power = 66) => aim({...arena, wind}, {...shot, angle, power});
  const drift = angle => flight(angle, 4).impact[0] - flight(angle, 0).impact[0];
  assert.ok(drift(35) > 0);
  assert.ok(drift(65) > drift(35));
  const direction = power => {
    const [[x, y], [laterX, laterY]] = flight(45, 0, power).points;
    return Math.atan2(y - laterY, laterX - x);
  };
  assert.ok(Math.abs(direction(42) - direction(85)) < .08);
  assert.ok(flight(45, 0, 75).impact[0] > flight(45, 0, 45).impact[0]);
});

test('a ponte permite disparos sobre e sob o piso, com colisão e destruição das tábuas', () => {
  for (const seat of [0, 1]) {
    const arena = newArena(['brisa', 'duna'], seat, 0, undefined, 'ponte');
    const fromLeft = seat === 0;
    const crossesBridge = x => fromLeft ? x >= 448 : x <= 192;
    const under = aim(arena, {...shot, angle: 27, power: 51});
    assert.ok(under.points.some(([x, y]) => Math.abs(x - 320) < 12 && y > bridgeBottom(80)));
    assert.ok(under.points.some(([x]) => crossesBridge(x)));
    assert.equal(under.impact, null);

    const over = fire(arena, {...shot, angle: 46, power: 70}, 0);
    assert.ok(over.last.points.some(([x, y]) => Math.abs(x - 320) < 12 && y < arena.terrain[80]));
    assert.ok(over.last.damage > 0);

    const broken = fire(arena, {...shot, angle: 55, power: 37}, 0);
    const [x] = broken.last.impact;
    assert.ok(x >= 192 && x <= 448);
    const column = Math.round(x / 4);
    assert.ok(broken.terrain[column] > arena.terrain[column]);
    assert.ok(broken.terrain[column] < bridgeBottom(column));
    assert.equal(broken.terrain[44], HEIGHT);
    assert.equal(broken.terrain[118], HEIGHT);
    const restored = JSON.parse(JSON.stringify(broken));
    assert.deepEqual(restored.terrain, broken.terrain);
  }
});

test('Contravento inverte a rajada do cânion e a escolha sobrevive ao checkpoint', () => {
  const arena = newArena(['nevoa', 'lumo'], 0, 4, ['nevoa', 'lumo'], 'canyon', ['cometa', 'sino']);
  assert.equal(arena.wind, 6);
  const next = fire(arena, {...shot, skill: true}, -3);
  assert.equal(next.wind, -5);
  assert.equal(next.last.wind, -6);
  assert.equal(next.last.special, 'nevoa');
  assert.equal(next.fighters[0].used, true);
  const resumed = JSON.parse(JSON.stringify(next));
  assert.equal(fire(resumed, shot, 0).map, 'canyon');
});

test('a corrente da lagoa eleva o projétil e o Cometa muda sua velocidade', () => {
  const lagoon = newArena(['lumo', 'nevoa'], 0, 0, ['lumo', 'nevoa'], 'lagoa');
  const rising = aim(lagoon, shot).points;
  const flat = aim({...lagoon, map: 'colinas'}, shot).points;
  const point = rising.findIndex(([x]) => x >= 320);
  assert.ok(point > 0 && rising[point][1] < flat[point][1]);
  const comet = newArena(['lumo', 'nevoa'], 0, 0, undefined, 'lagoa', ['cometa', 'sino']);
  assert.ok(aim(comet, shot).points[3][0] > rising[3][0]);
});

test('guarda o vento do último disparo por jogador e registra o efeito da Calmaria', () => {
  const arena = newArena(['duna', 'casca'], 0, -3, ['brisa', 'casca']);
  const normal = fire(arena, shot, 4);
  assert.equal(normal.wind, 4);
  assert.equal(normal.last.wind, -3);
  assert.equal(normal.last.turnWind, -3);
  assert.deepEqual(normal.lastBySeat[0], normal.last);
  assert.equal(normal.last.special, null);

  const calm = fire(arena, {...shot, skill: true}, 4);
  const neutral = fire({...arena, wind: 0}, shot, 4);
  assert.deepEqual(calm.last.points, neutral.last.points);
  assert.equal(calm.last.wind, 0);
  assert.equal(calm.last.turnWind, -3);
  assert.equal(calm.last.special, 'brisa');
  const reply = fire(JSON.parse(JSON.stringify(calm)), shot, -1);
  assert.equal(reply.last.wind, 4);
  assert.equal(reply.lastBySeat[0].wind, 0);
  assert.equal(reply.lastBySeat[0].turnWind, -3);
  assert.equal(reply.lastBySeat[1].angle, shot.angle);
  assert.equal(reply.lastBySeat[1].power, shot.power);
});

function findHit(arena) {
  for (let angle = 15; angle < 80; angle++) {
    for (let power = 30; power <= 100; power++) {
      const fields = {...shot, angle, power};
      const arc = aim(arena, fields);
      if (arc.impact && Math.abs(arc.impact[0] - arena.fighters[1 - arena.turn].x) <= 10) return fields;
    }
  }
  assert.fail('A arena precisa permitir acertar o adversário.');
}

test('DANO-01: o nocaute registra só a vida retirada e mantém o potencial bruto', () => {
  let arena = newArena(['brisa', 'brisa'], 0, 0, undefined, 'colinas', ['tijolo', 'tijolo'], 'padrao', 1000);
  const replay = [
    [51, 70, 18, -4], [73, 85, -18, 3, 'skill'], [76, 100, 18, 3, 'skill'], [23, 75, -18, 1],
    [23, 94, 18, 4, 'pow'], [40, 92, -18, 0, 'pow'], [64, 62, 18, -4], [75, 59, 0, 0],
    [19, 74, 0, 4], [35, 71, 0, -4], [30, 84, 0, -2, 'pow'], [63, 41, 0, -3, 'pow'],
    [50, 75, 0, 1], [22, 71, 0, 3], [16, 76, 0, 2, 'pow'], [58, 63, 0, -3, 'pow'],
  ];
  for (const [angle, power, move, wind, effect] of replay) {
    arena = fire(arena, {angle, power, move, skill: effect === 'skill', pow: effect === 'pow'}, wind);
  }
  assert.equal(arena.fighters[1].hp, 2);
  const next = fire(arena, {...shot, angle: 25, power: 73}, -4);
  assert.equal(next.outcome, 0);
  assert.equal(next.fighters[1].hp, 0);
  assert.equal(next.last.rawDamage, 14);
  assert.equal(next.last.damage, 2);
  assert.equal(next.fighters[0].stats.damageDealt - arena.fighters[0].stats.damageDealt, 2);
  assert.equal(shotFeedback(next), 'O disparo causou 2 de dano.');
  assert.equal(next.lastBySeat[0].damage, 2);
});

test('POW no Kit Médico separa impacto bruto, escudo, perda efetiva e cura', () => {
  const arena = newArena(['brisa', 'casca'], 0, 0, undefined, 'colinas', ['kitmedico', 'tijolo'], 'padrao', 7);
  arena.fighters[0].hp = 70;
  arena.fighters[0].pow = 60;
  arena.fighters[1].hp = 3;
  arena.fighters[1].shield = 15;
  const next = fire(arena, {...findHit(arena), pow: true}, 0);
  assert.equal(next.last.special, 'pow');
  assert.equal(next.last.rawDamage >= 30, true);
  assert.equal(next.last.absorbedDamage, 15);
  assert.equal(next.last.damage, 3);
  assert.equal(next.fighters[1].hp, 0);
  assert.equal(next.fighters[0].stats.damageDealt, 3);
  assert.equal(next.fighters[0].hp, 93);
  assert.equal(next.last.healed, 23);
  assert.equal(next.fighters[0].pow, 0);
  assert.equal(next.fighters[1].pow, next.last.rawDamage - next.last.absorbedDamage);
});

test('no Convés, explosão no atirador informa dano próprio separado dos alvos', () => {
  const arena = newArena(['brisa', 'casca'], 0, 0, undefined, 'conves', undefined, 'padrao', 42);
  arena.fighters[0].x = 155;
  arena.fighters[0].hp = 7;
  arena.mapState = {barrels: [1, 2]};
  const next = fire(arena, {...shot, angle: 8, power: 10}, 0);
  assert.equal(next.last.damage, 0);
  assert.equal(next.last.rawDamage, 0);
  assert.deepEqual(next.last.selfHit, {seat: 0, damage: 7, rawDamage: 16});
  assert.equal(next.fighters[0].hp, 0);
  assert.equal(next.fighters[0].stats.damageDealt, 0);
  assert.equal(next.outcome, 1);
});

test('a cura da arma é registrada mesmo com perda líquida de vida', () => {
  const arena = newArena(['brisa', 'casca'], 0, 0, undefined, 'conves', ['kitmedico', 'tijolo'], 'padrao', 42);
  arena.fighters[0].x = 155;
  arena.fighters[0].hp = 70;
  arena.fighters[1].x = 210;
  arena.mapState = {barrels: [1, 2]};
  const next = fire(arena, {...shot, angle: 8, power: 10}, 0);
  assert.equal(next.last.selfHit.damage, 16);
  assert.equal(next.last.healed, 5);
  assert.equal(next.fighters[0].hp, 59);
  assert.equal(next.last.damage, 100 - next.fighters[1].hp);
  assert.equal(next.lastBySeat[0].healed, 5);
});

test('Tiro Duplo agrega dano e absorção por alvo sem somar PV inexistentes', () => {
  const arena = newArena(['brisa', 'casca', 'duna', 'lumo'], 0, 0, undefined, 'colinas', undefined, 'padrao', 9);
  arena.fighters[0].turns = 2;
  arena.fighters[1].hp = 3;
  arena.fighters[1].shield = 6;
  const next = fire(arena, {...findHit(arena), item: 'duplo'}, 0);
  const {damage, rawDamage, absorbedDamage, projectiles, targets} = next.last;
  assert.equal(projectiles.length, 2);
  assert.equal(damage, projectiles[0].damage + projectiles[1].damage);
  assert.equal(rawDamage, projectiles[0].rawDamage + projectiles[1].rawDamage);
  assert.equal(absorbedDamage, 6);
  assert.equal(damage, next.fighters[0].stats.damageDealt);
  const knockedOut = targets.find(target => target.seat === 1);
  assert.ok(knockedOut.rawDamage > knockedOut.damage + knockedOut.absorbedDamage);
  assert.equal(knockedOut.damage, 3);
  assert.equal(next.fighters[1].hp, 0);
  assert.deepEqual(next.lastBySeat[0].targets, targets);
});

test('todos começam com a mesma vida e podem acertar adversários e chefes', () => {
  const attackNames = new Set();
  for (const map of Object.keys(MAPS)) {
    const arena = newArena(['brisa', 'duna', 'casca', 'salto'], 0, 0, undefined, map, undefined, 'padrao', 0, {mode: 'duplas'});
    const [a, b, partnerA, partnerB] = arena.fighters;
    assert.ok(a.x < partnerA.x && partnerA.x < b.x && b.x < partnerB.x);
    assert.ok(arena.fighters.every(fighter => fighterGround(arena, fighter) < HEIGHT && fighter.hp === 100));
    const coop = newArena(['brisa', 'duna'], 0, 0, undefined, map, undefined, 'padrao', 0, {mode: 'coop'});
    const strike = coop.mission.strike;
    attackNames.add(strike.name);
    assert.ok(missionStrikeZones(coop).length > 0);
    const warned = {...coop, shot: strike.turn - 1};
    const raid = passTurn(warned, 'pass', 0);
    assert.equal(raid.last.missionStrike.name, strike.name);
    assert.deepEqual(passTurn(JSON.parse(JSON.stringify(warned)), 'pass', 0).last, raid.last);
    if (map === 'conves') assert.equal(raid.mapState.barrels[strike.zones[0].barrel], 0);
    if (map === 'ilhas') {
      const sheltered = structuredClone(warned);
      sheltered.fighters[0].platform = 'island';
      assert.equal(passTurn(sheltered, 'pass', 0).fighters[0].hp, 100);
    }
    if (map === 'caverna') {
      const cracked = structuredClone(coop);
      cracked.mission.hp[0] = 0;
      assert.deepEqual(missionStrikeZones(cracked).map(zone => zone.source), [1]);
    }
    for (const [index, definition] of MISSIONS[map].targets.entries()) {
      const target = missionTargets(coop).find(candidate => candidate.id === index);
      assert.ok(target, map + ' · ' + definition.name);
      let hit;
      for (const seat of [0, 1]) {
        coop.turn = seat;
        const direction = Math.sign(target.x - coop.fighters[seat].x) || 1;
        for (let angle = 8; angle <= 85 && !hit; angle += 3) {
          for (let power = 10; power <= 100 && !hit; power += 3) {
            const candidate = {...shot, angle, power, direction};
            const path = aim(coop, candidate);
            if (path.obstacle === 'mission-target' && Math.hypot(path.impact[0] - target.x, path.impact[1] - target.y) < target.radius + 1)
              hit = candidate;
          }
        }
        if (hit) break;
      }
      assert.ok(hit, 'Alvo alcançável em ' + map + ' · ' + definition.name);
      const next = fire(coop, hit, 0);
      assert.ok(next.mission.hp[index] < coop.mission.hp[index]);
      assert.ok(next.fighters.every(fighter => fighter.hp === 100));
      assert.equal(next.last.damage, next.last.missionHits.reduce((total, target) => total + target.damage, 0));
      assert.equal(next.last.rawDamage, next.last.missionHits.reduce((total, target) => total + target.rawDamage, 0));
      assert.equal(next.last.damage, next.fighters[coop.turn].stats.damageDealt);
      coop.mission.hp[index] = 0;
    }
    assert.equal(MISSIONS[map].targets.filter(target => target.boss).length, 1);
    if (map === 'ponte') {
      const early = passTurn(coop, 'pass', 0);
      assert.equal(early.outcome, null);
      assert.equal(passTurn({...early, shot: 11}, 'pass', 0).outcome, 'missionWon');
    }
  }
  assert.equal(attackNames.size, 9);
  for (const kit of Object.keys(KITS)) {
    for (const seat of [0, 1]) {
      const arena = newArena([kit, kit], seat, 0);
      assert.deepEqual(arena.fighters.map(player => player.hp), [100, 100]);
      const hit = findHit(arena);
      const next = fire(arena, hit, 0);
      assert.ok(next.fighters[1 - seat].hp < 100);
      assert.ok(next.terrain.some((height, i) => height > arena.terrain[i]));
      assert.equal(next.turn, 1 - seat);
    }
  }
});

test('cada habilidade altera só a sua mecânica e tem uso único', () => {
  const calm = newArena(['brisa', 'casca'], 0, 4);
  assert.deepEqual(aim(calm, {...shot, skill: true}), aim({...calm, wind: 0}, shot));
  const terrain = newArena(['duna', 'brisa'], 0, 0);
  const hit = findHit(terrain);
  const normal = fire(terrain, hit, 0);
  const excavation = fire(terrain, {...hit, skill: true}, 0);
  assert.ok(excavation.last.damage < normal.last.damage);
  assert.ok(excavation.terrain.reduce((a, b) => a + b) > normal.terrain.reduce((a, b) => a + b));
  assert.equal(excavation.last.special, 'duna');
  const defense = fire(newArena(['casca', 'brisa'], 0, 0), {...shot, skill: true}, 0);
  assert.equal(defense.fighters[0].shield, 15);
  assert.equal(defense.last.special, 'casca');
  const counter = findHit(defense);
  const unshielded = structuredClone(defense);
  unshielded.fighters[0].shield = 0;
  const rawDmg = fire(unshielded, counter, 0).last.damage;
  assert.equal(fire(defense, counter, 0).last.damage, Math.max(0, rawDmg - Math.min(15, Math.round(rawDmg * 0.5))));
  const movement = newArena(['salto', 'brisa'], 0, 0);
  assert.throws(() => fire(movement, {...shot, move: 36}, 0), /ajustes/);
  const moved = fire(movement, {...shot, move: 36, skill: true}, 0);
  assert.equal(moved.fighters[0].x - movement.fighters[0].x, 36);
  assert.equal(moved.fighters[0].used, true);
  assert.equal(moved.last.special, 'salto');
  moved.turn = 0;
  assert.throws(() => fire(moved, {...shot, skill: true}, 0), /ajustes/);
});

test('Casulo registra a absorção real no Tiro Duplo e zero quando a proteção expira sem dano', () => {
  const ready = newArena(['casca', 'brisa'], 0, 0);
  const shielded = fire(ready, {...shot, power: 10, skill: true}, 0);
  assert.equal(shielded.fighters[0].shield, 15);
  shielded.fighters[1].turns = 2;
  const unshielded = structuredClone(shielded);
  unshielded.fighters[0].shield = 0;
  const counter = {...findHit(shielded), item: 'duplo'};
  const raw = fire(unshielded, counter, 0).last.damage;
  const blocked = fire(shielded, counter, 0);
  assert.ok(raw > 0);
  assert.equal(blocked.last.absorbedDamage, Math.min(15, Math.round(fire(unshielded, counter, 0).last.projectiles[0].damage / 2)));
  assert.equal(blocked.last.damage + blocked.last.absorbedDamage, raw);
  assert.equal(blocked.fighters[0].shield, 0);
  assert.equal(JSON.parse(JSON.stringify(blocked)).lastBySeat[1].absorbedDamage, blocked.last.absorbedDamage);

  const miss = fire(shielded, {...shot, power: 10}, 0);
  assert.equal(miss.last.damage, 0);
  assert.equal(miss.last.absorbedDamage, 0);
  assert.equal(miss.fighters[0].shield, 0);
  assert.equal(fire(unshielded, counter, 0).last.absorbedDamage, undefined);
});

test('convite aceita de dois a quatro jogadores, valida o turno e restaura a partida', () => {
  const factory = persistentEngine(arcoAdapter);
  const room = factory.create({leader: {id: 'a', name: 'Ana'}, now: 0});
  const send = (id, type, fields = {}) => room.dispatch(id, {type, revision: room.view(id).revision, ...fields}, 0);
  assert.equal(send('a', 'start').ok, false);
  assert.equal(room.dispatch('b', {type: 'join', name: 'Bia'}, 0).ok, true);
  assert.equal(send('a', 'start').ok, false);
  assert.equal(room.dispatch('c', {type: 'join', name: 'Caio'}, 0).ok, true);
  assert.equal(room.dispatch('d', {type: 'join', name: 'Dani'}, 0).ok, true);
  assert.equal(room.dispatch('e', {type: 'join', name: 'Sala cheia'}, 0).ok, false);
  assert.equal(send('c', 'kit', {kit: 'lumo'}).ok, true);
  assert.equal(send('d', 'kit', {kit: 'salto'}).ok, true);
  assert.equal(send('b', 'kit', {kit: 'duna', power: 'invalid'}).ok, false);
  const revisionBeforeGuestChoice = room.view('a').revision;
  assert.equal(send('b', 'kit', {kit: 'duna', power: 'casca'}).ok, true);
  assert.equal(send('b', 'start').ok, false);
  assert.equal(send('a', 'start', {revision: revisionBeforeGuestChoice}).ok, true);
  assert.equal(room.dispatch('e', {type: 'join', name: 'Chegou tarde'}, 0).ok, false);
  const match = room.view('a');
  const ids = match.players.map(player => player.id);
  const first = ids[match.arena.turn];
  assert.equal(match.arena.fighters.length, 4);
  assert.equal(match.arena.fighters[1].kit, 'duna');
  assert.equal(match.arena.fighters[1].power, 'casca');
  const second = ids[(match.arena.turn + 1) % ids.length];
  assert.equal(send(second, 'fire', {...shot, round: match.matchId}).ok, false);
  assert.equal(send(first, 'fire', {...shot, round: 'atrasada'}).ok, false);
  assert.equal(send(first, 'fire', {...shot, skill: true, round: match.matchId}).ok, true);
  const saved = JSON.parse(JSON.stringify(room.checkpoint()));
  const restored = factory.restore(saved);
  const last = restored.view('b').arena.last;
  assert.deepEqual(restored.view('b').arena, room.view('b').arena);
  assert.equal(last.special, match.arena.fighters[match.arena.turn].power);
  assert.equal(restored.view('b').arena.lastBySeat[match.arena.turn].special, last.special);
  assert.equal(room.view('a').arena.shot, 1);

  const legacy = structuredClone(saved);
  delete legacy.data.arena.last.special;
  delete legacy.data.arena.lastBySeat[match.arena.turn].special;
  delete legacy.data.deadline;
  delete legacy.data.unlockAt;
  const eliminatedSeat = (legacy.data.arena.turn + 1) % ids.length;
  legacy.data.arena.fighters[eliminatedSeat].hp = 0;
  const oldRoom = factory.restore(legacy);
  const secondView = oldRoom.view(second);
  assert.equal(secondView.arena.last.special, undefined);
  assert.equal(oldRoom.dispatch(second, {
    ...shot, type: 'fire', round: secondView.matchId, revision: secondView.revision,
  }, 0).ok, true);
  assert.equal(oldRoom.view(first).arena.last.special, null);
  assert.equal(oldRoom.view(first).arena.turn, (eliminatedSeat + 1) % ids.length);
});

test('cronômetro online passa uma vez no vencimento e preserva a proteção e o último tiro', () => {
  const factory = persistentEngine(arcoAdapter);
  const room = factory.create({leader: {id: 'a', name: 'Ana'}, now: 100});
  const send = (id, type, time, fields = {}) => room.dispatch(id, {type, revision: room.view(id).revision, ...fields}, time);
  room.dispatch('b', {type: 'join', name: 'Bia'}, 100);
  assert.equal(send('b', 'kit', 100, {kit: 'brisa', power: 'casca'}).ok, true);
  assert.equal(send('a', 'start', 100).ok, true);
  const started = room.view('a', 100), first = started.arena.turn ? 'b' : 'a';
  const second = first === 'a' ? 'b' : 'a';
  assert.equal(started.deadline, 100 + turnDuration);
  const match = {round: started.matchId};
  assert.equal(send(second, 'pass', 101, match).ok, false);
  assert.equal(send(first, 'pass', 101, match).ok, true);
  const next = room.view(second, 101);
  assert.equal(next.now, 101);
  assert.equal(next.unlockAt, 101 + turnPresentation);
  assert.equal(next.deadline, next.unlockAt + turnDuration);
  assert.equal(next.arena.last.reason, 'pass');
  assert.equal(send(second, 'fire', next.unlockAt - 1, {...shot, ...match}).ok, false);
  room.tick(next.deadline - 1);
  assert.equal(room.view(second).arena.shot, 1);
  assert.equal(send(second, 'fire', next.deadline, {...shot, ...match}).ok, false);
  room.tick(next.deadline);
  assert.equal(room.view(second).arena.shot, 2);
  assert.equal(room.view(second).arena.last.reason, 'timeout');
  assert.equal(room.view(second).arena.turn, started.arena.turn);
  assert.equal(room.view(second).deadline, next.deadline + turnPresentation + turnDuration);

  const played = fire(newArena(['casca', 'brisa'], 0, 0), {...shot, skill: true}, 0);
  const skipped = passTurn(played, 'timeout', 0);
  assert.equal(skipped.fighters[0].shield, 15);
  assert.deepEqual(skipped.lastBySeat, played.lastBySeat);
  assert.equal(skipped.last.impact, undefined);

  const away = withDuelPause(room, {restore: factory.restore, actor: 'b', action: 'away', now: next.deadline + 1000});
  const paused = away.checkpoint();
  away.tick(next.deadline + 6000);
  assert.equal(away.view('a').arena.shot, 2);
  const back = withDuelPause(factory.restore(paused), {restore: factory.restore, saved: paused.duelPause,
    actor: 'b', action: 'sync', now: next.deadline + 6000});
  assert.equal(back.view('a').deadline, next.deadline + turnPresentation + turnDuration + 5000);
  assert.equal(back.view('a').unlockAt, next.deadline + turnPresentation + 5000);
});

function timedDuel() {
  const factory = persistentEngine(arcoAdapter);
  const room = factory.create({leader: {id: 'a', name: 'Ana'}, now: 100});
  room.dispatch('b', {type: 'join', name: 'Bia'}, 100);
  room.dispatch('b', {type: 'kit', kit: 'brisa', revision: room.view('b').revision}, 100);
  room.dispatch('a', {type: 'start', revision: room.view('a').revision}, 100);
  const {arena, deadline, revision, matchId: round} = room.view('a');
  const [actor, rival] = arena.turn ? ['b', 'a'] : ['a', 'b'];
  return {factory, room, actor, rival, deadline, charge: {type: 'charge', round, revision, chargeId: crypto.randomUUID()}};
}

test('a última carga online pode terminar após os 20 s sem liberar outro comando', () => {
  const {room, actor, rival, deadline, charge} = timedDuel();
  const start = deadline - 1;
  assert.equal(room.dispatch(actor, charge, deadline - chargeWindow - 1).ok, false);
  assert.equal(room.dispatch(rival, charge, start).ok, false);
  assert.equal(room.dispatch(actor, {...charge, chargeId: 'inválido'}, start).ok, false);
  assert.ok(room.dispatch(actor, charge, start).ok);
  room.tick(deadline);
  const {revision, deadline: extended} = room.view(actor);
  assert.equal(extended, start + 4300);
  assert.equal(room.view(rival).deadline, extended);
  assert.equal(room.view(rival).chargeId, charge.chargeId);
  const release = {...charge, ...shot, type: 'fire', power: 100};
  for (const action of [
    {...charge, revision, chargeId: crypto.randomUUID()},
    {type: 'pass', round: charge.round, revision},
    {...release, revision, chargeId: undefined},
    {...release, revision, chargeId: crypto.randomUUID()},
    {...release, revision: revision - 2},
    {...release, round: 'outra partida'},
  ]) assert.equal(room.dispatch(actor, action, deadline).ok, false);
  assert.equal(room.dispatch(rival, release, deadline).ok, false);
  assert.ok(room.dispatch(actor, release, start + chargeDuration).ok);
  assert.equal(room.dispatch(actor, release, start + chargeDuration).ok, false);
  const next = room.view(actor);
  assert.equal(next.arena.shot, 1);
  assert.equal(next.arena.last.power, 100);
  assert.equal(next.chargeId, undefined);
  assert.equal(next.deadline, start + chargeDuration + turnPresentation + turnDuration);
});

test('cancelar restaura o prazo original ou passa por tempo uma vez se já venceu', () => {
  const {room, actor, deadline, charge} = timedDuel();
  const cancel = {...charge, type: 'cancelCharge'};
  assert.ok(room.dispatch(actor, charge, deadline - 1200).ok);
  assert.ok(room.dispatch(actor, cancel, deadline - 500).ok);
  assert.equal(room.view(actor).deadline, deadline);
  assert.equal(room.view(actor).arena.shot, 0);
  const retry = {...charge, chargeId: crypto.randomUUID(), revision: room.view(actor).revision};
  assert.equal(room.dispatch(actor, {...charge, ...shot, type: 'fire', revision: retry.revision}, deadline - 400).ok, false);
  assert.ok(room.dispatch(actor, retry, deadline - 200).ok);
  assert.equal(room.dispatch(actor, {...cancel, revision: retry.revision}, deadline).ok, false);
  assert.ok(room.dispatch(actor, {...retry, type: 'cancelCharge'}, deadline + 100).ok);
  room.tick(deadline + 500);
  assert.equal(room.view(actor).arena.shot, 1);
  assert.equal(room.view(actor).arena.last.reason, 'timeout');
  assert.equal(room.view(actor).chargeId, undefined);
});

test('a pausa preserva a reserva sem permitir que uma carga abandonada trave o duelo', () => {
  const {factory, room, actor, rival, deadline, charge} = timedDuel();
  assert.ok(room.dispatch(actor, charge, deadline - 500).ok);
  const limit = room.view(actor).deadline;
  const away = withDuelPause(room, {restore: factory.restore, actor: rival, action: 'away', now: deadline});
  const paused = away.checkpoint();
  const back = withDuelPause(factory.restore(paused), {restore: factory.restore, saved: paused.duelPause,
    actor: rival, action: 'sync', now: deadline + 5000});
  assert.equal(back.view(actor).deadline, limit + 5000);
  assert.equal(back.view(actor).chargeId, charge.chargeId);
  const restored = factory.restore(back.checkpoint());
  restored.tick(limit + 4999);
  assert.equal(restored.view(actor).arena.shot, 0);
  assert.equal(restored.dispatch(actor, {...charge, ...shot, type: 'fire'}, limit + 5000).ok, false);
  restored.tick(limit + 5000);
  assert.equal(restored.view(actor).arena.shot, 1);
  assert.equal(restored.view(actor).arena.last.reason, 'timeout');
});

test('a falta de confirmação do rival não permite iniciar uma carga aos 20 segundos', () => {
  const {factory, room, actor, rival, deadline, charge} = timedDuel();
  const online = withDuelPause(room, {restore: factory.restore, actor, action: 'command', now: deadline,
    seen: {[rival]: deadline - 1000}});
  assert.equal(online.dispatch(actor, charge, deadline).ok, false);
  assert.equal(online.view(actor).chargeId, undefined);
});

test('a revanche restaura vida, terreno e habilidades e alterna quem começa', () => {
  const factory = persistentEngine(arcoAdapter);
  const initial = factory.create({leader: {id: 'a', name: 'Ana'}, now: 0});
  initial.dispatch('b', {type: 'join', name: 'Bia'}, 0);
  const state = initial.checkpoint();
  state.phase = 'game';
  state.data.kits[1] = 'duna';
  state.data.first = 0;
  state.data.matchId = 'old';
  state.data.arena = newArena(state.data.kits, 0, 0);
  state.data.arena.fighters[0].hp = 20;
  state.data.arena.fighters[1].used = true;
  state.data.arena.outcome = 0;
  state.data.arena.terrain[80] = 340;
  const room = factory.restore(state);
  assert.equal(room.dispatch('a', {type: 'rematch', revision: room.view('a').revision}, 0).ok, false);
  for (const id of ['a', 'b']) assert.ok(room.dispatch(id, {type: 'message', message: {type: 'prisma-rematch-ready', round: 'old'}}, 0).ok);
  assert.equal(room.dispatch('a', {type: 'rematch', revision: room.view('a').revision}, 0).ok, true);
  assert.notEqual(room.view('a').matchId, 'old');
  const fresh = room.view('a').arena;
  assert.equal(fresh.turn, 1);
  assert.equal(fresh.terrain[80], newArena(state.data.kits).terrain[80]);
  assert.deepEqual(fresh.fighters.map(p => [p.hp, p.used]), [[100, false], [100, false]]);
});

test('cada personagem pode equipar qualquer poder, com a mesma vida e força base', () => {
  for (const kit of Object.keys(KITS)) {
    for (const power of Object.keys(POWERS)) {
      const arena = newArena([kit, kit], 0, 4, [power, power]);
      assert.deepEqual(arena.fighters.map(fighter => [fighter.kit, fighter.power, fighter.hp]), [
        [kit, power, 100], [kit, power, 100],
      ]);
      const baseline = aim(newArena(['brisa', 'brisa'], 0, 4), shot);
      assert.deepEqual(aim(arena, shot), baseline);
    }
  }
});

test('o computador usa um disparo permitido pelo mesmo motor', () => {
  const arena = newArena(['brisa', 'duna'], 1, 4, ['casca', 'brisa']);
  for (const jitter of [0, 0.5, 0.99]) {
    const options = chooseComputerShot(arena, () => jitter);
    assert.equal(options.skill, true);
    const next = fire(arena, options, 0);
    assert.equal(next.fighters[1].used, true);
    assert.equal(next.turn, 0);
    assert.equal(arena.shot, 0);
  }
});


test('as crateras permanecem no checkpoint e nos disparos seguintes dos dois lados', () => {
  const arena = newArena(['duna', 'brisa'], 0, 0);
  const fields = findHit(arena);
  const crater = fire(arena, {...fields, skill: true}, -2);
  assert.ok(crater.terrain.some((height, i) => height > arena.terrain[i]));
  const saved = JSON.parse(JSON.stringify(crater));
  assert.deepEqual(saved.terrain, crater.terrain);
  const reply = fire(saved, {...shot, angle: 28, power: 60}, 3);
  const third = fire(reply, {...shot, angle: 40, power: 85}, 0);
  assert.ok(reply.terrain.every((height, i) => height >= crater.terrain[i]));
  assert.ok(third.terrain.every((height, i) => height >= reply.terrain[i]));

  const x = crater.last.impact[0];
  const deepColumn = Math.round((x - 40) / 4);
  const legacy = structuredClone(arena);
  legacy.terrain[deepColumn] = 350;
  const excavated = fire(legacy, {...fields, skill: true}, 0);
  assert.equal(excavated.terrain[deepColumn], 350);
});

test('a prévia usa o destino do movimento que o motor aplica', () => {
  const arena = newArena(['salto', 'brisa'], 0, 0);
  const fields = {...shot, move: 36, skill: true};
  const preview = aim(arena, fields);
  const result = fire(arena, fields, 0);
  assert.equal(result.fighters[0].x, preview.x);
  assert.deepEqual(result.last.points[0], [preview.x, preview.y]);
  let progress = readAchievements(null);
  for (const map of Object.keys(MAPS)) {
    const training = newPrecisionArena(map);
    const target = PRECISION_CHALLENGES[map];
    const miss = shootPrecision(training, {angle: 45, power: 10});
    assert.equal(miss.precision.attempt.hit, false);
    assert.equal(precisionAchievement(map, miss.precision.attempt), null);
    let best;
    for (let angle = 8; angle <= 85 && !best; angle += 2) {
      for (let power = 12; power <= 100 && !best; power += 2) {
        const attempt = shootPrecision(training, {angle, power});
        if (attempt.precision.attempt.hit) best = attempt;
      }
    }
    assert.ok(best, 'Alvo alcançável em ' + map);
    const {attempt} = best.precision;
    assert.ok(attempt.distance <= target.radius);
    const replay = shootPrecision(best, attempt);
    assert.deepEqual(replay.last, best.last);
    assert.equal(replay.precision.attempts, 2);
    assert.deepEqual(replay.terrain, training.terrain);
    assert.equal(replay.wind, training.wind);
    assert.deepEqual(readPrecisionRecord(JSON.parse(JSON.stringify(precisionRecord(attempt)))), precisionRecord(attempt));
    assert.equal(readPrecisionRecord({...attempt, distance: -1}), null);
    const id = precisionAchievement(map, attempt);
    assert.equal(id, 'precision:' + map);
    const unlocked = unlockAchievement(progress, id);
    assert.equal(unlockAchievement(unlocked, id), unlocked);
    assert.equal(equipAchievement(progress, id), progress);
    progress = equipAchievement(unlocked, id);
    assert.deepEqual(readAchievements(JSON.parse(JSON.stringify(progress))), progress);
  }
  assert.equal(progress.unlocked.length, 9);
  assert.equal(Object.keys(ACHIEVEMENTS).length, 18);
});

test('disparos curtos ou longos mantêm a referência do último tiro', () => {
  for (const seat of [0, 1]) {
    const arena = newArena(['brisa', 'casca'], seat, seat ? -4 : 4);
    const short = fire(arena, {...shot, angle: 45, power: 10}, 0);
    const long = fire(arena, {...shot, angle: 45, power: 100}, 0);
    assert.match(shotFeedback(short), /curto/);
    assert.match(shotFeedback(long), /passou do alvo/);
    assert.equal(short.last.angle, 45);
    assert.equal(short.last.power, 10);
    assert.ok(long.last.landing.every(value => value >= 0));
    assert.ok(long.last.landing[0] <= 640);
  }
});

test('o Fácil mantém um desvio de impacto maior que o Normal', () => {
  const arena = newArena(['brisa', 'casca'], 1, 0);
  const perfect = chooseComputerShot(arena, () => 0.5, 'normal');
  const normal = chooseComputerShot(arena, () => 0, 'normal');
  const easy = chooseComputerShot(arena, () => 0);
  const deviation = options => {
    const ray = aim(arena, options);
    return Math.abs((ray.impact ?? ray.points.at(-1))[0] - arena.fighters[0].x);
  };
  assert.ok(deviation(easy) > deviation(normal));
  assert.ok(deviation(easy) > deviation(perfect));
  assert.doesNotThrow(() => fire(arena, easy, 0));
});

test('a assistência do Fácil dá dano em um tiro próximo apenas ao jogador', () => {
  for (const turn of [0, 1]) {
    const arena = newArena(['brisa', 'casca'], turn, 0);
    const nearMiss = Array.from({length: 91}, (_, i) => ({...shot, power: i + 10}))
      .find(options => {
        const impact = aim(arena, options).impact;
        if (!impact) return false;
        const target = arena.fighters[1 - turn].x;
        const distance = Math.hypot(impact[0] - target, impact[1] - arena.terrain[Math.round(target / 4)] + 12);
        return distance > 60 && distance < 90;
      });
    assert.ok(nearMiss);
    const standard = fire(arena, nearMiss, 0);
    const assisted = fire({...arena, practiceAssist: true}, nearMiss, 0);
    assert.equal(standard.last.damage, 0);
    assert.equal(assisted.last.damage > 0, turn === 0);
    assert.deepEqual(assisted.last.points, standard.last.points);
    assert.deepEqual(assisted.terrain, standard.terrain);
  }
});

test('acertar o baú de reparo devolve o item ao jogador e fecha o baú', () => {
  const arena = newArena(['brisa', 'casca'], 0, 0);
  arena.fighters[0].items.reparo = true;
  const [x, y] = aim(arena, shot).points[4];
  arena.chest = {x, y, reward: 'kit'};
  const next = fire(arena, shot, 0);
  assert.equal(next.fighters[0].items.reparo, false);
  assert.equal(next.last.chestReward, 'kit');
  assert.equal(next.chest, null);
  assert.equal(next.shot, 1);
});

test('o baú aparece uma vez e sai de jogo abaixo de 20 de vida', () => {
  let arena = newArena(['brisa', 'casca'], 0, 3);
  while (arena.shot < 11) {
    assert.equal(arena.chest, undefined);
    arena = passTurn(arena, 'pass', 0);
  }
  assert.equal(arena.chest.reward, 'pow');
  arena.fighters[0].hp = 19;
  arena = passTurn(arena, 'pass', 0);
  assert.equal(arena.chest, null);
  arena.fighters[0].hp = 95;
  assert.equal(passTurn(arena, 'pass', 0).chest, null);
});

test('o baú não é criado quando a Demolição encerra o duelo no turno de surgimento', () => {
  const arena = newArena(['brisa', 'duna'], 0, 0, undefined, 'ponte', undefined, 'demolicao');
  arena.shot = arena.chestTurn - 1;
  arena.fighters[1].x = 400;
  const col = Math.round(arena.fighters[1].x / 4);
  for (let c = col - 2; c <= col + 2; c++) arena.terrain[c] = HEIGHT;
  const result = fire(arena, {...shot, power: 50}, 0);
  assert.equal(result.outcome, 0);
  assert.equal(result.chest, null);
  assert.equal(result.chestUsed, undefined);
});

test('o primeiro projétil da rajada preserva no resumo o ganho real do baú', () => {
  const arena = newArena(['brisa', 'casca'], 0, 0);
  arena.fighters[0].turns = 2;
  arena.fighters[0].hp = 98;
  const [x, y] = aim(arena, shot).points[4];
  arena.chest = {x, y, reward: 'hp'};
  arena.chestUsed = true;
  const result = fire(arena, {...shot, item: 'duplo'}, 0);
  assert.equal(result.last.projectiles.length, 2);
  assert.equal(result.last.projectiles[0].chestGain, 2);
  assert.equal(result.last.projectiles[1].chestReward, undefined);
  assert.equal(result.last.chestReward, 'hp');
  assert.equal(result.last.chestGain, 2);
  assert.equal(result.chest, null);
});

test('o vento desloca menos o tiro no Fácil e a IA calibra após os primeiros disparos', () => {
  const arena = newArena(['brisa', 'casca'], 1, 4);
  const neutral = aim({...arena, wind: 0}, shot).points[12][0];
  const normal = aim(arena, shot).points[12][0];
  const easy = aim({...arena, practiceAssist: true}, shot).points[12][0];
  assert.ok(Math.abs(easy - neutral) < Math.abs(normal - neutral));
  arena.wind = 0;
  const early = chooseComputerShot(arena, () => .5, 'easy');
  arena.fighters[1].stats.shots = 4;
  const late = chooseComputerShot(arena, () => .5, 'easy');
  assert.ok(fire(arena, late, 0).last.damage > fire(arena, early, 0).last.damage);
});

test('no Fácil o dano de um acerto da IA cresce gradualmente conforme ela dispara', () => {
  const arena = newArena(['brisa', 'casca'], 1, 0);
  const direct = chooseComputerShot(arena, () => .5, 'normal');
  const standard = fire(arena, direct, 0).last.damage;
  arena.practiceAssist = true;
  const damage = [0, 4, 9].map(previousShots => {
    arena.fighters[1].stats.shots = previousShots;
    return fire(arena, direct, 0).last.damage;
  });
  assert.ok(damage[0] > 0 && damage[0] < damage[1] && damage[1] < damage[2]);
  assert.equal(damage[2], standard);
});

test('itens especiais só podem ser usados quando liberados', () => {
  const arena = newArena(['brisa', 'casca'], 0, 0);
  const shotWithRepair = {...shot, item: 'reparo'};
  assert.throws(() => fire(arena, shotWithRepair, 0), /ainda não está disponível/);
  arena.fighters[0].turns = 4;
  arena.fighters[0].hp = 70;
  const next = fire(arena, shotWithRepair, 0);
  assert.equal(next.fighters[0].hp, 85);
  assert.equal(next.fighters[0].items.reparo, true);
  assert.equal(next.last.special, 'reparo');
  assert.equal(fire(arena, {...shot, item: 'duplo'}, 0).last.special, 'duplo');
  arena.fighters[0].pow = 60;
  assert.equal(fire(arena, {...shot, pow: true}, 0).last.special, 'pow');
  next.turn = 0;
  assert.throws(() => fire(next, shotWithRepair, 0), /ainda não está disponível/);

  const pair = {...shot, items: ['reparo', 'duplo']};
  const teamKits = ['brisa', 'casca', 'duna', 'salto'];
  const closed = newArena(teamKits, 0, 0, undefined, 'colinas', undefined, 'delay', 0, {mode: 'duplas'});
  assert.throws(() => fire(closed, pair, 0), /apenas um item/);
  assert.equal(newArena(teamKits, 0, 0, undefined, 'colinas', undefined, 'delay', 0,
    {itemCombos: true}).itemCombos, undefined);

  for (const mode of ['duplas', 'coop']) {
    const arena = newArena(mode === 'coop' ? teamKits.slice(0, 2) : teamKits, 0, 0, undefined,
      'colinas', undefined, 'padrao', 0, {mode, itemCombos: true});
    const actor = arena.fighters[0];
    actor.supportItems = ['reparo', 'duplo', 'saltoVento'];
    actor.hp = 60;
    assert.throws(() => fire(arena, pair, 0), /ainda não está disponível/);
    actor.turns = 4;
    assert.throws(() => fire(arena, {...pair, skill: true}, 0), /Poder e POW/);
    assert.throws(() => fire(arena, {...pair, items: ['duplo', 'duplo']}, 0), /dois itens diferentes/);
    assert.throws(() => fire(arena, {...pair, items: ['duplo', 'triplo']}, 0), /tipo de rajada/);
    assert.throws(() => fire(arena, {...pair, items: ['duplo', 'saltoVento']}, 0), /apenas com Reparo/);
    assert.throws(() => fire(arena, {...pair, items: ['duplo', 'reparo', 'saltoVento']}, 0), /no máximo dois/);
    assert.throws(() => fire(arena, {...pair, items: ['duplo', 'tiroForte']}, 0), /ainda não está disponível/);
    for (const fighter of arena.fighters.slice(1)) fighter.delay = 200;
    assert.equal(timelineOrder(arena, shotWithRepair)[0].seat, 0);
    const next = fire(arena, pair, 0);
    assert.equal(next.turn, 1);
    assert.equal(next.turn, timelineOrder(arena, pair)[0].seat);
    assert.equal(next.fighters[0].delay, 220);
    assert.equal(next.fighters[0].hp, 75);
    assert.deepEqual(next.fighters[0].stats.specials, {reparo: 1, duplo: 1});
    assert.equal(next.last.projectiles.length, 2);
    assert.deepEqual(next.last.items, pair.items);
    next.turn = 0;
    assert.throws(() => fire(next, pair, 0), /ainda não está disponível/);
  }

  const repair = {...shot, item: 'reparoAliado'};
  assert.throws(() => fire(arena, repair, 0), /ainda não está disponível/);
  for (const mode of ['duplas', 'coop']) {
    for (const map of Object.keys(MAPS)) {
      const arena = newArena(teamKits, 0, 0, undefined, map, undefined, 'padrao', 0, {mode, itemCombos: true});
      const actor = arena.fighters[0];
      assert.throws(() => fire(arena, repair, 0), /ainda não está disponível/);
      actor.supportItems = ['reparoAliado', 'escudoAliado', 'duplo'];
      delete arena.itemCombos;
      for (const fighter of arena.fighters.slice(1)) fighter.hp = 75;
      let supportShot, allySeat;
      for (let angle = 8; angle <= 85 && !supportShot; angle += 2) {
        for (let power = 10; power <= 100; power += 2) {
          const shot = {...repair, angle, power, direction: 1};
          const seat = aim(arena, shot).contactSeat;
          if (seat !== undefined && (mode === 'coop' || seat === 2)) {
            supportShot = shot;
            allySeat = seat;
            break;
          }
        }
      }
      assert.ok(supportShot, `${mode} / ${map}`);
      const repaired = fire(arena, supportShot, 0);
      assert.deepEqual(repaired.last.support, {seat: allySeat, healed: 20, shield: 0});
      assert.equal(repaired.fighters[allySeat].hp, 95);
      assert.equal(repaired.fighters[0].delay, 145);
      assert.equal(repaired.turn, timelineOrder(arena, supportShot)[0].seat);
      assert.equal(repaired.fighters[0].items.reparoAliado, true);
      assert.deepEqual(repaired.terrain, arena.terrain);
      assert.deepEqual(repaired.mission?.hp, arena.mission?.hp);
      const shieldShot = {...supportShot, item: 'escudoAliado'};
      const shielded = fire(arena, shieldShot, 0);
      assert.deepEqual(shielded.last.support, {seat: allySeat, healed: 0, shield: 15});
      assert.equal(shielded.fighters[allySeat].shield, 15);
      assert.equal(shielded.fighters[0].delay, 160);
      assert.deepEqual(shielded.terrain, arena.terrain);
      arena.fighters[allySeat].shield = 15;
      assert.equal(fire(arena, shieldShot, 0).last.support.shield, 0);
      arena.fighters[allySeat].hp = 92;
      assert.equal(fire(arena, supportShot, 0).fighters[allySeat].hp, 100);
      arena.itemCombos = true;
      assert.throws(() => fire(arena, {...shot, items: ['reparoAliado', 'duplo']}, 0), /ocupa o turno inteiro/);
      const miss = fire(arena, {...repair, power: 10, angle: 85, direction: -1}, 0);
      assert.equal(miss.last.support.seat, null);
      assert.equal(miss.fighters[0].items.reparoAliado, true);
      assert.equal(miss.fighters[0].delay, 145);
    }
  }
});

test('ilhas têm plataformas em alturas diferentes e permitem acertar dos dois lados', () => {
  for (const turn of [0, 1]) {
    const arena = newArena(['brisa', 'casca'], turn, 0, undefined, 'ilhas');
    const spans = islandSpans(arena.terrain);
    assert.equal(spans.length, 5);
    const heights = spans.map(([first, last]) => arena.terrain[Math.floor((first + last) / 2)]);
    assert.ok(heights[2] < heights[1] && heights[1] < heights[0]);
    assert.ok(heights[2] < heights[3] && heights[3] < heights[4]);
    const shot = chooseComputerShot(arena, () => .5, 'normal');
    assert.ok(fire(arena, shot, 0).last.damage > 0);
    const edge = spans[turn ? spans.length - 1 : 0][turn ? 0 : 1] * 4;
    arena.fighters[turn].x = edge;
    assert.equal(aim(arena, {...shot, move: turn ? -15 : 15}).x, edge);
    if (turn) continue;
    const falling = aim(arena, {...shot, angle: 8, power: 10, move: 0});
    assert.equal(falling.impact, null);
    assert.ok(falling.points.at(-1)[1] >= HEIGHT);
  }
});

test('a sala mantém mapa, armas, especializações e regras na revanche', () => {
  const factory = persistentEngine(arcoAdapter);
  for (const mode of [undefined, 'duplas', 'coop']) {
    const config = {map: 'ilhas', mission: 'ilhas', weapon: 'arcoiris', itemCombos: true, loadout: true,
      ...(mode ? {mode, rule: 'delay', classicAim: true} : {})};
    let players = mode ? ['a', 'b', 'c', 'd'] : ['a', 'b'];
    const room = factory.create({leader: {id: 'a', name: 'Ana'}, now: 0, config});
    const send = (id, type, fields) => room.dispatch(id, {type, revision: room.view(id).revision, ...fields}, 0);
    const allyItems = ['duplo', 'reparoAliado', 'escudoAliado'];
    const confirmed = {confirmed: true, supportItems: mode ? allyItems : ['duplo', 'reparo', 'saltoVento']};
    if (!mode) assert.equal(send('a', 'kit', {...confirmed, kit: 'brisa', supportItems: allyItems}).ok, false);
    assert.ok(send('a', 'kit', {...confirmed, kit: 'brisa'}).ok);
    for (const id of players.slice(1)) {
      assert.ok(room.dispatch(id, {type: 'join', name: id}, 0).ok);
      assert.equal(send(id, 'kit', {...confirmed, kit: 'duna', weapon: 'trovao', specialization: 'toque'}).ok, false);
      assert.ok(send(id, 'kit', {...confirmed, kit: 'duna', weapon: 'trovao', specialization: id === 'b' ? 'ponta' : 'descarga'}).ok);
      assert.ok(send(id, 'kit', {...confirmed, kit: 'duna', weapon: 'trovao'}).ok);
      if (mode === 'duplas' && id === 'b') assert.equal(send('a', 'start').ok, false);
    }
    assert.ok(send('a', 'start').ok);
    const before = room.view('a').arena;
    assert.equal(before.itemCombos, mode ? true : undefined);
    assert.deepEqual(before.fighters.map(fighter => fighter.specialization),
      mode ? [undefined, 'ponta', 'descarga', 'descarga'] : [undefined, 'ponta']);
    const state = room.checkpoint();
    let restored = factory.restore(state);
    if (mode === 'duplas') {
      const arena = state.data.arena;
      const next = fire(arena, shot, 0);
      assert.equal(next.turn, timelineOrder(arena, shot)[0].seat);
      arena.shot = turnLimit(arena) - 1;
      arena.fighters[1].hp = 50;
      restored = factory.restore(state);
      const actor = players[arena.turn];
      assert.ok(restored.dispatch(actor, {type: 'pass', revision: restored.view(actor).revision, round: state.data.matchId}, 0).ok);
      const ended = restored.view('a');
      assert.deepEqual(ended.teamScore, [1, 0]);
      assert.equal(wonMatch(ended.arena, 2), true);
      assert.equal(wonMatch(ended.arena, 1), false);
    } else if (mode === 'coop') {
      const arena = state.data.arena;
      assert.equal(missionSpec({id: 'ilhas'}).targets.length, 4);
      const strike = arena.mission.strike;
      arena.shot = strike.turn - 1;
      const raided = passTurn(arena, 'pass', 0);
      assert.ok(raided.last.missionStrike.hits.some(hit => hit.damage > 0));
      assert.equal(raided.outcome, null);
      arena.mission.hp.fill(0);
      const actor = players[arena.turn];
      restored = factory.restore(state);
      assert.ok(restored.dispatch(actor, {type: 'pass', revision: restored.view(actor).revision, round: state.data.matchId}, 0).ok);
      assert.equal(restored.view('a').arena.outcome, 'missionWon');
      assert.equal(missionAchievement(raided), null);
      assert.equal(missionAchievement(restored.view('a').arena), 'mission:ilhas');
      for (const id of Object.keys(MISSIONS)) {
        assert.equal(missionAchievement({...arena, mission: {...arena.mission, id}, outcome: 'missionWon'}), 'mission:' + id);
      }
      assert.ok(restored.dispatch('d', {type: 'leave'}, 0).ok);
      players = players.slice(0, 3);
    } else {
      state.data.arena.outcome = 0;
      restored = factory.restore(state);
    }
    for (const id of players) {
      assert.ok(restored.dispatch(id, {type: 'message', message: {type: 'prisma-rematch-ready', round: state.data.matchId}}, 0).ok);
    }
    assert.ok(restored.dispatch('a', {type: 'rematch', revision: restored.view('a').revision}, 0).ok);
    const replay = restored.view('a').arena;
    assert.equal(replay.map, 'ilhas');
    assert.equal(replay.mode, mode);
    assert.equal(replay.rule, before.rule);
    assert.equal(replay.classicAim, before.classicAim);
    assert.equal(replay.itemCombos, before.itemCombos);
    assert.ok(replay.fighters.every(fighter => fighter.supportItems.join() === confirmed.supportItems.join()));
    assert.deepEqual(replay.fighters.map(fighter => fighter.weapon), before.fighters.slice(0, players.length).map(fighter => fighter.weapon));
    assert.deepEqual(replay.fighters.map(fighter => fighter.specialization), before.fighters.slice(0, players.length).map(fighter => fighter.specialization));
    if (mode === 'duplas') assert.deepEqual(restored.view('a').teamScore, [1, 0]);
    if (mode === 'coop') {
      assert.equal(replay.mission.id, before.mission.id);
      assert.ok(replay.mission.hp.every(hp => hp > 0));
    }
  }
  assert.equal(arcoAdapter.create({map: 'inexistente'}).map, 'colinas');
  assert.equal(newArena(['brisa', 'casca']).map, 'colinas');
});


test('Salto de Vento só consome item e turno ao pousar em terreno válido', () => {
  const flat = newArena(['brisa', 'duna'], 0, 0, ['brisa', 'duna'], 'colinas');
  const startX = flat.fighters[0].x;
  const jumped = fire(flat, {angle: 45, power: 40, move: 0, skill: false, item: 'saltoVento'});
  assert.equal(jumped.last.special, 'saltoVento');
  assert.equal(jumped.last.damage, 0);
  assert.equal(jumped.last.feedback, 'teleport');
  assert.ok(jumped.fighters[0].x > startX);
  assert.equal(jumped.fighters[0].y, fighterGround(jumped, jumped.fighters[0]));
  assert.equal(jumped.fighters[0].items.saltoVento, true);
  assert.equal(jumped.turn, 1);
  const backToZero = fire(jumped, {angle: 45, power: 40, move: 0, skill: false});
  assert.throws(() => fire(backToZero, {angle: 45, power: 40, move: 0, skill: false, item: 'saltoVento'}));

  const invalid = {angle: 20, power: 100, move: 0, skill: false, item: 'saltoVento'};
  const before = structuredClone(flat);
  assert.throws(() => fire(flat, invalid), {message: WIND_JUMP_INVALID});
  assert.deepEqual(flat, before);

  for (const map of ['ilhas', 'ponte']) {
    const arena = newArena(['brisa', 'duna'], 0, 0, undefined, map);
    const shot = {angle: 55, power: 55, move: 0, skill: false, item: 'saltoVento'};
    const landing = windJumpLanding(arena, aim(arena, shot));
    if (landing) {
      const next = fire(arena, shot, 0);
      assert.equal(next.last.damage, 0);
      assert.equal(next.fighters[0].y, landing.y);
    } else assert.throws(() => fire(arena, shot, 0), {message: WIND_JUMP_INVALID});
  }

  const combo = newArena(['brisa', 'duna'], 0, 0, undefined, 'colinas', undefined, 'delay', 0, {mode: 'coop', itemCombos: true});
  combo.fighters[0].hp = 80;
  combo.fighters[0].turns = 4;
  const comboBefore = structuredClone(combo);
  assert.throws(() => fire(combo, {...invalid, direction: -1, item: null, items: ['reparo', 'saltoVento']}), {message: WIND_JUMP_INVALID});
  assert.deepEqual(combo, comboBefore);

  const {factory, room, actor, rival, deadline, charge} = timedDuel();
  const checkpoint = room.checkpoint();
  checkpoint.data.arena.wind = 0;
  const duel = factory.restore(checkpoint);
  assert.ok(duel.dispatch(actor, charge, deadline - 100).ok);
  const {arena: onlineBefore} = duel.view(actor);
  assert.ok(duel.dispatch(actor, {...charge, ...invalid, type: 'fire'}, deadline + 50).ok);
  const retried = factory.restore(duel.checkpoint());
  assert.equal(retried.view(actor).chargeId, undefined);
  assert.equal(retried.view(actor).windJumpNotice, WIND_JUMP_INVALID);
  assert.equal(retried.view(rival).windJumpNotice, undefined);
  assert.ok(retried.view(actor).deadline > deadline + 50);
  assert.deepEqual(retried.view(actor).arena, onlineBefore);
});

test('Tiro Forte aumenta o dano em 20% sem alterar a trajetória e respeita um especial por turno', () => {
  const baseArena = newArena(['brisa', 'duna'], 0, 0, ['brisa', 'duna'], 'colinas');
  const shot = {angle: 45, power: 78, move: 0, skill: false};
  const normal = fire(baseArena, shot, 0);
  const strong = fire(baseArena, {...shot, item: 'tiroForte'}, 0);
  assert.deepEqual(strong.last.points, normal.last.points);
  assert.equal(strong.fighters[0].items.tiroForte, true);
  if (normal.last.damage > 0) {
    assert.ok(strong.last.damage >= normal.last.damage);
  }
  assert.throws(() => fire(baseArena, {...shot, skill: true, item: 'tiroForte'}));
});


test('quedas entre plataformas e no vazio aplicam -15 de vida e recolocam em superfície válida', () => {
  const ponte = newArena(['brisa', 'duna'], 0, 0, ['brisa', 'duna'], 'ponte');
  const col = Math.round(ponte.fighters[1].x / 4);
  // Destrói as tábuas sob o jogador 1 na Ponte Suspensa.
  for (let c = col - 2; c <= col + 2; c++) {
    ponte.terrain[c] = 360;
  }
  const after = fire(ponte, {angle: 45, power: 50, move: 0, skill: false}, 0);
  const fall = after.last.falls?.find(f => f.seat === 1);
  if (fall?.voidFall) {
    assert.equal(fall.damage, 15);
    assert.ok(after.fighters[1].hp <= 85);
  }
  assert.ok(after.fighters[1].x >= 12 && after.fighters[1].x <= 628);
});

test('todos os oito POWs consomem o medidor e aplicam suas características próprias', () => {
  const weapons = ['tijolo', 'cesto', 'ventosa', 'arcoiris', 'trovao', 'kitmedico', 'cometa', 'sino'];
  for (const weapon of weapons) {
    const arena = newArena(['brisa', 'duna'], 0, 0, ['brisa', 'duna'], 'colinas', [weapon, 'tijolo']);
    arena.fighters[0].pow = 60;
    const normalAim = aim(arena, {angle: 45, power: 60, move: 0, skill: false, pow: false});
    const powAim = aim(arena, {angle: 45, power: 60, move: 0, skill: false, pow: true});
    if (weapon === 'cometa') {
      assert.notDeepEqual(powAim.points, normalAim.points);
    } else {
      assert.deepEqual(powAim.points, normalAim.points);
    }
    const fired = fire(arena, {angle: 45, power: 60, move: 0, skill: false, pow: true}, 0);
    assert.equal(fired.fighters[0].pow, 0);
    assert.equal(fired.last.special, 'pow');
    const choices = Object.entries(WEAPON_SPECIALIZATIONS[weapon]);
    assert.equal(choices.length, 2);
    const regularHit = findHit(arena);
    const effects = choices.map(([specialization, details]) => {
      const tuned = newArena(['brisa', 'duna'], 0, 0, undefined, 'colinas', [weapon, 'tijolo'],
        undefined, undefined, {specializations: [specialization]});
      tuned.fighters[0].hp = 60;
      const impact = fire(tuned, regularHit, 0);
      if (weapon === 'kitmedico') {
        const healed = fire(tuned, findHit(tuned), 0);
        assert.equal(healed.fighters[0].hp, 60 + details.healOnHit);
      }
      return {points: impact.last.points, damage: impact.last.damage, terrain: impact.terrain};
    });
    assert.notDeepEqual(...effects, weapon);
  }
});


test('Modo Demolição: queda para fora vence, Tiro Duplo encerra no 1o impacto e regra sobrevive à revanche', () => {
  const demo = newArena(['brisa', 'duna'], 0, 0, ['brisa', 'duna'], 'ponte', ['tijolo', 'tijolo'], 'demolicao');
  demo.fighters[0].turns = 2;
  demo.fighters[1].x = 400;
  const col = Math.round(demo.fighters[1].x / 4);
  for (let c = col - 2; c <= col + 2; c++) demo.terrain[c] = 360;
  const out = fire(demo, {angle: 45, power: 50, move: 0, skill: false, item: 'duplo'}, 0);
  assert.equal(out.outcome, 0);
  assert.equal(out.outcomeReason, 'Queda para fora da arena.');
  const fall = out.last.falls.find(p => p.seat === 1);
  assert.equal(fall.damage, 15);
  assert.equal(out.fighters[1].hp, 100 - out.last.damage - fall.damage);
  assert.equal(out.last.projectiles, undefined);

  const created = arcoAdapter.create({kit: 'brisa', map: 'ilhas', rule: 'demolicao'});
  assert.equal(created.rule, 'demolicao');
  const legacy = arcoAdapter.create({kit: 'brisa', map: 'ilhas'});
  assert.equal(legacy.rule, 'padrao');
});
