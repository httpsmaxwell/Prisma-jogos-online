import {arenaGroundAt, fighterGround, HEIGHT, MAPS, teamForSeat, WIDTH} from './game.mjs';
import {missionStrikeZones, missionTargets} from './missions.mjs';
import {PRECISION_CHALLENGES} from './practice-challenges.mjs';
import {drawMiniMap} from './scene.mjs';

const clamp = (point, max) => Math.max(0, Math.min(max, point));
const describePoint = ([x, y]) => `${Math.round(x / WIDTH * 100)}% da esquerda e ${Math.round(y / HEIGHT * 100)}% a partir do topo`;
const chestRewards = {
  hp: 'até 10 de vida',
  pow: 'até 30 de POW',
  kit: 'recarga de Reparo',
  salto: 'recarga de Salto de Vento',
  forte: 'recarga de Tiro Forte',
};

export function mountTacticalMap({getArena, getSeat, nameFor, onFrame, onReset}) {
  const minimap = document.getElementById('mini-map');
  const opener = document.createElement('button');
  opener.id = 'tactical-map-open';
  opener.type = 'button';
  opener.className = 'sec';
  opener.setAttribute('aria-label', 'Abrir mapa tático');
  opener.setAttribute('aria-haspopup', 'dialog');
  opener.setAttribute('aria-controls', 'tactical-map-dialog');
  minimap.before(opener);
  minimap.setAttribute('aria-hidden', 'true');
  const label = document.createElement('span');
  label.textContent = 'Mapa';
  opener.append(label, minimap);

  const dialog = document.createElement('dialog');
  dialog.id = 'tactical-map-dialog';
  dialog.className = 'prisma-dialog';
  dialog.setAttribute('aria-labelledby', 'tactical-map-title');
  dialog.innerHTML = `
    <div class="tactical-map-heading">
      <h2 id="tactical-map-title">Mapa tático</h2>
      <button class="sec" type="button" data-map-close>Fechar</button>
    </div>
    <button class="tactical-map-board" type="button" aria-label="Enquadrar ponto do mapa" aria-describedby="tactical-map-help tactical-map-choice" autofocus>
      <canvas width="416" height="88" aria-hidden="true"></canvas>
    </button>
    <p id="tactical-map-help">Toque no mapa ou use as setas e Enter.</p>
    <div class="tactical-map-controls">
      <label>Enquadrar <select aria-label="Ponto para enquadrar"></select></label>
      <button class="sec" type="button" data-map-reset>Voltar à mira</button>
    </div>
    <p id="tactical-map-detail"></p>
    <p id="tactical-map-choice" class="arena-visually-hidden" role="status"></p>`;
  minimap.closest('#game').append(dialog);

  const board = dialog.querySelector('.tactical-map-board');
  const canvas = board.querySelector('canvas');
  const select = dialog.querySelector('select');
  const title = dialog.querySelector('h2');
  const detail = dialog.querySelector('#tactical-map-detail');
  const readout = dialog.querySelector('#tactical-map-choice');
  let arena, cursor, points = [];
  const scaleX = (canvas.width - 18) / WIDTH;
  const mapX = x => 9 + x * scaleX;
  const scaleY = .23; // Mesma projeção vertical usada por drawMiniMap.
  const mapY = y => canvas.height - (HEIGHT - y) * scaleY;

  function paint() {
    drawMiniMap(canvas, arena, undefined, {always: true});
    const ctx = canvas.getContext('2d');
    ctx.save();
    for (const zone of missionStrikeZones(arena)) {
      const left = mapX(Math.max(0, zone.x - zone.radius));
      const right = mapX(Math.min(WIDTH, zone.x + zone.radius));
      ctx.fillStyle = '#ff7c6d38';
      ctx.fillRect(left, 1, right - left, canvas.height - 2);
      ctx.strokeStyle = '#ff9e86';
      ctx.setLineDash([3, 3]);
      ctx.strokeRect(left, 1, right - left, canvas.height - 2);
    }
    ctx.setLineDash([]);
    const x = mapX(cursor[0]), y = mapY(cursor[1]);
    ctx.strokeStyle = '#fff5ce';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(x, y, 8, 0, Math.PI * 2);
    ctx.moveTo(x - 12, y);
    ctx.lineTo(x - 5, y);
    ctx.moveTo(x + 5, y);
    ctx.lineTo(x + 12, y);
    ctx.stroke();
    ctx.restore();
    readout.textContent = describePoint(cursor) + '.';
  }

  function sync() {
    const next = getArena();
    if (!dialog.open || !next || next === arena) return;
    arena = next;
    const own = getSeat() ?? arena.turn;
    const fighter = arena.fighters[own] ?? arena.fighters[arena.turn];
    cursor ??= [fighter.x, clamp(fighterGround(arena, fighter) - 16, HEIGHT - 28)];
    title.textContent = MAPS[arena.map].name;
    const fighters = arena.fighters.flatMap((entry, seat) => {
      if (entry.hp <= 0 || arena.precision && seat !== own) return [];
      const ally = arena.mission || arena.mode === 'duplas' && teamForSeat(own) === teamForSeat(seat);
      const label = seat === own ? 'Você' : ally ? 'Aliado' : 'Rival';
      return [{id: 'fighter-' + seat, label: label + ' · ' + nameFor(arena, seat),
        point: [entry.x, fighterGround(arena, entry) - 16]}];
    });
    const targets = missionTargets(arena).map(({id, name, x, y}) => ({id: 'target-' + id, label: name, point: [x, y]}));
    const precision = arena.precision && PRECISION_CHALLENGES[arena.map];
    if (precision) targets.push({id: 'precision', label: 'Alvo de precisão', point: [precision.x, precision.y]});
    const zones = missionStrikeZones(arena);
    const hazards = zones.map((zone, index) => ({id: 'hazard-' + index,
      label: 'Zona de ataque ' + (index + 1), point: [zone.x, arenaGroundAt(arena, zone.x) - 18]}));
    points = [...fighters, ...targets, ...hazards];
    if (arena.chest) {
      const {x, y, reward} = arena.chest;
      const point = [x, y];
      const bonus = chestRewards[reward] ?? 'bônus de partida';
      points.push({id: 'chest', label: `Baú · ${bonus} · ${describePoint(point)}`, point});
    }
    select.replaceChildren(new Option('Escolher no mapa', ''), ...points.map(entry => new Option(entry.label, entry.id)));
    const strike = arena.mission?.strike;
    detail.textContent = zones.length && strike ? strike.name + ' · Faixas tracejadas indicam perigo.' : '';
    detail.hidden = !detail.textContent;
    paint();
  }

  function frame(point) {
    dialog.close();
    onFrame(point);
  }

  opener.onclick = () => {
    if (!getArena() || dialog.open) return;
    arena = cursor = undefined;
    dialog.showModal();
    sync();
  };
  dialog.querySelector('[data-map-close]').onclick = () => dialog.close();
  dialog.querySelector('[data-map-reset]').onclick = () => {
    dialog.close();
    onReset();
  };
  dialog.addEventListener('close', () => { if (opener.getClientRects().length) opener.focus({preventScroll: true}); });
  select.addEventListener('change', () => {
    const selection = points.find(entry => entry.id === select.value);
    if (selection) frame(selection.point);
  });
  board.addEventListener('click', event => {
    if (event.detail === 0) {
      frame(cursor);
      return;
    }
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const x = ((event.clientX - rect.left) / rect.width * canvas.width - 9) / scaleX;
    const y = ((event.clientY - rect.top) / rect.height * canvas.height - canvas.height) / scaleY + HEIGHT;
    frame([clamp(x, WIDTH), clamp(y, HEIGHT - 28)]);
  });
  board.addEventListener('keydown', event => {
    const offset = {ArrowLeft: [-20, 0], ArrowRight: [20, 0], ArrowUp: [0, -16], ArrowDown: [0, 16]}[event.key];
    if (!offset) return;
    event.preventDefault();
    cursor = [clamp(cursor[0] + offset[0], WIDTH), clamp(cursor[1] + offset[1], HEIGHT - 28)];
    paint();
  });

  return {
    get open() { return dialog.open; },
    close() { if (dialog.open) dialog.close(); },
    setDisabled(value) {
      opener.disabled = value;
      if (value && dialog.open) dialog.close();
    },
    sync,
  };
}
