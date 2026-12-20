import test from 'node:test';
import assert from 'node:assert/strict';
import {onCue, pullPower} from './gesture.mjs';

const point = (x,y) => ({x,y});

test('o toque no taco é distinto do toque à frente da branca para mirar',()=>{
  const cue = point(200,180);
  assert(onCue(cue,point(120,185),0,20));
  assert(onCue(cue,point(200,180),0,20));
  assert(!onCue(cue,point(280,180),0,20));
  assert(!onCue(cue,point(135,225),0,20));
  assert(onCue(cue,point(200,110),Math.PI / 2,20));
});

test('somente o deslocamento para trás aumenta a força e a potência tem limite',()=>{
  const origin = point(180,120);
  assert.equal(pullPower(origin,point(210,120),0),0);
  assert.equal(pullPower(origin,point(180,240),0),0);
  assert.equal(pullPower(origin,point(172,120),0),0);
  assert(pullPower(origin,point(145,120),0) < pullPower(origin,point(80,120),0));
  assert.equal(pullPower(origin,point(-50,120),0),1);
  assert.equal(pullPower(origin,point(180,220),-Math.PI / 2,65),1);
});
