(() => {
  // Nota: frequência inicial/final, atraso, duração, intensidade e onda.
  const tap = (from, to, duration, gain, wave = 'sine', delay = 0) =>
    [from, to, delay, duration, gain, wave];
  // Textura: filtro, duração, intensidade, largura de banda e atraso.
  const grain = (frequency, duration, gain, q = .85, delay = 0) =>
    [frequency, duration, gain, q, delay];
  const cue = (notes = [], textures = []) => ({notes, textures});
  const motif = (frequencies, gap, duration, gain, wave = 'sine') =>
    cue(frequencies.map((frequency, i) => tap(frequency, frequency, duration, gain, wave, i * gap)));

  window.PrismaSoundbanks = {
    naval: {
      place: cue([tap(158,106,.115,.14)], [grain(780,.075,.2)]),
      slide: cue([], [grain(680,.14,.18,.65)]),
      click: cue([], [grain(1050,.075,.15)]),
      water: cue([tap(290,174,.12,.08)], [grain(1800,.065,.23), grain(1050,.18,.13,.7,.036)]),
      hit: cue([tap(150,55,.24,.31), tap(240,92,.09,.09,'triangle')], [grain(460,.20,.36), grain(1750,.095,.18)]),
      capture: cue([tap(112,43,.36,.32), tap(85,38,.29,.19,'sine',.10)],
        [grain(520,.27,.32), grain(1050,.19,.23,.8,.07), grain(380,.20,.18,.65,.16)]),
      match: motif([180,270],.07,.19,.13,'triangle'),
      miss: cue([], [grain(680,.075,.17)]),
      turn: motif([230,345],.075,.13,.11),
      win: motif([196,294,392],.13,.42,.16,'triangle'),
    },
    'connect-four': {
      place: cue([tap(560,360,.08,.22,'triangle'), tap(245,150,.105,.11,'sine',.023)],
        [grain(2050,.045,.23,1.1), grain(1420,.046,.12,1,.023)]),
      click: cue([tap(390,350,.052,.13,'triangle')]),
      win: motif([392,494,587,784],.066,.21,.17,'triangle'),
      draw: motif([330,277],.08,.14,.13,'triangle'),
      miss: cue([tap(310,210,.13,.16,'triangle')]),
    },
    'entre-pontos': {
      slide: cue([], [grain(2600,.12,.23,.55), grain(4200,.055,.12,.8,.018)]),
      match: cue([tap(760,680,.12,.14), tap(1040,980,.14,.11,'sine',.042)], [grain(3000,.055,.14)]),
      click: cue([], [grain(3300,.045,.2,.7)]),
      turn: motif([540],0,.09,.13),
      win: motif([523,659,784,1047],.051,.24,.14),
      draw: motif([540,450],.083,.17,.11),
      miss: cue([], [grain(450,.135,.18,.65)]),
    },
    memoria: {
      reveal: cue([tap(670,560,.069,.105)], [grain(1750,.092,.20,.75)]),
      match: motif([784,1047],.067,.25,.15),
      miss: cue([tap(415,286,.11,.13)], [grain(700,.08,.12,.5)]),
      click: cue([tap(630,540,.058,.13)]),
      win: motif([659,784,988,1319],.091,.30,.16),
      draw: motif([523,659,523],.09,.20,.10),
    },
    damas: {
      slide: cue([tap(188,145,.09,.18,'triangle')], [grain(690,.06,.20,1.2)]),
      capture: cue([tap(208,109,.125,.23,'triangle'), tap(280,140,.065,.12,'triangle',.042)],
        [grain(920,.07,.25,1.5)]),
      win: motif([220,277,330],.105,.33,.18,'triangle'),
      draw: motif([220,196],.092,.17,.12,'triangle'),
    },
    xadrez: {
      slide: cue([tap(290,270,.08,.13), tap(445,415,.07,.075)], [grain(1080,.075,.15,1.7)]),
      capture: cue([tap(310,212,.10,.16), tap(500,360,.085,.09)],
        [grain(940,.10,.23,1.8), grain(1450,.06,.10,1.4,.025)]),
      turn: cue([tap(415,415,.18,.15), tap(416,415,.14,.075,'triangle',.03)]),
      win: motif([262,330,392,523],.10,.31,.15),
      draw: motif([349,294],.095,.23,.12),
    },
    blackjack: {
      deal: cue([], [grain(3800,.105,.25,.55), grain(690,.045,.12,1,.06)]),
      flip: cue([], [grain(1850,.105,.24,.7), grain(3050,.06,.14,1,.035)]),
      stand: cue([tap(175,127,.082,.12)], [grain(640,.055,.11)]),
      turn: cue([tap(313,296,.12,.11)], [grain(1380,.075,.10)]),
      bust: cue([tap(164,96,.21,.20,'triangle')], [grain(730,.105,.15)]),
      win: motif([294,370,440],.084,.26,.14,'triangle'),
      blackjack: motif([294,370,440,587],.07,.30,.15,'triangle'),
      loss: motif([235,175],.087,.24,.13,'triangle'),
      tie: motif([294,294],.087,.19,.10),
      click: cue([], [grain(1600,.055,.13)]),
    },
  };
})();
