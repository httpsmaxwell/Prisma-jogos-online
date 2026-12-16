import {HEIGHT, WIDTH, MAPS, bridgeBottom, bridgeSpans, gentleTerrainRise, islandDepth, islandSpans, newArena, terrainSlopeHalfWidth} from './game.mjs';
import {arenaVisualHeight} from './camera.mjs';

// Índice na folha de texturas, sombra, luz e material do impacto.
const materials = {
  colinas: [0, '#542e22', '#ffc683', 'grass'],
  dunas:   [1, '#8a3b1d', '#ffe29a', 'sand'],
  ilhas:   [2, '#39374c', '#e1cfac', 'granite'],
  conves:  [3, '#492219', '#ffbf66', 'wood'],
  praia:   [4, '#985534', '#fff2b6', 'shell'],
  caverna: [5, '#1e153d', '#7ce3ff', 'crystal'],
  canyon:  [6, '#642420', '#ffbf6c', 'sandstone'],
  lagoa:   [7, '#242042', '#b0c4fa', 'slate'],
  ponte:   [8, '#3a231e', '#ffcf80', 'roots'],
};

const terrainArt = {
  colinas: ['terrenos-revisados', 0],
  conves: ['terrenos-revisados', 1],
  caverna: ['terrenos-revisados', 2],
  canyon: ['terrenos-revisados', 3],
  ponte: ['terrenos-margens', 0],
  praia: ['terrenos-margens', 1],
  dunas: ['terrenos-margens', 2],
  lagoa: ['terrenos-margens', 3],
};

export function terrainAtlasName(map) {
  return terrainArt[map]?.[0];
}

// O tiro pode acertar o personagem acima do chão ou a face inferior da ponte.
// Só há detritos onde o motor realmente removeu material.
export function terrainHit(previous, arena) {
  const hit = arena.last?.impact;
  if (!hit) return null;
  const [x, y] = hit;
  const before = previous.terrain;
  let nearest = -1;
  for (let i = 0; i < before.length; i++) {
    if (arena.terrain[i] <= before[i]) continue;
    if (nearest < 0 || Math.abs(i * 4 - x) < Math.abs(nearest * 4 - x)) nearest = i;
  }
  if (nearest < 0) return null;
  const [start, end] = bridgeSpans[1];
  const deck = arena.map === 'ponte' && nearest >= start && nearest <= end;
  const material = materials[deck ? 'conves' : arena.map][3];
  const px = Math.abs(nearest * 4 - x) <= 2 ? x : nearest * 4;
  const py = deck ? Math.min(bridgeBottom(nearest), Math.max(before[nearest], y)) : before[nearest];
  return {material, point: [px, py], wind: previous.wind};
}

const originals = new Map();
export function originalSurface(map) {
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
          const half = Math.abs(terrain[i] - terrain[i - 1]) <= gentleTerrainRise ? terrainSlopeHalfWidth : 0;
          top.push([i * 4 - 2 - half, terrain[i - 1]], [i * 4 - 2 + half, terrain[i]]);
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

function roundedRim(points) {
  const path = new Path2D();
  path.moveTo(...points[0]);
  for (let i = 1; i < points.length - 1; i++) {
    const [x, y] = points[i];
    const [fromX, fromY] = points[i - 1];
    const [toX, toY] = points[i + 1];
    const before = Math.min(1.6, Math.hypot(x - fromX, y - fromY) / 2);
    const after = Math.min(1.6, Math.hypot(toX - x, toY - y) / 2);
    const incoming = Math.hypot(fromX - x, fromY - y) || 1;
    const outgoing = Math.hypot(toX - x, toY - y) || 1;
    path.lineTo(x + (fromX - x) / incoming * before, y + (fromY - y) / incoming * before);
    path.quadraticCurveTo(x, y, x + (toX - x) / outgoing * after, y + (toY - y) / outgoing * after);
  }
  path.lineTo(...points.at(-1));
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
function texture(ctx, atlas, index, base, section, visualHeight) {
  const {first, last, deck, linear} = section;
  const w = atlas.naturalWidth / 3, h = atlas.naturalHeight / 3;
  const inset = 2;
  const tile = deck ? materials.conves[0] : index;
  const sx = tile % 3 * w, sy = Math.floor(tile / 3) * h;
  const repeat = deck ? bridgeSpans[1][1] - bridgeSpans[1][0] : WIDTH / 4 + 1;
  const origin = deck ? bridgeSpans[1][0] : 0;
  const height = deck ? 62 : visualHeight > HEIGHT ? visualHeight - 150 : 152;
  const limit = linear ? last : last + 1;
  for (let i = first; i < limit;) {
    const j = i - origin;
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
    const source = j * (w - inset * 2) / repeat;
    ctx.save();
    ctx.transform(1, rise / 4, 0, 1, x, y - (linear ? 1 : 4));
    ctx.drawImage(atlas, sx + inset + source, sy + inset, count * (w - inset * 2) / repeat, h - inset * 2,
      -.35, 0, count * 4 + .7, height);
    ctx.restore();
    i += count;
  }
}

// Um único plano cobre toda a largura. A cratera e os degraus recortam
// a pintura fixa, sem deslocar ou reiniciar os estratos em cada coluna.
function worldTexture(ctx, atlas, index, base, trimTop) {
  const w = atlas.naturalWidth / 3, h = atlas.naturalHeight / 3;
  const inset = 2;
  const sourceTop = h * trimTop + inset;
  const top = Math.min(...base) - 12;
  ctx.drawImage(atlas,
    index % 3 * w + inset, Math.floor(index / 3) * h + sourceTop,
    w - inset * 2, h - sourceTop - inset,
    0, top, WIDTH, arenaVisualHeight - top);
}

// A pintura é proporcional e fica ancorada no relevo de antes do impacto.
function paintTerrainPatch(ctx, atlas, index, columns, rows, x, y, width, height) {
  const cellWidth = atlas.naturalWidth / columns, cellHeight = atlas.naturalHeight / rows;
  const inset = 2;
  const insideWidth = cellWidth - 2 * inset, insideHeight = cellHeight - 2 * inset;
  const scale = Math.max(width / insideWidth, height / insideHeight);
  const cropWidth = width / scale, cropHeight = height / scale;
  const sourceX = index % columns * cellWidth + (cellWidth - cropWidth) / 2;
  const sourceY = Math.floor(index / columns) * cellHeight + inset;
  ctx.drawImage(atlas, sourceX, sourceY, cropWidth, cropHeight, x, y, width, height);
}

function paintIslandTerrain(ctx, atlas, islandAtlas, section, terrain, base, material) {
  const {first, last, top, bottom} = section;
  const islands = MAPS.ilhas.platforms;
  const index = islands.findIndex(([start, end]) => first * 4 >= start && last * 4 <= end);
  if (index < 0) return;
  const [left, right] = islands[index];
  const originalFirst = left / 4, originalLast = right / 4;
  let originalTop = HEIGHT, originalBottom = 0;
  for (let i = originalFirst; i <= originalLast; i++) {
    originalTop = Math.min(originalTop, base[i]);
    originalBottom = Math.max(originalBottom, islandDepth(base, originalFirst, originalLast, i));
  }
  const y = originalTop - 2, width = right - left;
  const artBottom = Math.min(HEIGHT, Math.ceil(originalBottom) + 24);
  if (islandAtlas) paintTerrainPatch(ctx, islandAtlas, index, 3, 2, left, y, width, artBottom - y);
  else if (atlas) paintTerrainPatch(ctx, atlas, material[0], 3, 3, left, y, width, artBottom - y);
  if (bottom.some(([, floor]) => floor > artBottom)) {
    // O fundo de uma escavação extrema continua rochoso sem ampliar a arte.
    const fade = ctx.createLinearGradient(0, artBottom - 16, 0, artBottom);
    fade.addColorStop(0, material[1] + '00');
    fade.addColorStop(1, material[1]);
    ctx.fillStyle = fade;
    ctx.fillRect(left, artBottom - 16, width, HEIGHT - artBottom + 16);
  }

  // A linha de musgo acompanha apenas os trechos de superfície intacta.
  const moss = new Path2D();
  let connected = false;
  for (let i = 1; i < top.length; i++) {
    const [x0, y0] = top[i - 1], [x1, y1] = top[i];
    if (terrain[x0 / 4] !== base[x0 / 4] || terrain[x1 / 4] !== base[x1 / 4]) {
      connected = false;
      continue;
    }
    if (!connected) moss.moveTo(x0, y0 + 1);
    moss.lineTo(x1, y1 + 1);
    connected = true;
  }
  stroke(ctx, moss, '#4c6337', 7);
  stroke(ctx, moss, '#9db767', 2.6);
}

function paintMovingIslandRock(ctx, left, y, width, depth) {
  // A face escura sustenta o recorte transparente da pintura abaixo do topo.
  const shade = ctx.createLinearGradient(left, y, left + width * .4, y + depth);
  shade.addColorStop(0, '#406775');
  shade.addColorStop(.68, '#314c5b');
  shade.addColorStop(1, '#202d40');
  ctx.fillStyle = shade;
  ctx.beginPath();
  ctx.moveTo(left, y);
  ctx.lineTo(left + width, y);
  ctx.lineTo(left + width * .94, y + depth * .72);
  ctx.lineTo(left + width * .8, y + depth * .83);
  ctx.lineTo(left + width * .6, y + depth);
  ctx.lineTo(left + width * .44, y + depth * .91);
  ctx.lineTo(left + width * .3, y + depth * .94);
  ctx.lineTo(left + width * .16, y + depth * .79);
  ctx.lineTo(left + width * .06, y + depth * .64);
  ctx.closePath();
  ctx.fill();
}

const movingIslandSprites = new WeakMap();

export function paintMovingIsland(ctx, feature, sprite) {
  const {x, y, width, depth} = feature;
  const left = x - width / 2;
  if (sprite) {
    let finished = movingIslandSprites.get(sprite);
    if (!finished) {
      finished = document.createElement('canvas');
      finished.width = sprite.naturalWidth;
      const rockDepth = finished.width * depth / width;
      finished.height = Math.ceil(Math.max(sprite.naturalHeight, rockDepth));
      const pen = finished.getContext('2d');
      paintMovingIslandRock(pen, 0, 0, finished.width, rockDepth);
      pen.drawImage(sprite, 0, 0);
      movingIslandSprites.set(sprite, finished);
    }
    ctx.drawImage(finished, left, y, width, width * finished.height / finished.width);
    return;
  }

  paintMovingIslandRock(ctx, left, y, width, depth);
  ctx.fillStyle = '#95aa63';
  ctx.fillRect(left, y, width, 1.6);
  ctx.fillStyle = '#d2b2ef';
  ctx.beginPath();
  ctx.moveTo(left + width * .19, y + depth * .65);
  ctx.lineTo(left + width * .26, y + depth * .29);
  ctx.lineTo(left + width * .33, y + depth * .64);
  ctx.moveTo(left + width * .71, y + depth * .73);
  ctx.lineTo(left + width * .78, y + depth * .33);
  ctx.lineTo(left + width * .85, y + depth * .65);
  ctx.fill();
}

function stroke(ctx, path, color, width) {
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.stroke(path);
}

function shadeDepth(ctx, shadow, visualHeight) {
  const blend = ctx.createLinearGradient(0, HEIGHT - 8, 0, visualHeight);
  blend.addColorStop(0, '#11101d00');
  blend.addColorStop(.55, shadow + '90');
  blend.addColorStop(1, '#151522');
  ctx.fillStyle = blend;
  ctx.fillRect(0, HEIGHT - 8, WIDTH, visualHeight - HEIGHT + 8);
}

function exposedEdges(ctx, section, terrain, base, material) {
  const {top, first, last, linear, deck} = section;
  const [, shadow, light, type] = deck ? materials.conves : material;
  const rim = new Path2D(), cracks = new Path2D(), chips = new Path2D();
  let edgePoints = [];
  let damaged = false;
  for (let j = 1; j < top.length; j++) {
    const [x, y] = top[j - 1], [end, next] = top[j];
    const horizontal = !linear && x !== end;
    const a = horizontal ? Math.round((x + end) / 8) : Math.floor(x / 4);
    const b = horizontal ? a : Math.ceil(end / 4);
    if (terrain[a] <= base[a] && terrain[b] <= base[b]) {
      if (edgePoints.length) rim.addPath(linear ? pathThrough(edgePoints) : roundedRim(edgePoints));
      edgePoints = [];
      continue;
    }
    if (!edgePoints.length) edgePoints.push([x, y]);
    edgePoints.push([end, next]);
    damaged = true;
  }
  if (!damaged) return;
  if (edgePoints.length) rim.addPath(linear ? pathThrough(edgePoints) : roundedRim(edgePoints));
  for (let i = first; i <= last; i++) {
    const depth = terrain[i] - base[i];
    if (depth <= 0) continue;
    const x = i * 4, y = terrain[i];
    const side = (i % 2 ? 1 : -1);
    const length = Math.min(13, depth * .5 + 3);
    if (type === 'sand' || type === 'shell') {
      const radius = .8 + i % 3 * .3;
      chips.moveTo(x + radius, y + 4 + i % 5);
      chips.arc(x, y + 4 + i % 5, radius, 0, 2 * Math.PI);
      continue;
    }
    if (type === 'wood') {
      if (i % 2) {
        cracks.moveTo(x, y + 3);
        cracks.lineTo(x + 9, y + 5);
        chips.moveTo(x, y + 2);
        chips.lineTo(x - 8, y + 7);
        chips.lineTo(x + 1, y + 4);
      }
      continue;
    }
    if (i % 3 === 1) {
      cracks.moveTo(x, y + 2);
      cracks.lineTo(x + side * 3, y + length * .55);
      cracks.lineTo(x + side, y + length * .7);
      cracks.lineTo(x + side * 4, y + length + 2);
    }
    if (i % 3 !== 0) {
      chips.moveTo(x - 1, y + 2);
      chips.lineTo(x + 2, y + (linear ? 2 : 3));
      chips.lineTo(x + side, y + (type === 'crystal' ? 9 : 4) + i % 4);
      chips.closePath();
    }
  }
  ctx.lineCap = 'round';
  stroke(ctx, rim, '#2015284d', 19);
  stroke(ctx, cracks, shadow, 1.25);
  stroke(ctx, rim, shadow, 10);
  stroke(ctx, rim, light, 3.5);
  ctx.fillStyle = light;
  ctx.fill(chips);
  stroke(ctx, rim, shadow, 2);
}

export function paintTerrain(ctx, terrain, map, theme, {atlas, islandAtlas, revisedAtlas, bridgeArt}, dark, visualHeight = HEIGHT) {
  const base = originalSurface(map);
  const material = materials[map] || materials.colinas;
  const revisedCell = terrainArt[map]?.[1];
  const bridge = map === 'ponte';
  const [[, west], , [east]] = bridgeSpans;
  const artTop = (bridge ? Math.min(...base.slice(0, west + 1), ...base.slice(east)) : Math.min(...base)) - 6;
  for (const section of terrainSections(map, terrain)) {
    const {top, bottom, deck} = section;
    const edge = section.linear ? pathThrough(top) : roundedRim(top);
    // The surface mask follows the collision samples exactly. The inner
    // highlight rounds small corners without painting over air or the gaps.
    const solid = new Path2D(pathThrough(top));
    const extendsDown = map !== 'ilhas' && !deck;
    for (let j = bottom.length - 1; j >= 0; j--) {
      const [x, y] = bottom[j];
      solid.lineTo(x, extendsDown ? visualHeight : y);
    }
    solid.closePath();
    ctx.save();
    ctx.clip(solid);
    ctx.lineJoin = 'round';
    ctx.fillStyle = theme.ground;
    ctx.fill(solid);
    if (map === 'ilhas') {
      paintIslandTerrain(ctx, atlas, islandAtlas, section, terrain, base, material);
    } else if (deck && bridgeArt) {
      const {first, last} = section;
      const deckTop = Math.min(...base.slice(first, last + 1));
      const deckBottom = bridgeBottom((first + last) / 2);
      paintTerrainPatch(ctx, bridgeArt, 0, 1, 1, first * 4, deckTop, (last - first) * 4, deckBottom - deckTop);
    } else if (!deck && revisedAtlas && revisedCell !== undefined) {
      paintTerrainPatch(ctx, revisedAtlas, revisedCell, 2, 2, 0, artTop, WIDTH, arenaVisualHeight - artTop);
      if (visualHeight > HEIGHT) shadeDepth(ctx, material[1], visualHeight);
    } else if (atlas) {
      if (map === 'dunas' || map === 'lagoa') {
        // A margem superior da célula de areia tem uma imagem de dunas distantes.
        worldTexture(ctx, atlas, material[0], base, map === 'dunas' ? .14 : 0);
      } else {
        texture(ctx, atlas, material[0], base, section, extendsDown ? visualHeight : HEIGHT);
      }
      if (extendsDown && visualHeight > HEIGHT) shadeDepth(ctx, material[1], visualHeight);
    }
    else stroke(ctx, edge, theme.band, 20);
    if (dark) {
      ctx.fillStyle = '#14183136';
      ctx.fill(solid);
    }
    if (deck && !bridgeArt) {
      const seams = new Path2D();
      for (let i = section.first; i <= section.last; i += 3) {
        seams.moveTo(i * 4, base[i]);
        seams.lineTo(i * 4, bridgeBottom(i));
      }
      stroke(ctx, seams, '#482317', 1.4);
    }
    stroke(ctx, solid, '#28191b91', 3);
    stroke(ctx, edge, '#fff2be78', 2.8);
    exposedEdges(ctx, section, terrain, base, material);
    stroke(ctx, edge, deck ? '#482317' : theme.edge, 2);
    ctx.restore();
  }
}
