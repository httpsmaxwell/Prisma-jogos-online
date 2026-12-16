import { KITS, MAPS, WEAPONS } from '../arco/game.mjs';

const skills = ['calmaria', 'escavacao', 'casulo', 'impulso', 'pulso', 'contravento'];
const rules = {
  padrao: ['Duelo padrão', 'Vence quem ficar com mais vida em até 30 turnos. Uma queda no vão tira até 15 de vida.'],
  demolicao: ['Demolição', 'Uma queda no vão encerra o duelo. Disponível nas Ilhas do Céu e na Ponte Suspensa.'],
  ventoForte: ['Vento Forte', 'O vento tem o dobro da intensidade. A queda segue a regra do Duelo padrão.'],
  delay: ['Linha do Tempo', 'Movimento e especiais aumentam o atraso. Joga quem acumulou menos atraso.'],
};
const titles = {computer: 'Contra o computador', local: '2 jogadores', practice: 'Treino'};
const panel = document.createElement('div');
panel.id = 'arco-pregame';
panel.innerHTML = '<section class="prisma-pregame prisma-menu prisma-step" id="ab-menu" aria-labelledby="ab-title">' +
  '<div class="nav-row"><a class="back" href="../index.html">← Página inicial</a><div class="ab-preferences"><button type="button" class="sec" id="ab-theme">Tema</button><button type="button" class="sec" id="ab-sound" aria-pressed="true">Som</button></div></div>' +
  '<div class="ab-cover"><img src="../img/capas/arco.png" alt="" width="600" height="450" fetchpriority="high"><h1 id="ab-title" tabindex="-1">Arco</h1></div>' +
  '<button type="button" class="ab-primary" id="ab-quick" data-engine>Partida rápida · Fácil</button><p class="hint ab-loading" id="ab-loading" role="status">Preparando a arena…</p>' +
  '<div class="prisma-mode-menu ab-modes">' +
  '<button type="button" class="mc" data-online="create"><span class="mc-txt"><strong>Online</strong><span class="d">Duele com um amigo por convite.</span></span><span class="chev" aria-hidden="true">›</span></button>' +
  '<button type="button" class="mc" data-mode="computer"><span class="mc-txt"><strong>Contra o computador</strong><span class="d">Escolha Fácil ou Normal.</span></span><span class="chev" aria-hidden="true">›</span></button>' +
  '<button type="button" class="mc" data-mode="local"><span class="mc-txt"><strong>2 jogadores</strong><span class="d">Alterne os turnos no mesmo aparelho.</span></span><span class="chev" aria-hidden="true">›</span></button>' +
  '<button type="button" class="mc" data-mode="practice"><span class="mc-txt"><strong>Treino</strong><span class="d">Experimente os tiros sem cronômetro.</span></span><span class="chev" aria-hidden="true">›</span></button></div>' +
  '<div class="ab-secondary"><button type="button" class="sec" data-online="join">Entrar com código</button><button type="button" class="sec" data-tutorial>Como jogar</button></div></section>' +
  '<section class="prisma-pregame prisma-step" id="ab-setup" aria-labelledby="ab-setup-title" hidden>' +
  '<div class="nav-row"><button type="button" class="ghost" data-back>← Voltar</button></div>' +
  '<h1 id="ab-setup-title" tabindex="-1"></h1>' +
  '<form id="ab-config"><div id="ab-players"></div>' +
  '<label class="fld" for="ab-difficulty" id="ab-difficulty-label">Dificuldade</label><select id="ab-difficulty"><option value="easy">Fácil</option><option value="normal">Normal</option></select>' +
  '<details class="prisma-settings-details" id="ab-settings"><summary><span class="prisma-settings-label">Personalizar partida<small id="ab-settings-summary"></small></span><span class="prisma-settings-chevron" aria-hidden="true">⌄</span></summary>' +
  '<label class="fld" for="ab-map">Mapa</label><select id="ab-map"></select>' +
  '<label class="fld" for="ab-rule" id="ab-rule-label">Regra</label><select id="ab-rule" aria-describedby="ab-rule-detail"></select><p id="ab-rule-detail" class="hint"></p></details>' +
  '<div class="ab-play"><button type="submit" class="ab-primary" id="ab-play" data-engine>Jogar</button></div></form>' +
  '<button type="button" class="sec ab-help" data-tutorial>Como jogar</button></section>' +
  '<section class="prisma-pregame prisma-step" id="ab-tutorial" aria-labelledby="ab-help-title" hidden>' +
  '<div class="nav-row"><button type="button" class="ghost" id="ab-help-back">← Voltar</button></div>' +
  '<h1 id="ab-help-title" tabindex="-1">Como jogar</h1><div class="ab-instructions">' +
  '<p><strong>Mire e dispare.</strong> No celular, use o joystick e os botões de ângulo. No teclado, ← e → movem, ↑ e ↓ ajustam o ângulo. Segure Disparar ou Espaço para carregar e solte. A guia amarela mostra a inclinação. A azul considera força e vento.</p>' +
  '<p><strong>Use um especial por tiro.</strong> Abra Poderes e toque no selo com × para cancelar. O POW fica disponível com 60 pontos acumulados de dano.</p>' +
  '<p><strong>Jogue dentro do tempo.</strong> Cada turno tem 20 segundos. Se começar a carregar a tempo, pode terminar a carga. No Duelo padrão, ganha quem zerar a vida rival ou tiver mais vida no 30º turno. Vida igual dá empate.</p></div>' +
  '<button type="button" class="ab-primary" id="ab-help-practice" data-engine>Experimentar no Treino</button></section>' +
  '<section class="prisma-pregame prisma-step" id="ab-result" aria-labelledby="ab-result-title" hidden>' +
  '<h1 id="ab-result-title" tabindex="-1"></h1><p id="ab-reason"></p><p class="ab-score" id="ab-score"></p><p class="hint" id="ab-series"></p>' +
  '<button type="button" class="ab-primary" id="ab-rematch">Jogar novamente</button><button type="button" class="sec ab-help" id="ab-result-menu">Voltar ao menu</button></section>' +
  '<section class="prisma-pregame prisma-step" id="ab-exit" aria-labelledby="ab-exit-title" hidden>' +
  '<h1 id="ab-exit-title" tabindex="-1">Sair da partida?</h1><p>A rodada atual será encerrada.</p>' +
  '<button type="button" class="ab-primary" id="ab-continue">Continuar jogando</button><button type="button" class="sec ab-help" id="ab-exit-menu">Sair da partida</button></section>';
document.body.append(panel);

const $ = id => document.getElementById('ab-' + id);
const send = value => window.arcoGodotReceive?.(JSON.stringify(value));
const game = () => document.getElementById('canvas');
const defaults = () => ({
  map:'random', rule:'padrao', difficulty:'easy',
  players:[{kit:'brisa',skill:'calmaria',weapon:'tijolo'},{kit:'casca',skill:'casulo',weapon:'tijolo'}],
});
const storeKey = 'arco_beta_setup';
const read = key => { try { return localStorage.getItem(key); } catch { return null; } };
const write = (key, value) => { try { localStorage.setItem(key, value); } catch {} };
let preferences = {};
try { preferences = JSON.parse(read(storeKey)) || {}; } catch {}
let mode = 'local';
let screen = 'menu';
let tutorialBack = 'menu';
let ready = false;
let sound = read('prisma_sound') !== '0';
let series = [0, 0];

function show(next) {
  screen = next;
  panel.hidden = !next;
  document.body.classList.toggle('arco-preparing', Boolean(next));
  for (const section of panel.children) section.hidden = section.id !== 'ab-' + next;
  game()?.toggleAttribute('inert', Boolean(next));
  if (next) {
    panel.scrollTop = 0;
    panel.querySelector('section:not([hidden]) h1')?.focus({preventScroll:true});
  } else {
    game()?.focus();
  }
}
function addOptions(select, entries) {
  select.replaceChildren(...entries.map(([id, name]) => new Option(name, id)));
}
function makePlayers(count) {
  $('players').replaceChildren();
  for (let index=0; index<count; index++) {
    const group = document.createElement('fieldset');
    const label = mode === 'local' ? 'Jogador ' + (index + 1) : 'Sua escolha';
    group.className = 'ab-loadout';
    group.innerHTML = '<legend>' + label + '</legend>';
    const fields = [
      ['kit','Personagem',Object.entries(KITS).map(([id,item])=>[id,item.name])],
      ['skill','Habilidade',skills.map((id,i)=>[id,Object.values(KITS)[i].skill])],
      ['weapon','Arma',Object.entries(WEAPONS).map(([id,item])=>[id,item.name])],
    ];
    const rows=document.createElement('div');
    rows.className='ab-fields';
    for(const [kind,title,entries] of fields){
      const field=document.createElement('label');
      field.append(title);
      const select=document.createElement('select');
      select.id='ab-'+kind+'-'+index;
      addOptions(select,entries);
      field.append(select);
      rows.append(field);
    }
    group.append(rows);
    $('players').append(group);
  }
}
function setup(nextMode) {
  mode = nextMode;
  const fallback = defaults();
  const choice = {...fallback, ...preferences[mode]};
  $('setup-title').textContent = titles[mode];
  makePlayers(mode === 'local' ? 2 : 1);
  for (const [index, player] of (Array.isArray(choice.players) ? choice.players : fallback.players).entries()) {
    for (const key of ['kit','skill','weapon']) {
      const select = $(key+'-'+index);
      if (select && [...select.options].some(option=>option.value===player[key])) select.value = player[key];
    }
  }
  $('difficulty').value = choice.difficulty === 'normal' ? 'normal' : 'easy';
  $('difficulty').hidden = $('difficulty-label').hidden = mode !== 'computer';
  $('rule').hidden = $('rule-label').hidden = $('rule-detail').hidden = mode === 'practice';
  addOptions($('rule'), Object.entries(rules).map(([id, [name]]) => [id, name]));
  $('rule').value = mode === 'practice' || !Object.hasOwn(rules, choice.rule) ? 'padrao' : choice.rule;
  $('settings').open = false;
  updateMaps(choice.map);
  show('setup');
}
function updateMaps(preferred = $('map').value) {
  const rule = $('rule').value;
  const available = Object.entries(MAPS).filter(([id]) => rule !== 'demolicao' || ['ilhas','ponte'].includes(id));
  addOptions($('map'), [['random','Aleatório'],...available.map(([id,item])=>[id,item.name])]);
  $('map').value = available.some(([id])=>id===preferred) ? preferred : 'random';
  updateSummary();
}
function updateSummary() {
  const [name, description] = rules[$('rule').value];
  const map = MAPS[$('map').value]?.name || 'Mapa aleatório';
  $('settings-summary').textContent = mode === 'practice' ? map : map + ' · ' + name;
  $('rule-detail').textContent = description;
}
function gather() {
  const players = [...$('players').children].map((_, i)=>({
    kit:$('kit-'+i).value, skill:$('skill-'+i).value, weapon:$('weapon-'+i).value,
  }));
  return {mode, players, map:$('map').value, rule:$('rule').value, difficulty:$('difficulty').value};
}
function saveSetup() {
  if (screen !== 'setup') return;
  preferences[mode] = gather();
  write(storeKey, JSON.stringify(preferences));
}

function fullscreen() {
  if (document.fullscreenEnabled && !document.fullscreenElement) {
    document.body.requestFullscreen?.().catch(()=>{});
  }
}
function goMenu() {
  send({type:'menuLocal'});
  send({type:'overlay',open:false});
  if (document.fullscreenElement) document.exitFullscreen?.().catch(()=>{});
  show('menu');
}
function start(config) {
  if (!ready) return;
  series = [0, 0];
  fullscreen();
  send({type:'overlay',open:false});
  send({type:'local',config});
  show('');
}
function setReady() {
  if (ready) return;
  ready = true;
  $('loading').hidden = true;
  for (const button of panel.querySelectorAll('[data-engine]')) button.disabled = false;
  send({type:'soundLocal',enabled:sound});
  document.dispatchEvent(new Event('arco-engine-ready'));
}
function drawSound() {
  $('sound').textContent = sound ? 'Som ligado' : 'Som desligado';
  $('sound').setAttribute('aria-pressed', String(sound));
}
function setTheme(theme) {
  document.documentElement.dataset.theme = theme;
  $('theme').setAttribute('aria-label', theme === 'dark' ? 'Ativar tema claro' : 'Ativar tema escuro');
}

window.arcoGodotLocal = raw => {
  const value = JSON.parse(raw);
  switch (value.type) {
    case 'ready': setReady(); break;
    case 'menu': goMenu(); break;
    case 'onlineStart': show(''); break;
    case 'exit':
      if (!screen) {
        send({type:'overlay',open:true});
        show('exit');
      }
      break;
    case 'sound':
      sound = value.enabled;
      write('prisma_sound', sound ? '1' : '0');
      drawSound();
      break;
    case 'result':
      if (value.winner >= 0) series[value.winner]++;
      $('result-title').textContent = value.title;
      $('reason').textContent = value.reason;
      $('reason').hidden = !value.reason;
      $('score').textContent = value.score;
      $('series').textContent = 'Série ' + series.join(' × ');
      show('result');
      break;
  }
};
for (const button of panel.querySelectorAll('[data-engine]')) button.disabled = true;
if (typeof window.arcoGodotReceive === 'function') setReady();
for (const button of panel.querySelectorAll('[data-mode]')) button.onclick = () => setup(button.dataset.mode);
for (const button of panel.querySelectorAll('[data-online]')) button.onclick = () => {
  if (!window.arcoGodotSend) return;
  show('');
  window.arcoGodotSend(JSON.stringify({type:'open', entry:button.dataset.online, fromMenu:true}));
};
for (const button of panel.querySelectorAll('[data-back]')) button.onclick = goMenu;
for (const button of panel.querySelectorAll('[data-tutorial]')) button.onclick = () => { tutorialBack = screen; show('tutorial'); };
$('help-back').onclick = () => show(tutorialBack);
$('help-practice').onclick = () => setup('practice');
$('quick').onclick = () => start({mode:'quick'});
$('config').onsubmit = event => { event.preventDefault(); saveSetup(); start(gather()); };
$('rule').onchange = () => updateMaps();
$('map').onchange = updateSummary;
$('config').addEventListener('change', saveSetup);
$('rematch').onclick = () => { send({type:'rematchLocal'}); show(''); };
$('result-menu').onclick = $('exit-menu').onclick = goMenu;
$('continue').onclick = () => { send({type:'overlay',open:false}); show(''); };
panel.addEventListener('keydown', event => {
  if (event.key !== 'Escape') return;
  if (screen === 'exit') $('continue').click();
  else if (screen === 'tutorial') $('help-back').click();
  else if (screen === 'setup') goMenu();
});
$('sound').onclick = () => {
  sound = !sound;
  write('prisma_sound', sound ? '1' : '0');
  drawSound();
  if (ready) send({type:'soundLocal',enabled:sound});
};
const themeMedia = matchMedia('(prefers-color-scheme: dark)');
const preferredTheme = () => read('prisma_theme') || (themeMedia.matches ? 'dark' : 'light');
$('theme').onclick = () => {
  const theme = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
  write('prisma_theme', theme);
  setTheme(theme);
};
themeMedia.addEventListener('change',()=>setTheme(preferredTheme()));
window.addEventListener('storage', event => {
  if (event.key === 'prisma_theme') setTheme(preferredTheme());
  if (event.key === 'prisma_sound') {
    sound = event.newValue !== '0';
    drawSound();
    if (ready) send({type:'soundLocal',enabled:sound});
  }
});
setTheme(preferredTheme());
drawSound();
if (/^#arco-[a-z0-9]{7}$/i.test(location.hash)) show('');
else show('menu');
