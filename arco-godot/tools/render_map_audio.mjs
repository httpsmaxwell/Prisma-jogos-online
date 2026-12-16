import {mkdir, writeFile} from 'node:fs/promises';
import {prepareBattleMusic} from '../../arco/battle-music.mjs';

const assets = new URL('../assets/audio/', import.meta.url);
const maps = ['colinas', 'dunas', 'ilhas', 'conves', 'praia', 'caverna', 'canyon', 'lagoa', 'ponte'];
const atmospheres = [
  [0.028, 0.47, 9, 5], [0.019, 0.82, 1, 3], [0.057, 0.54, 3, 5],
  [0.034, 0.68, 6, 2], [0.044, 0.9, 2, 3], [0.017, 0.40, 4, 2],
  [0.064, 0.71, 1, 2], [0.074, 0.55, 7, 4], [0.043, 0.69, 8, 3],
];
const context = {
  createBuffer(_channels, length, sampleRate) {
    const data = new Float32Array(length);
    return {data, sampleRate, getChannelData: () => data};
  },
};
function wav(samples, rate) {
  const result = Buffer.alloc(44 + samples.length * 2);
  result.write('RIFF', 0);
  result.writeUInt32LE(result.length - 8, 4);
  result.write('WAVEfmt ', 8);
  result.writeUInt32LE(16, 16);
  result.writeUInt16LE(1, 20);
  result.writeUInt16LE(1, 22);
  result.writeUInt32LE(rate, 24);
  result.writeUInt32LE(rate * 2, 28);
  result.writeUInt16LE(2, 32);
  result.writeUInt16LE(16, 34);
  result.write('data', 36);
  result.writeUInt32LE(samples.length * 2, 40);
  for (let i = 0; i < samples.length; i++) result.writeInt16LE(Math.round(samples[i] * 32767), 44 + 2 * i);
  return result;
}

function ambience(index) {
  const rate = 16000;
  const seconds = 8;
  const [damping, swell, signature, cycles] = atmospheres[index];
  const samples = new Float32Array(rate * seconds);
  let seeded = (index + 1) * 731, brown = 0, air = 0;
  const tau = Math.PI * 2;
  for (let i = 0; i < samples.length; i++) {
    const t = i / rate;
    seeded = (Math.imul(seeded, 1664525) + 1013904223) >>> 0;
    const noise = seeded / 2147483648 - 1;
    brown += (noise - brown) * damping;
    air += (noise - air) * 0.18;
    const phase = t / seconds;
    const motion = 0.24 + swell * (0.5 + 0.5 * Math.sin(tau * (phase * cycles + 0.2)));
    const breath = (brown * 2.7 + (air - brown) * (index === 6 ? 0.65 : 0.15)) * motion;
    const event = (t + index * 0.2) % (seconds / (signature % 3 + 1));
    let detailed = 0;
    if (signature === 9 || signature === 3) {
      const chirp = event - 0.95;
      if (chirp > 0 && chirp < 0.24) detailed = Math.sin(tau * (1550 * chirp + 850 * chirp * chirp)) * Math.sin(Math.PI * chirp / 0.24) * 0.13;
    } else if (signature === 4 || signature === 7) {
      const drop = event - 0.75;
      if (drop > 0) detailed = Math.sin(tau * (signature === 4 ? 643 : 822) * drop + Math.sin(tau * 201 * drop) * Math.exp(-drop * 20)) * Math.min(1, drop * 110) * Math.exp(-drop * 15) * 0.2;
    } else if (signature === 6 || signature === 8) {
      const creak = event - 1.1;
      if (creak > 0 && creak < 0.8) detailed = (Math.sin(tau * (72 * creak + 28 * creak * creak)) + Math.sin(tau * 150 * creak) * 0.3) * Math.sin(Math.PI * creak / 0.8) * brown * 0.75;
    }
    const smoothLoop = Math.min(1, i / 640, (samples.length - 1 - i) / 640);
    samples[i] = Math.tanh(breath + detailed) * smoothLoop;
  }
  return wav(samples, rate);
}

await mkdir(assets, {recursive: true});
for (const [index, name] of maps.entries()) {
  const score = await prepareBattleMusic(context, name);
  await writeFile(new URL('trilha-' + name + '.wav', assets), wav(score.data, score.sampleRate));
  await writeFile(new URL('ambiente-' + name + '.wav', assets), ambience(index));
  console.log(name, (score.data.length / score.sampleRate).toFixed(2) + ' s');
}
