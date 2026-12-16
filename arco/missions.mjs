const target = (name, x, y, hp, phase = 0, drift = 0) => ({name, x, y, hp, phase, drift});

const LEGACY_MISSIONS = {
  colinas: {
    name: 'Vigias do Vale', objective: 'Derrubem as três sentinelas antes que o vale fique sem defesa.',
    limit: 22, interval: 4, targets: [
      target('Vigia oeste', 176, 190, 48), target('Vigia central', 320, 134, 66), target('Vigia leste', 465, 178, 48),
    ],
  },
  dunas: {
    name: 'Patrulha de Areia', objective: 'Interceptem os três batedores. Eles mudam de posição a cada turno.',
    limit: 24, interval: 4, targets: [
      target('Batedor oeste', 170, 153, 45, 0, 23), target('Batedor central', 320, 107, 65, 0, 32),
      target('Batedor leste', 468, 164, 45, 0, 23),
    ],
  },
  ilhas: {
    name: 'Balizas do Céu', objective: 'Apaguem as balizas suspensas. A dupla mais alta só se expõe depois da primeira.',
    limit: 26, interval: 5, targets: [
      target('Baliza oeste', 190, 153, 42), target('Baliza leste', 450, 151, 42),
      target('Baliza alta oeste', 258, 92, 54, 1), target('Baliza alta leste', 382, 86, 54, 1),
    ],
  },
  conves: {
    name: 'Motor à Deriva', objective: 'Destruam os propulsores e depois o motor. Os barris do convés ainda podem explodir.',
    limit: 24, interval: 4, targets: [
      target('Propulsor de bombordo', 205, 159, 46), target('Propulsor de estibordo', 435, 149, 46),
      target('Motor', 320, 143, 104, 1),
    ],
  },
  praia: {
    name: 'Farol da Maré', objective: 'Protejam o farol enquanto derrubam as três sondas que se aproximam pela costa.',
    limit: 25, interval: 4, protection: {name: 'Farol', x: 313}, targets: [
      target('Sonda costeira oeste', 172, 151, 40, 0, 16), target('Sonda costeira leste', 483, 159, 40, 0, 16),
      target('Sonda de comando', 411, 102, 78, 1),
    ],
  },
  caverna: {
    name: 'Coração de Quartzo', objective: 'Quebrem os cristais de proteção e atinjam o coração exposto.',
    limit: 27, interval: 4, targets: [
      target('Cristal de proteção oeste', 210, 192, 52), target('Cristal de proteção leste', 433, 185, 52),
      target('Coração de Quartzo', 322, 149, 116, 1),
    ],
  },
  canyon: {
    name: 'Correio da Rajada', objective: 'Derrubem os dois postos e interceptem o mensageiro que atravessa o cânion.',
    limit: 24, interval: 4, targets: [
      target('Posto alto', 192, 134, 48), target('Posto do mirante', 432, 189, 48),
      target('Mensageiro', 320, 115, 84, 1, 39),
    ],
  },
  lagoa: {
    name: 'Última Lanterna', objective: 'Defendam a lanterna e desativem os coletores nas bordas da corrente de ar.',
    limit: 25, interval: 4, protection: {name: 'Lanterna', x: 322}, targets: [
      target('Coletor baixo', 214, 186, 44), target('Coletor alto', 425, 111, 52),
      target('Coletor mestre', 350, 136, 73, 1, 20),
    ],
  },
  ponte: {
    name: 'Guarda do Tabuleiro', objective: 'Mantenham o centro da ponte de pé por 12 turnos. Derrubem os invasores para parar os ataques.',
    limit: 12, interval: 3, protection: {name: 'Tabuleiro central', x: 320, deck: true}, hold: true,
    targets: [target('Invasor oeste', 206, 137, 65, 0, 12), target('Invasor leste', 437, 127, 65, 0, 12)],
  },
};

const chief = (name, x, y, hp, phase, color, sigil, drift = 0) =>
  ({...target(name, x, y, hp, phase, drift), boss: {color, sigil}});

export const MISSIONS = {
  colinas: {
    ...LEGACY_MISSIONS.colinas,
    objective: 'Derrubem os vigias dos flancos e abatam o Guardião do Vale. Destruir um vigia cancela a salva daquele lado.',
    victory: 'O Guardião do Vale foi abatido.', pattern: 'salva',
    targets: [target('Vigia oeste', 176, 190, 43), target('Vigia leste', 465, 178, 43),
      chief('Guardião do Vale', 320, 134, 106, 1, '#acd88a', '♜')],
  },
  dunas: {
    ...LEGACY_MISSIONS.dunas,
    objective: 'Interceptem os batedores móveis e acertem a Serpente de Areia. Desviem dos redemoinhos que avançam pelas dunas.',
    victory: 'A Serpente de Areia saiu da rota.', pattern: 'redemoinhos',
    targets: [target('Batedor oeste', 170, 153, 40, 0, 23), target('Batedor leste', 468, 164, 40, 0, 23),
      chief('Serpente de Areia', 320, 107, 102, 1, '#efc47c', '≈', 40)],
  },
  ilhas: {
    ...LEGACY_MISSIONS.ilhas,
    objective: 'Apaguem as balizas e derrubem o Vigia Celeste. Pousem na ilha móvel para se abrigar dos pulsos.',
    victory: 'O Vigia Celeste caiu e as ilhas estão livres.', pattern: 'pulso',
    targets: [target('Baliza oeste', 190, 153, 40), target('Baliza leste', 450, 151, 40),
      chief('Vigia Celeste', 320, 88, 108, 1, '#a5d8ff', '✦')],
  },
  conves: {
    ...LEGACY_MISSIONS.conves,
    objective: 'Desativem os propulsores e o Capitão de Rebites. Afastem-se dos barris que ele marcar para detonar.',
    victory: 'O Capitão de Rebites perdeu o controle do convés.', pattern: 'barris',
    targets: [target('Propulsor de bombordo', 205, 159, 45), target('Propulsor de estibordo', 435, 149, 45),
      chief('Capitão de Rebites', 320, 143, 110, 1, '#ffc786', '⚓')],
  },
  praia: {
    ...LEGACY_MISSIONS.praia,
    objective: 'Defendam o Farol. Afastem as sondas costeiras e derrotem a Capitã da Ressaca antes que a maré destrua o objetivo.',
    victory: 'A Capitã da Ressaca recuou e o Farol resistiu.', pattern: 'mare',
    targets: [target('Sonda oeste', 172, 151, 41, 0, 16), target('Sonda leste', 483, 159, 41, 0, 16),
      chief('Capitã da Ressaca', 411, 102, 101, 1, '#85ecd5', '≋', 18)],
  },
  caverna: {
    ...LEGACY_MISSIONS.caverna,
    objective: 'Quebrem os cristais de proteção para expor o Coração de Quartzo. Cada cristal quebrado interrompe o ataque do seu lado.',
    victory: 'O Coração de Quartzo foi partido.', pattern: 'quartzo',
    targets: [target('Cristal de proteção oeste', 210, 192, 45), target('Cristal de proteção leste', 433, 185, 45),
      chief('Coração de Quartzo', 322, 149, 115, 1, '#d1b0ff', '◆')],
  },
  canyon: {
    ...LEGACY_MISSIONS.canyon,
    objective: 'Derrubem os postos e interceptem o Mensageiro da Rajada. A rajada empurra quem ficar na faixa marcada.',
    victory: 'O Mensageiro da Rajada foi interceptado.', pattern: 'rajada',
    targets: [target('Posto alto', 192, 134, 43), target('Posto do mirante', 432, 189, 43),
      chief('Mensageiro da Rajada', 320, 115, 104, 1, '#ffa784', '↝', 39)],
  },
  lagoa: {
    ...LEGACY_MISSIONS.lagoa,
    objective: 'Mantenham a Lanterna acesa. Derrubem os coletores e a Senhora da Corrente, que puxa jogadores para o centro da faixa.',
    victory: 'A Senhora da Corrente foi vencida e a Lanterna continua acesa.', pattern: 'corrente',
    targets: [target('Coletor baixo', 214, 186, 43), target('Coletor alto', 425, 111, 49),
      chief('Senhora da Corrente', 350, 136, 104, 1, '#f2a6dd', '◈', 18)],
  },
  ponte: {
    ...LEGACY_MISSIONS.ponte,
    objective: 'Desarmem as cargas nos dois flancos, derrotem a Mestra de Cerco e mantenham o centro da ponte de pé por 12 turnos.',
    victory: 'A Mestra de Cerco caiu e o tabuleiro resistiu.', pattern: 'cerco', hold: 12, limit: 25,
    targets: [target('Carga oeste', 206, 137, 43), target('Carga leste', 437, 127, 43),
      chief('Mestra de Cerco', 320, 115, 107, 1, '#e8c598', '▥')],
  },
};

export const missionSpec = mission => (mission.revision === 2 ? MISSIONS : LEGACY_MISSIONS)[mission.id];

export function missionPhase(mission) {
  return missionSpec(mission).targets.find((_, i) => mission.hp[i] > 0)?.phase;
}

export function missionStrikeZones(arena, strike = arena.mission?.strike) {
  return (strike?.zones ?? (strike ? [{x: strike.x, radius: strike.radius, damage: 18}] : []))
    .filter(zone => (zone.source === undefined || arena.mission.hp[zone.source] > 0) &&
      (zone.barrel === undefined || (arena.mapState?.barrels?.[zone.barrel] ?? 1) > 0));
}

export function createMission(id, playerCount) {
  const spec = MISSIONS[id];
  const hp = spec.targets.map(entry => entry.hp + (playerCount - 2) * 8);
  return {
    id, hp, revision: 2, waves: 0, limit: spec.limit + (playerCount - 2) * 3,
    ...(spec.protection ? {integrity: 100} : {}),
  };
}

export function missionTargets(arena) {
  if (!arena.mission) return [];
  const spec = missionSpec(arena.mission);
  const phase = missionPhase(arena.mission);
  return spec.targets.flatMap((entry, id) => {
    const hp = arena.mission.hp[id];
    if (!hp || entry.phase !== phase) return [];
    const x = entry.x + Math.round(entry.drift * Math.sin((arena.shot + id) * Math.PI / 3));
    const maxHp = entry.hp + (arena.fighters.length - 2) * 8;
    return [{id, name: entry.name, x, y: entry.y, hp, maxHp,
      radius: entry.boss ? 22 : entry.hp >= 78 ? 19 : 15, boss: entry.boss}];
  });
}
