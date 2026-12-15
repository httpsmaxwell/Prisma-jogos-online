// A animação usa o relógio da arena. Cada pose é independente do quadro anterior.
const styles = {
  brisa: {beat: 355, blink: 3200, step: 2.4, tilt: .11, flinch: .14, slump: .22},
  duna:  {beat: 490, blink: 4100, step: 1.4, tilt: .08, flinch: .10, slump: .17},
  casca: {beat: 620, blink: 4900, step:  .8, tilt: .04, flinch: .04, slump: .08},
  salto: {beat: 235, blink: 2800, step: 5.6, tilt: .09, flinch: .18, slump: .27},
  lumo:  {beat: 295, blink: 2300, step: 3.1, tilt: .07, flinch: .12, slump: .19},
  nevoa: {beat: 565, blink: 4400, step: 1.8, tilt: .06, flinch: .16, slump: .24},
};

const kicks = {tijolo: 4, cesto: 3.5, ventosa: 2.8, arcoiris: 4.5, trovao: 5.4, kitmedico: 2, cometa: 1.6, sino: 3.1};
const signed = value => Math.max(-1, Math.min(1, value));

// Coordenadas locais com origem nos pés. O renderer espelha o segundo jogador.
export function characterPose(kit, weapon, {
  now = 0, seat = 0, active = false, angle = 45, stride = null, charge = 0,
  recoil = 0, reaction = 0, result = 0, reduced = false,
} = {}) {
  if (reduced) return {lean: 0, lift: 0, squash: 0, kick: 0, blink: false, accent: 0};

  const style = styles[kit] ?? styles.brisa;
  const time = now + seat * 917;
  const wave = Math.sin(time / style.beat);
  const step = stride == null ? 0 : 4 * stride * (1 - stride);
  const aim = active ? signed((45 - angle) / 40) : 0;
  const kick = recoil * (kicks[weapon] ?? kicks.tijolo);
  const blink = reaction > .55 || (time + 430) % style.blink < 135;
  let lean = style.tilt * (aim * .6 + step + charge * .7) - style.flinch * reaction - kick * .018;
  let lift = step * style.step;
  let squash = wave * .018 + charge * .05 + reaction * .1 - step * .035;
  let accent = wave * .45 + step * .5 - recoil;

  // Cada gesto ocupa só a silhueta do personagem, sem mudar sua posição de jogo.
  const cheer = result > 0 ? (1 + Math.sin(time / 165)) * .5 : 0;
  switch (kit) {
    case 'brisa': // Desliza com o vento e balança o cachecol.
      lean += wave * .025 + cheer * .09;
      lift += cheer * 3;
      accent += Math.sin(time / 170) * .4 + charge * .45;
      break;
    case 'duna': // Passo firme e reverência com o chapéu.
      lean += cheer * .19;
      squash += (step + cheer) * .055;
      accent -= cheer + reaction;
      break;
    case 'casca': // Recolhe a cabeça e comemora balançando o casco.
      squash += reaction * .14 + charge * .07 + step * .045;
      lean += (result > 0 ? .17 : .028) * wave;
      accent -= reaction * .8;
      break;
    case 'salto': // Salta e dobra as orelhas ao aterrissar.
      lift += cheer * cheer * 6 + reaction * 3;
      squash -= cheer * .065;
      accent += (step ? Math.sin(stride * Math.PI * 2) : 0) - charge * .7;
      break;
    case 'lumo': // Pulsa em dois tempos.
      lift += Math.max(0, wave) * (result > 0 ? 4 : .8);
      squash -= Math.sin(time / 140) * (.02 + charge * .025);
      accent += cheer + charge * .6;
      break;
    case 'nevoa': // Flutua lentamente, inclusive ao recuar.
      lift += (wave + 1) * (result > 0 ? 2.7 : 1) + recoil * 1.6;
      lean -= wave * .04;
      accent += Math.sin(time / 410) * .5;
      break;
  }
  if (result < 0) {
    lift = 0;
    lean = style.slump + wave * .012;
    squash = kit === 'casca' ? .24 : .09 + style.slump * .25;
    accent = -.8 + wave * .12;
  }
  return {lean, lift: Math.min(6, lift), squash, kick, blink, accent: signed(accent)};
}
