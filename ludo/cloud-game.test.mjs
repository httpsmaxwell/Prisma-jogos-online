import test from 'node:test';
import assert from 'node:assert/strict';
import {persistentEngine} from '../blackjack/server-common.mjs';
import {handleLudoRequest} from '../supabase/functions/ludo/handler.mjs';
import {ludoAdapter} from './cloud-game.mjs';
import {BASE, FINISH} from './game.mjs';

const ids = Array.from({length: 5}, (_, i) => '10000000-0000-4000-8000-00000000000' + (i + 1));
const engine = persistentEngine(ludoAdapter);
const code = 'ludo-abc1234';
const json = value => new Response(JSON.stringify(value));

function server() {
  const views = new Map(), requests = new Set();
  let row;
  let now = 1000;
  async function fetcher(input, options = {}) {
    const url = new URL(input);
    const eq = key => url.searchParams.get(key)?.slice(3);
    const body = options.body && JSON.parse(options.body);
    switch (url.pathname) {
      case '/auth/v1/user': return json({id: options.headers.Authorization.slice(7)});
      case '/rest/v1/prisma_rooms': return json(row ? [structuredClone(row)] : []);
      case '/rest/v1/prisma_room_views': return json([views.get(eq('user_id'))]);
      case '/rest/v1/prisma_room_requests': return json(requests.has(eq('user_id') + eq('request_id')) ? [{}] : []);
      case '/rest/v1/rpc/prisma_heartbeat_room': return json('refresh');
      case '/rest/v1/rpc/prisma_commit_room': {
        if (body.p_expected !== (row?.version ?? -1)) return json('conflict');
        const version = (row?.version ?? 0) + 1;
        row = {
          game: body.p_game, version, state: structuredClone(body.p_state),
          last_seen: body.p_seen, expires_at: new Date(now + 90000).toISOString(),
        };
        if (body.p_request) requests.add(body.p_actor + body.p_request);
        for (const item of body.p_views) views.set(item.user_id, {version, view: structuredClone(item.view)});
        return json('applied');
      }
      default: throw Error('Rota inesperada: ' + url.pathname);
    }
  }

  return {
    async call(user, action, extra = {}, expected = 200) {
      const response = await handleLudoRequest(new Request('http://localhost/functions/v1/ludo', {
        method: 'POST', headers: {Origin: 'http://localhost', Authorization: 'Bearer ' + ids[user]},
        body: JSON.stringify({code, action, name: 'Pessoa ' + (user + 1), requestId: crypto.randomUUID(), ...extra}),
      }), {url: 'http://mock.local', serviceKey: 'sb_secret_test', fetch: fetcher, now: () => now});
      const result = await response.json();
      assert.equal(response.status, expected, JSON.stringify(result));
      return result.view ?? result;
    },
    advance(ms) { now += ms; },
  };
}

for (const capacity of [2, 3, 4]) test(capacity + ' jogadores entram, jogam na vez e retomam após ausência', async () => {
  const {call, advance} = server();
  const mode = capacity === 3 ? 'quick' : 'classic';
  const created = await call(0, 'create', {config: {capacity, mode}});
  assert.equal(created.capacity, capacity);
  assert.equal(created.mode, mode);
  const one = await call(0, 'command', {command: {type: 'start', revision: created.revision}}, 409);
  assert.match(one.error, /2 a 4/);
  for (let seat = 1; seat < capacity; seat++) await call(seat, 'join');
  await call(capacity, 'join', {}, 409);
  const lobby = await call(0, 'sync');
  await call(1, 'command', {command: {type: 'start', revision: lobby.revision}}, 409);
  const initial = await call(0, 'command', {command: {type: 'start', revision: lobby.revision}});
  assert.equal(initial.match.players.length, capacity);
  assert.equal(initial.match.mode, mode);
  const roll = {type: 'roll', revision: initial.revision, round: initial.matchId, die: 99};
  await call(1, 'command', {command: roll}, 409);
  await call(0, 'command', {command: {...roll, round: 'outra-rodada'}}, 409);
  const requestId = crypto.randomUUID();
  const played = await call(0, 'command', {requestId, command: roll});
  assert.ok(played.match.die >= 1 && played.match.die <= 6);
  const canMove = played.match.die === 6;
  assert.equal(played.match.phase, canMove ? 'move' : 'roll');
  assert.equal(played.match.turn, canMove ? 0 : 1);
  const duplicate = await call(0, 'command', {requestId, command: roll});
  assert.deepEqual(duplicate.match, played.match);
  assert.equal(duplicate.revision, played.revision);
  const codeAccepted = await call(1, 'join');
  assert.equal(codeAccepted.seat, 1);
  assert.deepEqual(codeAccepted.match, played.match);
  await call(1, 'away');
  const paused = await call(0, 'sync');
  assert.equal(paused.pause.active, true);
  const actor = paused.match.turn;
  const next = canMove ? {type: 'move', piece: 0} : {type: 'roll'};
  await call(actor, 'command', {command: {...next, revision: paused.revision, round: paused.matchId}}, 409);
  advance(2000);
  const returned = await call(1, 'sync');
  assert.equal(returned.pause.active, false);
  assert.deepEqual(returned.match, played.match);
  const update = await call(actor, 'command', {command: {...next, revision: returned.revision, round: returned.matchId}});
  assert.equal(update.match.turn, canMove || update.match.die === 6 ? actor : (actor + 1) % capacity);
  await call(1, 'leave');
  const ended = await call(0, 'sync');
  assert.equal(ended.outcome, 'abandoned');
  assert.equal(ended.phase, 'result');
});

for (const mode of ['classic', 'quick']) test('a chegada no modo ' + mode + ' encerra a rodada e a revanche preserva as regras', () => {
  const initial = engine.create({leader: {id: ids[0], name: 'Um'}, config:{mode}, now: 1000});
  initial.dispatch(ids[1], {type: 'join', name: 'Dois'}, 1000);
  initial.dispatch(ids[0], {type: 'start', revision: 1}, 1000);
  const saved = initial.checkpoint();
  saved.data.match.players[0].pieces.fill(mode === 'quick' ? BASE : FINISH);
  saved.data.match.players[0].pieces[3] = FINISH - 1;
  saved.data.match.phase = 'move';
  saved.data.match.die = 1;
  const resumed = engine.restore(saved);
  const before = resumed.view(ids[0], 1000);
  assert.equal(resumed.dispatch(ids[0], {type:'move', piece:3, revision:before.revision, round:before.matchId}, 1000).ok, true);
  const won = resumed.view(ids[0], 1000);
  assert.equal(won.phase, 'result');
  assert.equal(won.outcome, 'win');
  assert.equal(won.match.winner, 0);
  const rematch = {type:'rematch', revision:won.revision, round:won.matchId};
  assert.equal(resumed.dispatch(ids[0], rematch, 1000).ok, false);
  for (const id of ids.slice(0, 2)) {
    assert.equal(resumed.dispatch(id, {type:'message', message:{type:'prisma-rematch-ready', round:won.matchId}}, 1000).ok, true);
  }
  assert.equal(resumed.dispatch(ids[0], rematch, 1000).ok, true);
  const next = resumed.view(ids[0], 1000);
  assert.notEqual(next.matchId, won.matchId);
  assert.equal(next.match.die, null);
  assert.equal(next.phase, 'game');
  assert.equal(next.match.mode, mode);
});
