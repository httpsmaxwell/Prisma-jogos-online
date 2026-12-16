import {aim, newArena, WIDTH, HEIGHT} from './game.mjs';

export const PRECISION_CHALLENGES = {
  colinas: {name: 'Além da colina', tip: 'Passe pelo alto da colina e acerte o alvo na descida.', x: 460, y: 214, radius: 13, wind: 2},
  dunas: {name: 'Depois da crista', tip: 'Passe acima da crista de areia com vento contra o disparo.', x: 498, y: 251, radius: 14, wind: -3},
  ilhas: {name: 'Alvo suspenso', tip: 'Cruze os vãos e acerte o alvo acima da ilha da direita.', x: 542, y: 198, radius: 12, wind: 3},
  conves: {name: 'Por cima do mastro', tip: 'Passe por cima do mastro para alcançar o alvo do outro lado.', x: 449, y: 222, radius: 13, wind: -2},
  praia: {name: 'Na brisa da costa', tip: 'Compense o vento a favor e faça o tiro cair perto da areia.', x: 495, y: 250, radius: 13, wind: 5},
  caverna: {name: 'Abaixo dos cristais', tip: 'Passe por baixo das estalactites para acertar o alvo.', x: 499, y: 219, radius: 12, wind: -1},
  canyon: {name: 'Contra a rajada', tip: 'Acerte o alvo no outro lado do cânion com vento forte contra.', x: 466, y: 205, radius: 14, wind: -4},
  lagoa: {name: 'Na corrente da lagoa', tip: 'O ar que sobe no centro levanta o projétil. Ajuste o tiro para acertar depois da corrente.', x: 481, y: 189, radius: 14, wind: 1},
  ponte: {name: 'Sob o tabuleiro', tip: 'Passe por baixo da madeira e acerte o alvo suspenso na abertura.', x: 370, y: 230, radius: 12, wind: 0},
};

export function newPrecisionArena(map, classicAim = false) {
  const challenge = PRECISION_CHALLENGES[map];
  const arena = newArena(['brisa', 'casca'], 0, challenge.wind, undefined, map, undefined, undefined, 0, {classicAim});
  // A mira compartilhada só precisa do alvo físico do treino livre fora da área jogável.
  arena.fighters[1].x = WIDTH + 64;
  arena.fighters[1].hp = 0;
  return {...arena, precision: {attempts: 0}};
}

export function shootPrecision(arena, {angle, power}) {
  const target = PRECISION_CHALLENGES[arena.map];
  const trajectory = aim(arena, {angle, power});
  const points = trajectory.points;
  let distance = Infinity, closest, segment = 0;
  for (let i = 1; i < points.length; i++) {
    const [x, y] = points[i - 1];
    const dx = points[i][0] - x, dy = points[i][1] - y;
    const length = dx * dx + dy * dy;
    const t = length ? Math.max(0, Math.min(1, ((target.x - x) * dx + (target.y - y) * dy) / length)) : 0;
    const point = [x + dx * t, y + dy * t];
    const gap = Math.hypot(point[0] - target.x, point[1] - target.y);
    if (gap < distance) {
      distance = gap;
      closest = point;
      segment = i;
    }
  }
  const hit = distance <= target.radius;
  const impact = hit ? closest : trajectory.impact;
  const end = impact ?? points.at(-1);
  const landing = [Math.max(0, Math.min(WIDTH, end[0])), Math.max(0, Math.min(HEIGHT, end[1]))];
  const attempt = {angle, power, distance, hit, closest};
  const last = {
    seat: 0, angle, power, damage: 0, impact, landing, turnWind: arena.wind, wind: trajectory.wind,
    points: hit ? [...points.slice(0, segment), closest] : points,
    targets: [],
    ...(hit ? {feedback: 'precision-hit'} : {feedback: impact ? 'terrain' : 'miss'}),
  };
  return {...arena, last, precision: {attempts: arena.precision.attempts + 1, attempt}};
}

export const precisionRecord = ({angle, power, distance, hit}) => ({angle, power, distance, hit});

export function readPrecisionRecord(value) {
  if (!value || !Number.isFinite(value.distance) || value.distance < 0 ||
      !Number.isInteger(value.angle) || value.angle < 8 || value.angle > 85 ||
      !Number.isInteger(value.power) || value.power < 10 || value.power > 100 || typeof value.hit !== 'boolean') return null;
  return precisionRecord(value);
}
