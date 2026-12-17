// Each cue combines physical texture with a short, tuned resonant body.
const cues = {
  'ui-click': [1220, 680, .07, .014, [212]],
  'ui-select': [2100, 980, .09, .015, [390, 585]],
  'ui-back': [1400, 510, .14, .022, [330, 220]],
  'ui-panel': [740, 1780, .16, .021, [246, 369]],
  'ui-copy': [2650, 1550, .075, .014, [660, 880]],
  'ui-start': [420, 1900, .24, .041, [147, 220, 330]],
  'ui-help': [850, 1500, .15, .014, [330, 440, 587]],
  'ui-retry': [880, 2100, .19, .026, [247, 330, 494]],
  'invalid-input': [1070, 240, .19, .034, [168, 126]],
  'room-connected': [680, 1660, .24, .031, [262, 392, 523]],
  'room-peer-joined': [1670, 760, .21, .026, [330, 495, 659]],
  'room-reconnected': [510, 1950, .30, .027, [220, 330, 440, 587]],
  'room-error': [1300, 280, .26, .038, [155, 110]],
  'loadout-ready': [1780, 880, .14, .028, [196, 294, 392]],
  'loadout-edit': [1110, 550, .13, .022, [294, 220]],
  'turn-pass': [990, 480, .19, .028, [262, 175]],
  'turn-timeout': [460, 140, .30, .051, [123, 82]],
  'clock-warning': [1420, 590, .095, .020, [160]],
  'manual-toggle': [1550, 720, .11, .022, [224, 292]],
  'movement-impulse': [580, 2380, .18, .033, [142, 284]],
  'fall-void': [2400, 200, .48, .061, [112, 57]],
  'teleport-land': [2070, 420, .25, .036, [168, 336, 504]],
  'teleport-miss': [1120, 245, .21, .030, [245, 123]],
  'shield-block': [3360, 760, .22, .044, [440, 262]],
  'critical-impact': [740, 320, .22, .047, [147, 220]],
  'knockout-impact': [560, 160, .34, .056, [110, 82]],
  'support-launch': [1020, 2200, .14, .02, [294]],
  'support-repair': [980, 1940, .28, .032, [330, 440, 587]],
  'support-shield': [2650, 1240, .24, .033, [294, 698]],
  'support-miss': [1470, 480, .13, .018, [247]],
  'chest-health': [1050, 3000, .36, .034, [262, 392, 523, 659]],
  'chest-energy': [580, 3300, .34, .041, [147, 220, 440, 587]],
  'chest-restock': [1970, 765, .27, .042, [185, 277, 370]],
  'chest-spawn': [1070, 2800, .28, .026, [330, 660]],
  'near-short': [2580, 460, .24, .031, [194, 146]],
  'near-long': [850, 2900, .27, .028, [220, 330]],
};

const abilities = {
  brisa: [1790, 430, .44, .043, [262, 392]],
  duna: [2200, 185, .38, .069, [97, 73]],
  casca: [2370, 830, .41, .053, [185, 278, 417]],
  salto: [490, 2480, .24, .046, [147, 294]],
  lumo: [490, 2630, .39, .051, [262, 523, 784]],
  nevoa: [3840, 460, .34, .043, [311, 165]],
  saltoVento: [540, 2880, .31, .049, [196, 311, 466]],
  duplo: [2190, 630, .17, .049, [121, 151]],
  triplo: [1760, 990, .24, .050, [142, 176, 223]],
  leque: [660, 3090, .32, .049, [262, 311, 392]],
  reparo: [970, 2280, .41, .040, [294, 440, 587]],
  pow: [420, 2420, .34, .051, [131, 262, 392]],
  turno: [1660, 510, .24, .038, [147, 294, 440]],
  vitoria: [680, 2400, .64, .065, [196, 294, 392, 494, 587]],
  derrota: [1390, 230, .51, .040, [246, 196, 147, 110]],
  empate: [1050, 570, .44, .038, [196, 294, 246]],
};

export function playActionSound(engine, cue, {position, power, seconds, active} = {}) {
  const selected = cue === 'power-armed' || cue === 'power-disarmed';
  const boost = power === 'tiroForte' ? 20 : /^dano(?:10|30|40|50)$/.test(power) ? Number(power.slice(4)) : 0;
  const profile = boost ? [500 + boost * 23, 1700 + boost * 18, .27, .04 + boost * .0005,
    [123 + boost * 2, 185 + boost * 3, 246 + boost * 4]] :
    cue === 'power' || selected ? abilities[power] : cues[cue];
  if (!profile) return false;
  const [from, to, length, strength, notes] = profile;
  const level = selected ? .44 : cue === 'clock-warning' && seconds <= 2 ? 1.35 : 1;
  const backwards = cue === 'power-disarmed' || cue === 'manual-toggle' && active === false;
  const duration = selected ? Math.min(.19, length) : length;
  engine._noise({kind: from < 900 ? 'brown' : 'white', filter: 'bandpass',
    frequency: backwards ? to : from, endFrequency: backwards ? from : to,
    duration, peak: strength * level, position, attack: .008, sustain: .13, q: .86});
  const pitches = backwards ? notes.toReversed() : notes;
  pitches.forEach((frequency, index) => engine._pluck({frequency, position,
    duration: Math.max(.11, duration * 1.2), delay: index * (selected ? .025 : .055),
    damping: from > 1600 ? .69 : .54, peak: strength * level * (index === 0 ? .53 : .42)}));
  return true;
}
