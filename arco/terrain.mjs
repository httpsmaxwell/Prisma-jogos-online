import {HEIGHT, WIDTH, bridgeBottom, bridgeSpans, buildTerrain, gentleTerrainRise, islandDepth, islandSpans, solidSpans, terrainSlopeHalfWidth} from './game.mjs';
import {arenaVisualHeight} from './camera.mjs';

// Sombra, luz e material do impacto.
const materials = {
  colinas: ['#542e22', '#ffc683', 'grass'],
  dunas:   ['#8a3b1d', '#ffe29a', 'sand'],
  ilhas:   ['#39374c', '#e1cfac', 'granite'],
  conves:  ['#492219', '#ffbf66', 'wood'],
  praia:   ['#985534', '#fff2b6', 'shell'],
  caverna: ['#1e153d', '#7ce3ff', 'crystal'],
  canyon:  ['#642420', '#ffbf6c', 'sandstone'],
  lagoa:   ['#242042', '#b0c4fa', 'slate'],
  ponte:   ['#3a231e', '#ffcf80', 'roots'],
};

export const terrainMaterial = map => materials[map]?.[2];

// O tiro pode acertar o personagem acima do chão ou a face inferior da ponte.
// Só há detritos onde o motor realmente removeu material.
export function terrainHit(previous, arena, {withRadius = false} = {}) {
  const hit = arena.last?.impact;
  const before = previous?.terrain;
  const after = arena.terrain;
  if (!hit || !Array.isArray(before) || !Array.isArray(after) || before.length !== after.length) return null;
  const [x, y] = hit;
  let nearest = -1;
  let first = -1, last = -1;
  for (let i = 0; i < before.length; i++) {
    if (!Number.isFinite(before[i]) || !Number.isFinite(after[i]) || after[i] <= before[i]) continue;
    if (first < 0) first = i;
    last = i;
    if (nearest < 0 || Math.abs(i * 4 - x) < Math.abs(nearest * 4 - x)) nearest = i;
  }
  if (nearest < 0) return null;
  const [start, end] = bridgeSpans[1];
  const deck = arena.map === 'ponte' && nearest >= start && nearest <= end;
  const material = terrainMaterial(deck ? 'conves' : arena.map);
  const px = Math.abs(nearest * 4 - x) <= 2 ? x : nearest * 4;
  const py = deck ? Math.min(bridgeBottom(nearest), Math.max(before[nearest], y)) : before[nearest];
  const result = {material, point: [px, py], wind: previous.wind};
  return withRadius ? {...result, radius: Math.max(4, (last - first + 1) * 2)} : result;
}

const originals = new Map();
export function originalSurface(map, revision = 2) {
  const key = map + ':' + revision;
  if (!originals.has(key)) {
    originals.set(key, buildTerrain(map, revision));
  }
  return originals.get(key);
}

// Usar as mesmas amostras e os mesmos vãos sólidos do motor.
export function terrainSections(map, terrain, revision = 1) {
  const spans = map === 'ilhas' ? islandSpans(terrain) :
    map === 'ponte' ? revision === 2 ? solidSpans(map, terrain) : bridgeSpans : [[0, terrain.length - 1]];
  return spans.map(([first, last]) => {
    const deck = map === 'ponte' && first >= bridgeSpans[1][0] && last <= bridgeSpans[1][1];
    const linear = revision === 2 || map === 'ilhas' || map === 'ponte';
    const top = [[first * 4, terrain[first]]], bottom = [];
    for (let i = first; i <= last; i++) {
      if (i !== first) {
        if (linear) top.push([i * 4, terrain[i]]);
        else if (terrain[i] !== terrain[i - 1]) {
          const half = Math.abs(terrain[i] - terrain[i - 1]) <= gentleTerrainRise ? terrainSlopeHalfWidth : 0;
          top.push([i * 4 - 2 - half, terrain[i - 1]], [i * 4 - 2 + half, terrain[i]]);
        }
      }
      const floor = deck ? bridgeBottom(i) : map === 'ilhas' ? islandDepth(terrain, first, last, i, revision) : HEIGHT;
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

// O recorte respeita os pixels exibidos mesmo quando o Canvas usa escalas
// diferentes nos eixos. A máscara continua nas coordenadas do mundo.
export function paintArtwork(ctx, image, x, y, width, height, pixelAspect, verticalAnchor = .5) {
  const screenWidth = width * pixelAspect;
  const scale = Math.max(screenWidth / image.naturalWidth, height / image.naturalHeight);
  const sourceWidth = screenWidth / scale;
  const sourceHeight = height / scale;
  ctx.drawImage(image, (image.naturalWidth - sourceWidth) / 2,
    (image.naturalHeight - sourceHeight) * verticalAnchor, sourceWidth, sourceHeight,
    x, y, width, height);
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
  blend.addColorStop(.55, shadow + '48');
  blend.addColorStop(1, '#151522b0');
  ctx.fillStyle = blend;
  ctx.fillRect(0, HEIGHT - 8, WIDTH, visualHeight - HEIGHT + 8);
}

function surfaceEdges(section, terrain, base) {
  const {top, linear} = section;
  const intact = new Path2D(), exposed = new Path2D();
  const append = (path, points) => path.addPath(linear || points.length < 3 ? pathThrough(points) : roundedRim(points));
  let line = [top[0]], cut;
  for (let i = 1; i < top.length; i++) {
    const [x] = top[i - 1], [end] = top[i];
    const startColumn = Math.round((x + (linear || x === end ? -.01 : .01)) / 4);
    const endColumn = Math.round((end + (linear || x === end ? .01 : -.01)) / 4);
    const damaged = terrain[startColumn] > base[startColumn] || terrain[endColumn] > base[endColumn];
    if (line.length > 1 && cut !== damaged) {
      append(cut ? exposed : intact, line);
      line = [top[i - 1]];
    }
    line.push(top[i]);
    cut = damaged;
  }
  if (line.length > 1) append(cut ? exposed : intact, line);
  return {intact, exposed};
}

function exposedEdges(ctx, rim, section, terrain, base, material) {
  const {first, last, deck} = section;
  const [shadow, light, type] = deck ? materials.conves : material;
  const loose = type === 'sand' || type === 'shell';
  ctx.lineCap = 'round';
  // As faixas ficam recortadas pela face sólida, inclusive sob o tablado.
  stroke(ctx, rim, shadow + '42', loose ? 30 : 24);
  stroke(ctx, rim, shadow + '8f', loose ? 18 : 15);
  stroke(ctx, rim, '#211c29a0', loose ? 8 : 7);
  if (deck) return;
  const cracks = new Path2D(), chips = new Path2D();
  const strata = new Path2D(), fibers = new Path2D();
  for (let i = first; i <= last; i++) {
    const depth = terrain[i] - base[i];
    if (depth <= 2) continue;
    // Keep the exposed sediment below the support line and inside the solid mask.
    if (type === 'sand' && depth > 4 && i < last && terrain[i + 1] - base[i + 1] > 4) {
      const x = i * 4, y = terrain[i], next = terrain[i + 1];
      const ripple = (i % 5) * .5;
      strata.moveTo(x, y + 5 + ripple);
      strata.lineTo(x + 4, next + 5 + ((i + 1) % 5) * .5);
      if (i % 4 !== 0) {
        strata.moveTo(x, y + 10 - ripple);
        strata.lineTo(x + 4, next + 10 - ((i + 1) % 5) * .5);
      }
    }
    const offset = i * 17 % 11;
    if (offset > (loose ? 6 : 3)) continue;
    const x = i * 4 + (offset - 2) * .55, y = terrain[i];
    const side = i % 2 ? 1 : -1;
    const length = Math.min(10, depth * .3 + 3);
    if (loose) {
      const radius = .45 + offset * .09;
      const level = y + 3 + offset * .5;
      chips.moveTo(x + radius, level);
      chips.arc(x, level, radius, 0, 2 * Math.PI);
      continue;
    }
    if (type === 'wood') {
      cracks.moveTo(x - 1, y + 3);
      cracks.lineTo(x + side * (8 + offset), y + 4);
      fibers.moveTo(x, y + 2.6);
      fibers.lineTo(x + side * (3 + offset), y + 3.2);
      fibers.lineTo(x + side * (8 + offset), y + 5);
      chips.moveTo(x - 1, y + 2.5);
      chips.lineTo(x + side * (5 + offset), y + 4);
      chips.lineTo(x, y + 5);
      chips.closePath();
      continue;
    }
    if (offset < 2) {
      cracks.moveTo(x, y + 2);
      cracks.lineTo(x + side * 2, y + length * .65);
      cracks.lineTo(x + side * 3.5, y + length);
    }
    if (type === 'crystal' || (offset === 2 && type !== 'grass' && type !== 'roots')) {
      chips.moveTo(x - 1.2, y + 3);
      chips.lineTo(x + 1.8, y + 4);
      chips.lineTo(x + side, y + (type === 'crystal' ? 8 : 5.5));
      chips.closePath();
    }
  }
  stroke(ctx, cracks, shadow + 'c4', .9);
  if (type === 'sand') stroke(ctx, strata, '#ecc17a9c', 1.35);
  if (type === 'wood') stroke(ctx, fibers, '#ffcf88c4', 1.1);
  ctx.fillStyle = light + 'b6';
  ctx.fill(chips);
}

function paintBridgeCut(ctx, {top, bottom, first, last}, terrain, base) {
  if (top.length < 2) return;
  const face = new Path2D(), grain = new Path2D();
  for (let i = 1; i < top.length; i++) {
    const column = first + i - 1;
    const [left, yLeft] = top[i - 1], [right, yRight] = top[i];
    if (yLeft <= base[column] && yRight <= base[column + 1]) continue;
    // Limite cada ponta da faixa à madeira que sobrou, mesmo com só uma unidade.
    const leftDepth = Math.max(0, Math.min(3.5, bottom[i - 1][1] - yLeft));
    const rightDepth = Math.max(0, Math.min(3.5, bottom[i][1] - yRight));
    if (!leftDepth && !rightDepth) continue;
    // Preserve a parte interna do filete onde há espaço para o corte e o apoio.
    const leftRim = Math.min(1.4, Math.max(0, leftDepth - 1));
    const rightRim = Math.min(1.4, Math.max(0, rightDepth - 1));
    face.moveTo(left, yLeft + leftRim);
    face.lineTo(right, yRight + rightRim);
    face.lineTo(right, yRight + rightDepth);
    face.lineTo(left, yLeft + leftDepth);
    face.closePath();
    if (column % 3 !== 0) {
      grain.moveTo(left, yLeft + leftRim + (leftDepth - leftRim) * .42);
      grain.lineTo(right, yRight + rightRim + (rightDepth - rightRim) * .58);
    }
  }
  ctx.fillStyle = '#a96b40';
  ctx.fill(face);
  ctx.save();
  ctx.clip(face);
  stroke(ctx, grain, '#ffe1a8ee', .8);
  ctx.restore();

  // Na revisão com seções separadas, marque a ponta que ficou junto ao vão.
  const [deckStart, deckEnd] = bridgeSpans[1];
  for (const [column, edge, inward] of [[first, 0, 1], [last, top.length - 1, -1]]) {
    const neighbor = column - inward;
    if (neighbor < deckStart || neighbor > deckEnd || terrain[neighbor] < bridgeBottom(neighbor)) continue;
    const [x, y] = top[edge];
    const depth = bottom[edge][1] - y;
    const reach = (top[edge + inward][0] - x) * .65;
    const endGrain = new Path2D();
    endGrain.moveTo(x, y);
    endGrain.lineTo(x + reach, y + depth * .44);
    endGrain.lineTo(x + reach * .6, y + depth * .7);
    endGrain.lineTo(x, y + depth);
    endGrain.closePath();
    ctx.fillStyle = '#e4ac72';
    ctx.fill(endGrain);
  }
}

export function paintTerrain(ctx, terrain, map, theme, {groundArt, bridgeArt}, dark, visualHeight, pixelAspect, revision) {
  const base = originalSurface(map, revision);
  const material = materials[map] || materials.colinas;
  const [[, west], [deckStart, deckEnd], [east]] = bridgeSpans;
  const materialSurface = map === 'ponte' ? [...base.slice(0, west + 1), ...base.slice(east)] : base;
  const artTop = Math.min(...materialSurface) - 4;
  const artBottom = map === 'ilhas' ? HEIGHT : arenaVisualHeight;
  const deckTop = base[deckStart];
  const deckBottom = bridgeBottom((deckStart + deckEnd) / 2);
  for (const section of terrainSections(map, terrain, revision)) {
    const {top, bottom, deck} = section;
    const edges = surfaceEdges(section, terrain, base);
    // A silhueta usa a geometria atual. A pintura permanece posicionada
    // pela superfície original mesmo nas crateras e tábuas quebradas.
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
    if (deck) {
      if (bridgeArt) paintArtwork(ctx, bridgeArt, deckStart * 4, deckTop, (deckEnd - deckStart) * 4,
        deckBottom - deckTop, pixelAspect);
      else {
        const seams = new Path2D();
        for (let i = deckStart; i <= deckEnd; i += 3) {
          seams.moveTo(i * 4, base[i]);
          seams.lineTo(i * 4, bridgeBottom(i));
        }
        stroke(ctx, seams, '#482317', 1.4);
      }
    } else if (groundArt) {
      paintArtwork(ctx, groundArt, 0, artTop, WIDTH, artBottom - artTop, pixelAspect, 0);
      if (extendsDown && visualHeight > HEIGHT) shadeDepth(ctx, material[0], visualHeight);
    }
    if (dark) {
      ctx.fillStyle = '#14183136';
      ctx.fill(solid);
    }
    stroke(ctx, solid, '#28191b80', 2.6);
    const surfaceMaterial = deck ? materials.conves : material;
    if (!deck) {
      stroke(ctx, edges.intact, theme.edge + '88', 9);
    }
    exposedEdges(ctx, edges.exposed, section, terrain, base, material);
    // Só o perfil superior recebe o filete. As faces de baixo e os vãos
    // continuam com o contraste da pintura, sem sugerir área de pouso.
    ctx.lineCap = 'butt';
    const support = pathThrough(top);
    stroke(ctx, support, '#221c24db', 6);
    stroke(ctx, support, surfaceMaterial[1] + 'ee', 2.8);
    // O filete cobriria toda a face quando sobra uma lâmina fina. Pinte o corte por cima, ainda sob a máscara.
    if (deck) paintBridgeCut(ctx, section, terrain, base);
    ctx.restore();
  }
}
