import test from 'node:test';
import assert from 'node:assert/strict';
import {CUE_LENGTH, FULL_PULL, cueDragMode, onCue, pullPower, rotateCue} from './gesture.mjs';

const point = (x,y) => ({x,y});

test('o toque no taco é distinto do toque à frente da branca para mirar',()=>{
  const cue = point(200,180);
  assert(onCue(cue,point(120,185),0,20));
  assert(onCue(cue,point(200,180),0,20));
  assert(!onCue(cue,point(280,180),0,20));
  assert(!onCue(cue,point(135,225),0,20));
  assert(onCue(cue,point(200,110),Math.PI / 2,20));
  assert(onCue(cue,point(cue.x-CUE_LENGTH,180),0,20));
  assert(!onCue(cue,point(cue.x-CUE_LENGTH-50,180),0,20));
});

test('o arrasto lateral gira o taco e o recuo define força sem alterar a mira',()=>{
  const origin=point(150,120), cue=point(200,120);
  assert.equal(cueDragMode(origin,point(145,124),0),null);
  assert.equal(cueDragMode(origin,point(105,132),0),'pull');
  assert.equal(cueDragMode(origin,point(144,160),0),'rotate');
  assert.equal(cueDragMode(origin,point(174,120),0),null);
  assert.equal(rotateCue(cue,origin,point(150,120),0),0);
  assert.equal(rotateCue(cue,origin,point(150,170),0),-Math.PI / 4);
});

test('somente o deslocamento para trás aumenta a força e a potência tem limite',()=>{
  const origin = point(180,120);
  assert.equal(pullPower(origin,point(210,120),0),0);
  assert.equal(pullPower(origin,point(180,240),0),0);
  assert.equal(pullPower(origin,point(172,120),0),0);
  assert(pullPower(origin,point(145,120),0) < pullPower(origin,point(80,120),0));
  assert(pullPower(origin,point(origin.x - 150,120),0) < .7);
  assert.equal(pullPower(origin,point(origin.x - FULL_PULL,120),0),1);
  assert.equal(pullPower(origin,point(180,220),-Math.PI / 2,65),1);
});
