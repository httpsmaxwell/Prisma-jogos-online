const target = (name, x, y, hp, phase = 0, drift = 0) => ({name, x, y, hp, phase, drift});

export const MISSIONS = {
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

export function createMission(id, playerCount) {
  const spec = MISSIONS[id];
  const hp = spec.targets.map(entry => entry.hp + (playerCount - 2) * 8);
  return {
    id, hp, limit: spec.limit + (spec.hold ? 0 : (playerCount - 2) * 3),
    ...(spec.protection ? {integrity: 100} : {}),
  };
}

export function missionTargets(arena) {
  if (!arena.mission) return [];
  const spec = MISSIONS[arena.mission.id];
  const phase = spec.targets.find((_, i) => arena.mission.hp[i] > 0)?.phase;
  return spec.targets.flatMap((entry, id) => {
    const hp = arena.mission.hp[id];
    if (!hp || entry.phase !== phase) return [];
    const x = entry.x + Math.round(entry.drift * Math.sin((arena.shot + id) * Math.PI / 3));
    const maxHp = entry.hp + (arena.fighters.length - 2) * 8;
    return [{id, name: entry.name, x, y: entry.y, hp, maxHp, radius: entry.hp >= 78 ? 19 : 15}];
  });
}
