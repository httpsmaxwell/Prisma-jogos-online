import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

function extract(source, name) {
  const start = source.indexOf('function ' + name + '(');
  assert(start >= 0, `Missing audio function ${name}`);
  let cursor = source.indexOf('{', start), depth = 1, end = cursor + 1;
  for (; end < source.length && depth; end++) {
    if (source[end] === '{') depth++;
    if (source[end] === '}') depth--;
  }
  return source.slice(start, end);
}

const cases = [
  ['entre-pontos/index.html', 'beep', 'beep(440,.1)'],
  ['connect-four/index.html', 'beep', 'beep(440,.1)'],
  ['batalha-naval/index.html', 'beep', 'beep(440,.1)'],
  ['jogo-da-memoria/index.html', 'beep', 'beep(440,.1)'],
  ['tabuleiro/ui.mjs', 'moveFeedback', 'moveFeedback({})'],
  ['jogo-da-velha/ui.mjs', 'playSound', "playSound('X',false)"]
];

function run(path, name, call, {hidden = false, sound = true} = {}) {
  const peaks = [], oscillators = [], vibrations = [];
  let contexts = 0;
  class Audio {
    constructor() { contexts++;this.currentTime = 0;this.state = 'running';this.destination = {}; }
    createGain() {
      return {
        gain: {setValueAtTime: value => peaks.push(value), exponentialRampToValueAtTime: value => peaks.push(value)},
        connect() { return this; }, disconnect() {}
      };
    }
    createOscillator() {
      const tone = {frequency: {value: 0}, connect() { return this; }, start() {}, stop() {}, disconnect() {}};
      oscillators.push(tone);
      return tone;
    }
    close() {}
    resume() { return Promise.resolve(); }
  }
  const context = {
    window: {AudioContext: Audio, PrismaFeedback: {audio: {actionPeak: .05, resultPeak: .08, maxPeak: .10}}},
    AudioContext: Audio, document: {hidden},
    navigator: {userActivation: {hasBeenActive: true}, vibrate: pattern => vibrations.push(pattern)},
    __sound: sound
  };
  const source = readFileSync(new URL('../' + path, import.meta.url), 'utf8');
  vm.runInNewContext('let sound=__sound,actx=null,audio;' + extract(source, name) + ';' + call, context);
  return {peaks, contexts, oscillators, vibrations};
}

for (const [path, name, call] of cases) {
  test(path + ': ações usam ganho discreto e limitado', () => {
    const feedback = run(path, name, call);
    assert(feedback.peaks.length > 0);
    assert.equal(Math.max(...feedback.peaks), .05);
    assert.equal(feedback.oscillators.length, 1);
  });
  test(path + ': som desligado ou aba oculta não produz áudio nem vibração', () => {
    for (const settings of [{sound: false}, {hidden: true}]) {
      const feedback = run(path, name, call, settings);
      assert.equal(feedback.contexts, 0);
      assert.equal(feedback.vibrations.length, 0);
    }
  });
}

for (const path of ['entre-pontos/index.html', 'batalha-naval/index.html']) {
  test(path + ': volume solicitado acima do limite é limitado', () => {
    assert.equal(Math.max(...run(path, 'beep', 'beep(440,.1,99)').peaks), .10);
  });
}
for (const path of ['connect-four/index.html', 'jogo-da-memoria/index.html']) {
  test(path + ': limite também vale em notas programadas para depois', () => {
    assert.equal(Math.max(...run(path, 'beep', "beep(440,.1,'triangle',.1,99)").peaks), .10);
  });
}
test('Velha: resultado mantém melodia discreta em três notas', () => {
  const feedback = run('jogo-da-velha/ui.mjs', 'playSound', "playSound('X',true)");
  assert.equal(Math.max(...feedback.peaks), .08);
  assert.equal(feedback.oscillators.length, 3);
});
