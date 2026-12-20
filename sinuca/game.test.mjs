import test from 'node:test';
import assert from 'node:assert/strict';
import {ballGroup, createGame, placeCue, pocketedBalls, shoot, teamFor} from './game.mjs';
import {canPlace, FELT_DRAG, RADIUS, shotSpeed, simulate} from './physics.mjs';
import {computerPlace, computerShot} from './computer.mjs';
import {interpolateBalls} from './replay.mjs';
import {sinucaAdapter} from './cloud-game.mjs';
import {TABLE_THEMES} from './table-themes.mjs';
import {persistentEngine} from '../blackjack/server-common.mjs';

const rack = createGame(2);
const aimUp = -Math.PI / 2;
const vertical = (balls, objectId) => balls.map(ball => ball.id === 0 ? {...ball,x:450,y:180}
  : ball.id === objectId ? {...ball,x:450,y:60,down:false} : {...ball,down:true});

test('cada tema pode ser sorteado e permanece após tacar e repor a branca',()=>{
  const themes = ['jacaranda','mare','vinho','onix','the-rock'];
  assert.deepEqual(Object.keys(TABLE_THEMES),themes);
  for (const [index,theme] of themes.entries()) {
    const game = createGame(2,{random:()=>(index + .5) / themes.length});
    assert.equal(game.tableTheme,theme);
    const missed = shoot(game,aimUp,.4);
    assert.equal(missed.phase,'place');
    assert.equal(missed.tableTheme,theme);
    assert.equal(placeCue(missed,225,225).tableTheme,theme);
  }
  const named = createGame(2,{tableChoice:'the-rock',random:()=>assert.fail('mesa escolhida não usa sorteio')});
  assert.equal(named.tableTheme,'the-rock');
  assert.throws(()=>createGame(2,{tableChoice:'constructor'}),/Escolha uma das mesas/);
});

test('a abertura é determinística e o cliente reproduz a posição confirmada pelo motor',()=>{
  const first = simulate(rack.balls,0,1,true);
  const second = simulate(rack.balls,0,1);
  assert.equal(first.first,1);
  assert.deepEqual(first.frames.at(-1),second.balls);
  assert.deepEqual(first.balls,second.balls);
  assert(first.events.some(event=>event.type==='ball' && event.strength>0));
  assert(first.events.every(event=>event.frame>0 && event.frame<first.frames.length));
  assert.equal(second.events.length,0);
  const halfway=interpolateBalls(first.frames,.5);
  assert.equal(halfway[0].x,(first.frames[0][0].x+first.frames[1][0].x)/2);
  assert(first.balls.some((ball,index)=>ball.x !== rack.balls[index].x));
  assert.equal(rack.balls[0].x,225);
});

test('a saída forte espalha o triângulo e o replay reproduz a tacada confirmada',()=>{
  for (const count of [2,3,4]) {
    const initial = createGame(count);
    for (const angle of [-.024,0,.024]) {
      const result = shoot(initial,angle,1);
      const {lastShot} = result;
      const replay = simulate(lastShot.from,lastShot.angle,lastShot.power,true,lastShot.speed,lastShot.spinX,lastShot.spinY,lastShot.rollDrag);
      const tableHits = new Set(replay.events.filter(event=>event.type==='rail' && event.id!==0).map(event=>event.id));
      const distances = replay.balls.slice(1).map((ball,index)=>{
        const start = initial.balls[index+1];
        return Math.hypot(ball.x-start.x,ball.y-start.y);
      });
      assert.equal(result.lastShot.foul,null);
      assert.deepEqual(replay.frames.at(-1),result.balls);
      assert(tableHits.size>=4);
      assert(distances.reduce((sum,distance)=>sum+distance,0)/distances.length>=6*2*RADIUS);
    }
  }
});

test('a potência continua progressiva e o reforço favorece as tacadas fortes',()=>{
  assert(shotSpeed(.15,false) - (75 + .15*1130)<2);
  assert(shotSpeed(1,true)>shotSpeed(1,false));
  for (const opening of [false,true]) {
    const speeds = [.08,.25,.5,.75,1].map(power=>shotSpeed(power,opening));
    assert(speeds.every((speed,index)=>index===0 || speed>speeds[index-1]));
  }
});

test('o ponto de impacto muda a posição final da branca e o replay reproduz o efeito',()=>{
  const balls = [{id:0,x:310,y:200},{id:1,x:380,y:200}];
  const game = {...rack,balls,shot:1};
  const neutral = shoot(game,0,.5);
  const draw = shoot(game,0,.5,0,-.7);
  const follow = shoot(game,0,.5,0,.7);
  assert(draw.balls[0].x < balls[0].x);
  assert(follow.balls[0].x > neutral.balls[0].x);
  const {from,angle,power,speed,spinX,spinY,rollDrag} = follow.lastShot;
  assert.deepEqual(simulate(from,angle,power,true,speed,spinX,spinY,rollDrag).balls,follow.balls);
  assert.equal(shoot(game,0,.5,.7,.7),null);
  assert.equal(shoot(game,0,.5,'0',.3),null);

  const rail = [{id:0,x:780,y:180}];
  const left = simulate(rail,0,.5,false,speed,-.7,0);
  const right = simulate(rail,0,.5,false,speed,.7,0);
  assert(left.balls[0].y < rail[0].y);
  assert(right.balls[0].y > rail[0].y);
});

test('as tacadas novas perdem menos velocidade no feltro e preservam a partida antiga no replay',()=>{
  const balls = [{id:0,x:100,y:180,down:false}];
  const power = 1, speed = shotSpeed(power,false);
  const legacy = simulate(balls,0,power,true,speed);
  const updated = simulate(balls,0,power,true,speed,0,0,FELT_DRAG);
  const distance = ({frames}) => frames.slice(1).reduce((sum,frame,index)=>
    sum + Math.abs(frame[0].x - frames[index][0].x),0);
  assert(Math.abs(updated.frames[1][0].x - legacy.frames[1][0].x) < .2);
  assert(distance(updated) > distance(legacy) * 1.3);
  assert(updated.frames.length > legacy.frames.length);
});

test('o jogador limpa o grupo antes de encaçapar a bola 8',()=>{
  const game = {...rack,groups:[0,1],balls:vertical(rack.balls,8)};
  const win = shoot(game,aimUp,.7);
  assert.equal(win.phase,'finished');
  assert.equal(win.winner,0);
  assert.deepEqual(win.pocketed,[8]);
  const replay=simulate(game.balls,aimUp,.7,true);
  const pocket=replay.events.find(event=>event.type==='pocket'&&event.id===8);
  assert.equal(pocket.x,450);
  assert.equal(pocket.y,0);
  const object = game.balls.find(ball=>ball.id===1);
  Object.assign(object,{down:false,x:180,y:90});
  const loss = shoot(game,aimUp,.7);
  assert.equal(loss.winner,1);
  assert.equal(loss.lastShot.foul,'eight');
});

test('em três jogadores cada grupo tem quatro bolas e uma 8 prematura volta à mesa',()=>{
  const game = createGame(3);
  const counts = [0,1,2].map(group=>game.balls.filter(ball=>ballGroup(ball.id,3)===group).length);
  assert.deepEqual(counts,[4,4,4]);
  const balls = vertical(game.balls,8);
  Object.assign(balls.find(ball=>ball.id===1),{down:false,x:180,y:90});
  const result = shoot({...game,balls},aimUp,.7);
  assert.equal(result.winner,null);
  assert.equal(result.turn,1);
  assert.equal(result.phase,'place');
  assert.equal(result.balls.find(ball=>ball.id===8).down,false);
  assert.deepEqual(result.pocketed,[]);
});

test('o retorno acumula na ordem das caçapas e aceita partidas salvas sem histórico',()=>{
  const game = {...rack,balls:vertical(rack.balls,9)};
  Object.assign(game.balls.find(ball=>ball.id===10),{x:300,y:320,down:false});
  const first = shoot(game,aimUp,.7);
  assert.deepEqual(first.pocketed,[9]);
  const next = {...first,balls:vertical(first.balls,10)};
  const second = shoot(next,aimUp,.7);
  assert.deepEqual(second.pocketed,[9,10]);
  const {pocketed,...legacy} = first;
  const recovered = pocketedBalls(legacy);
  assert.equal(recovered.at(-1),9);
  assert(!recovered.includes(0));
});

test('duplas revezam os parceiros e uma falta entrega a branca à equipe adversária',()=>{
  const game = createGame(4);
  const scored = shoot({...game,balls:vertical(game.balls,1)},aimUp,.7);
  assert.deepEqual(scored.groups,[0,1]);
  assert.equal(scored.turn,2);
  assert.equal(teamFor(scored.turn,4),0);
  const foul = shoot(scored,0,.2);
  assert.equal(foul.turn,1);
  assert.equal(foul.phase,'place');
  const spot = computerPlace(foul);
  assert(canPlace(foul.balls,spot.x,spot.y));
  assert.equal(placeCue(foul,0,0),null);
  assert.equal(placeCue(foul,spot.x,spot.y).phase,'aim');
});

test('computadores conseguem receber a branca e executar tacadas válidas para o motor',()=>{
  let game = createGame(3);
  for (let index = 0; index < 30 && game.winner === null; index++) {
    if (game.phase === 'place') {
      const {x,y} = computerPlace(game);
      game = placeCue(game,x,y);
    }
    const {angle,power} = computerShot(game);
    game = shoot(game,angle,power);
    assert(game);
  }
  assert(game.shot > 0);
});

test('a dificuldade muda a decisão e o Difícil avalia a saída forte com a física da mesa',()=>{
  const game = createGame(2,{tableChoice:'jacaranda'});
  const easy = computerShot(game,'easy',()=>.7);
  const medium = computerShot(game,'mid');
  const hard = computerShot(game,'hard');
  assert.notEqual(easy.angle,medium.angle);
  assert(easy.power < medium.power);
  assert.equal(hard.power,1);
  for (const {angle,power} of [easy,medium,hard]) assert.equal(shoot(game,angle,power).lastShot.foul,null);
});

test('a sala autoriza apenas o jogador da vez e guarda a jogada para os quatro perfis',()=>{
  const ids = ['a','b','c','d'];
  const engine = persistentEngine(sinucaAdapter).create({leader:{id:'a',name:'Ana'},config:{capacity:4}});
  for (const id of ids.slice(1)) assert(engine.dispatch(id,{type:'join',name:id},1000).ok);
  const start = {type:'start',revision:engine.view('a',1000).revision,tableTheme:'the-rock'};
  assert.equal(engine.dispatch('b',start,1000).ok,false);
  assert.equal(engine.dispatch('a',{...start,tableTheme:'invalida'},1000).ok,false);
  assert.equal(engine.view('a',1000).phase,'lobby');
  assert(engine.dispatch('a',start,1000).ok);
  const initial = engine.view('a',1000);
  assert.equal(initial.match.tableTheme,'the-rock');
  const command = {type:'shoot',round:initial.matchId,revision:initial.revision,angle:0,power:1,spinX:.2,spinY:-.4};
  assert.equal(engine.dispatch('b',command,1000).ok,false);
  assert.equal(engine.dispatch('a',{...command,power:900},1000).ok,false);
  assert(engine.dispatch('a',command,1000).ok);
  const confirmed = engine.view('a',1000).match;
  assert.equal(confirmed.tableTheme,initial.match.tableTheme);
  assert.equal(confirmed.shot,1);
  assert.equal(confirmed.lastShot.speed,shotSpeed(1,true));
  assert.equal(confirmed.lastShot.spinX,.2);
  assert.equal(confirmed.lastShot.spinY,-.4);
  for (const id of ids) assert.deepEqual(engine.view(id,1000).match,confirmed);
  const saved = persistentEngine(sinucaAdapter).restore(engine.checkpoint());
  assert.deepEqual(saved.view('c',1000).match,confirmed);
});
