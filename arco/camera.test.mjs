import test from 'node:test';
import assert from 'node:assert/strict';
import {arenaViewport, blendCamera, cameraFrame, focusCamera} from './camera.mjs';
import {MAPS} from './game.mjs';

test('a câmera preserva a proporção na mira, no voo e no impacto de todos os mapas', () => {
  for (const map of Object.keys(MAPS)) {
    const aim = arenaViewport({x: 0, y: 0}, map);
    const flight = cameraFrame(0, 0, 1);
    const impact = focusCamera([500, 220], map, 1.12, .66);
    for (const view of [aim, flight, impact, blendCamera(aim, flight, .5), blendCamera(impact, aim, .5)]) {
      assert.equal(view.scaleX, view.scaleY, map);
    }
  }
});

test('a Ponte mantém as duas margens no quadro durante a mira e permite pan vertical', () => {
  const center = arenaViewport({x: 0, y: 0}, 'ponte');
  const below = arenaViewport({x: 30, y: 40}, 'ponte');
  assert.equal(center.scaleX, 1);
  assert.equal(below.x, 0);
  assert.equal(below.y, center.y + 40);
});
