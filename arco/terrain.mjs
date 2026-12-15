import {HEIGHT, bridgeBottom, bridgeSpans, islandDepth, islandSpans, newArena} from './game.mjs';

// Índice na folha de texturas, cor da borda exposta e luz sobre os fragmentos.
const materials = {
  colinas: [0, '#542e22', '#ffc683'],
  dunas:   [1, '#8a3b1d', '#ffe29a'],
  ilhas:   [2, '#39374c', '#e1cfac'],
  conves:  [3, '#492219', '#ffbf66'],
  praia:   [4, '#985534', '#fff2b6'],
  caverna: [5, '#1e153d', '#7ce3ff'],
  canyon:  [6, '#642420', '#ffbf6c'],
  lagoa:   [7, '#242042', '#b0c4fa'],
  ponte:   [8, '#3a231e', '#ffcf80'],
};

const originals = new Map();
function originalSurface(map) {
  if (!originals.has(map)) {
    originals.set(map, newArena(['brisa', 'duna'], 0, 0, undefined, map).terrain);
  }
  return originals.get(map);
}

// Nos mapas contínuos, groundAt usa a coluna mais próxima. Nas plataformas
// o motor interpola as duas faces entre amostras e permite passar por baixo.
export function terrainSections(map, terrain) {
  const spans = map === 'ilhas' ? islandSpans(terrain) :
    map === 'ponte' ? bridgeSpans : [[0, terrain.length - 1]];
  return spans.map(([first, last]) => {
    const deck = map === 'ponte' && first === bridgeSpans[1][0];
    const linear = map === 'ilhas' || map === 'ponte';
    const top = [[first * 4, terrain[first]]], bottom = [];
    for (let i = first; i <= last; i++) {
      if (i !== first) {
        if (linear) top.push([i * 4, terrain[i]]);
        else if (terrain[i] !== terrain[i - 1]) {
          top.push([i * 4 - 2, terrain[i - 1]], [i * 4 - 2, terrain[i]]);
        }
      }
      const floor = deck ? bridgeBottom(i) : map === 'ilhas' ? islandDepth(terrain, first, last, i) : HEIGHT;
      bottom.push([i * 4, floor]);
    }
    if (!linear) top.push([last * 4, terrain[last]]);
    return {top, bottom, first, last, deck, linear};
  });
}

function pathThrough(points) {
  const path = new Path2D();
  path.moveTo(...points[0]);
  for (let i = 1; i < points.length; i++) path.lineTo(...points[i]);
  return path;
}

// Só a ilustração interna acompanha a inclinação média de uma encosta.
// Degraus altos, como os do convés, interrompem a camada.
function layerHeight(base, i, neighbor) {
  const delta = base[neighbor] - base[i];
  return base[i] + (Math.abs(delta) <= 8 ? delta / 2 : 0);
}

// Ancorar no relevo intacto faz a escavação remover a superfície em vez de
// esticar a grama até o fundo do buraco. O recorte usa sempre o relevo atual.
function texture(ctx, atlas, index, base, section) {
  const {first, last, deck, linear} = section;
  const w = atlas.naturalWidth / 3, h = atlas.naturalHeight / 3;
  const tile = deck ? materials.conves[0] : index;
  const sx = tile % 3 * w, sy = Math.floor(tile / 3) * h;
  const repeat = deck ? 32 : 54;
  const height = deck ? 62 : 152;
  const limit = linear ? last : last + 1;
  for (let i = first; i < limit;) {
    const j = i % repeat, flipped = Math.floor(i / repeat) % 2;
    const x = i * 4 - (linear ? 0 : 2);
    const y = linear ? base[i] : layerHeight(base, i, i - 1);
    const rise = (linear ? base[i + 1] : layerHeight(base, i, i + 1)) - y;
    // Agrupa os trechos retos da mesma textura em uma única chamada.
    let count = 1;
    while (i + count < limit && j + count < repeat) {
      const k = i + count;
      const start = linear ? base[k] : layerHeight(base, k, k - 1);
      const end = linear ? base[k + 1] : layerHeight(base, k, k + 1);
      if (start !== y + rise * count || end - start !== rise) break;
      count++;
    }
    const source = (flipped ? repeat - count - j : j) * (w - 2) / repeat;
    ctx.save();
    ctx.transform(1, rise / 4, 0, 1, x, y - (linear ? 1 : 4));
    if (flipped) {
      ctx.translate(4 * count, 0);
      ctx.scale(-1, 1);
    }
    ctx.drawImage(atlas, sx + 1 + source, sy + 1, count * (w - 2) / repeat, h - 2,
      -.35, 0, count * 4 + .7, height);
    ctx.restore();
    i += count;
  }
}

function stroke(ctx, path, color, width) {
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.stroke(path);
}

function exposedEdges(ctx, section, terrain, base, material) {
  const {top, first, last, linear, deck} = section;
  const [, shadow, light] = deck ? materials.conves : material;
  const rim = new Path2D(), cracks = new Path2D(), chips = new Path2D();
  let damaged = false;
  for (let j = 1; j < top.length; j++) {
    const [x, y] = top[j - 1], [end, next] = top[j];
    const horizontal = !linear && x !== end;
    const a = horizontal ? Math.round((x + end) / 8) : Math.floor(x / 4);
    const b = horizontal ? a : Math.ceil(end / 4);
    if (terrain[a] <= base[a] && terrain[b] <= base[b]) continue;
    rim.moveTo(x, y);
    rim.lineTo(end, next);
    damaged = true;
  }
  if (!damaged) return;
  for (let i = first; i <= last; i++) {
    const depth = terrain[i] - base[i];
    if (depth <= 0) continue;
    const x = i * 4, y = terrain[i];
    const side = (i % 2 ? 1 : -1);
    const length = Math.min(13, depth * .5 + 3);
    if (i % 3 === 1) {
      cracks.moveTo(x, y + 2);
      cracks.lineTo(x + side * 3, y + length * .55);
      cracks.lineTo(x + side, y + length * .7);
      cracks.lineTo(x + side * 4, y + length + 2);
    }
    if (i % 3 !== 0) {
      chips.moveTo(x - 1, y + 2);
      chips.lineTo(x + 2, y + (linear ? 2 : 3));
      chips.lineTo(x + side, y + 4 + i % 4);
      chips.closePath();
    }
  }
  ctx.lineCap = 'round';
  stroke(ctx, rim, '#2015284d', 19);
  stroke(ctx, cracks, shadow, 1.25);
  stroke(ctx, rim, shadow, 10);
  stroke(ctx, rim, light, 5);
  ctx.fillStyle = light;
  ctx.fill(chips);
  stroke(ctx, rim, shadow, 2);
}

export function paintTerrain(ctx, terrain, map, theme, atlas, dark) {
  const base = originalSurface(map);
  const material = materials[map] || materials.colinas;
  for (const section of terrainSections(map, terrain)) {
    const {top, bottom, deck} = section;
    const edge = pathThrough(top);
    const solid = new Path2D(edge);
    for (let j = bottom.length - 1; j >= 0; j--) solid.lineTo(...bottom[j]);
    solid.closePath();
    ctx.save();
    ctx.clip(solid);
    ctx.lineJoin = 'round';
    ctx.fillStyle = theme.ground;
    ctx.fill(solid);
    if (atlas) texture(ctx, atlas, material[0], base, section);
    else stroke(ctx, edge, theme.band, 20);
    if (dark) {
      ctx.fillStyle = '#14183136';
      ctx.fill(solid);
    }
    if (deck) {
      const seams = new Path2D();
      for (let i = section.first; i <= section.last; i += 3) {
        seams.moveTo(i * 4, base[i]);
        seams.lineTo(i * 4, bridgeBottom(i));
      }
      stroke(ctx, seams, '#482317', 1.4);
    }
    stroke(ctx, solid, '#28191b91', 3);
    stroke(ctx, edge, '#fff2be96', 4);
    exposedEdges(ctx, section, terrain, base, material);
    stroke(ctx, edge, deck ? '#482317' : theme.edge, 2);
    ctx.restore();
  }
}
