// @ts-nocheck
// Gerado por node scripts/build-classic-functions.mjs. Não editar diretamente.

// supabase/functions/_shared/heartbeat.mjs
async function handleRoomHeartbeat({ action, code, actor, game, api, reply, responseView }) {
  if (action !== "sync") return null;
  const result = await api("/rest/v1/rpc/prisma_heartbeat_room", { method: "POST", body: { p_code: code, p_actor: actor, p_game: game } });
  if (result === "touched") return responseView();
  if (result === "refresh") return null;
  if (result === "not-found") return reply({ error: "Sala não encontrada. Confira o código ou peça um novo convite." }, 404);
  if (result === "expired") return reply({ error: "Esta sala expirou após ficar inativa. Crie outra sala." }, 410);
  if (result === "forbidden") return reply({ error: "Você não participa desta partida. Entre pelo convite novamente." }, 403);
  return reply({ error: "Não foi possível confirmar a presença. Tente reconectar." }, 503);
}

// supabase/functions/_shared/duel-pause.mjs
var DUEL_SILENCE_MS = 3e4;
var DUEL_WAIT_MS = 6e4;
function withDuelPause(original, {
  restore,
  saved,
  seen = {},
  actor,
  action,
  now,
  maxParticipants = 2,
  participantsFor = (state) => state.players.filter((player) => !player.left),
  deadlineFor = (data) => data?.deadline
}) {
  let engine = original;
  const metadata = structuredClone(saved || {});
  metadata.away = Array.isArray(metadata.away) ? metadata.away : [];
  if (action === "away") {
    if (!metadata.away.includes(actor)) metadata.away.push(actor);
  } else if (action === "join" || action === "sync") metadata.away = metadata.away.filter((id) => id !== actor);
  const contact = { ...seen };
  if (action !== "leave" && action !== "away") contact[actor] = now;
  let state = engine.checkpoint();
  const participants2 = participantsFor(state);
  const active = participants2.length >= 2 && participants2.length <= maxParticipants && !["lobby", "result", "finished", "closed"].includes(state.phase) && !state.data?.over && !(maxParticipants > 2 && state.data?.outcome) && !state.data?.g?.over && !state.data?.match?.round?.done && state.data?.arena?.outcome == null;
  const missing = active ? participants2.filter((player) => metadata.away.includes(player.id) || Number.isFinite(contact[player.id]) && now - contact[player.id] >= DUEL_SILENCE_MS) : [];
  const clockKeys = ["deadline", "unlockAt"];
  const clockDeadline = (value) => value.clock && Number.isFinite(value.clock.startedAt) ? value.clock.startedAt + value.clock.remaining[value.clock.turn] : deadlineFor(value.data);
  if (missing.length) {
    if (!metadata.active) {
      let since = Math.min(...missing.map((player) => metadata.away.includes(player.id) ? now : contact[player.id] + DUEL_SILENCE_MS));
      if (clockDeadline(state) > 0 && clockDeadline(state) <= since)
        since = Math.min(since, ...missing.map((player) => contact[player.id] ?? since));
      metadata.since = since;
    }
    metadata.active = true;
    metadata.missingIds = missing.map((player) => player.id);
  } else {
    if (metadata.active && active) {
      const delay = Math.max(0, now - metadata.since);
      for (const key of clockKeys) if (state.data?.[key] > 0) state.data[key] += delay;
      if (state.clock && Number.isFinite(state.clock.startedAt)) state.clock.startedAt += delay;
      engine = restore(state);
    }
    metadata.active = false;
    metadata.missingIds = [];
  }
  const effectiveTime = (time) => {
    if (metadata.active) return Math.min(time, metadata.since);
    const deadline = clockDeadline(engine.checkpoint());
    if (active && deadline > 0 && deadline <= time && participants2.some((player) => (contact[player.id] ?? 0) < deadline)) return deadline - 1;
    return time;
  };
  return {
    checkpoint: () => ({ ...engine.checkpoint(), duelPause: structuredClone(metadata) }),
    migrateLeader: (...args) => engine.migrateLeader(...args),
    tick(time) {
      engine.tick?.(effectiveTime(time));
    },
    dispatch(id, command, time = now) {
      if (command.type === "finish-wait") {
        const self = engine.checkpoint().players.find((player) => player.id === id && !player.left);
        if (!self || !metadata.active || metadata.missingIds.includes(id) || time < metadata.since + DUEL_WAIT_MS)
          return { ok: false, error: "Aguarde o prazo de reconexão antes de encerrar a partida." };
        const ended = engine.checkpoint();
        ended.phase = "closed";
        ended.players.forEach((player) => {
          player.left = true;
          player.online = false;
        });
        engine = restore(ended);
        metadata.active = false;
        metadata.finished = true;
        return { ok: true };
      }
      if (metadata.active && !["join", "presence", "leave", "signal", "message", "tick"].includes(command.type))
        return { ok: false, error: participants2.length > 2 ? "Partida pausada. Aguarde a reconexão." : "Partida pausada. Aguarde seu amigo voltar." };
      const arenaInput = state.data?.arena && ["charge", "cancelCharge", "fire", "pass"].includes(command.type);
      return engine.dispatch(id, command, arenaInput ? time : effectiveTime(time));
    },
    view(id, time = now) {
      const view = engine.view(id, effectiveTime(time));
      return { ...view, pause: {
        active: Boolean(metadata.active),
        finished: Boolean(metadata.finished),
        since: metadata.since || null,
        waitUntil: metadata.active ? metadata.since + DUEL_WAIT_MS : null,
        remainingMs: metadata.active ? Math.max(0, (deadlineFor(engine.checkpoint().data) || 0) - metadata.since) : null,
        missingIds: metadata.missingIds || [],
        now: time
      } };
    }
  };
}

// blackjack/server-common.mjs
async function handlePersistentRequest(request, env2, adapter, { includeServerClock = false } = {}) {
  const { create: createEngine, restore: restoreEngine } = persistentEngine(adapter);
  const { url, serviceKey, fetch: fetcher = globalThis.fetch, now = Date.now } = env2;
  const receivedAt = includeServerClock ? now() : null;
  const origin = request.headers.get("origin") || "";
  const allowed = !origin || origin === "https://prisma-io.netlify.app" || /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin);
  const cors = { "Access-Control-Allow-Origin": allowed ? origin || "*" : "https://prisma-io.netlify.app", "Access-Control-Allow-Headers": "authorization,apikey,content-type,x-client-info", "Access-Control-Allow-Methods": "POST, GET, OPTIONS", "Vary": "Origin", "Cache-Control": "no-store" };
  const reply = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json; charset=utf-8" } });
  if (!allowed) return reply({ error: "Origem não autorizada." }, 403);
  if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
  if (request.method === "GET") return reply({ service: adapter.game, version: 1, configured: Boolean(url && serviceKey) });
  if (request.method !== "POST") return reply({ error: "Método não permitido." }, 405);
  if (!url || !serviceKey) return reply({ error: "O servidor de salas ainda não foi configurado." }, 503);
  const authorization = request.headers.get("authorization") || "";
  if (!/^Bearer [A-Za-z0-9._-]+$/.test(authorization) || authorization.length > 6e3) return reply({ error: "Entre novamente para recuperar sua identificação." }, 401);
  const serverHeaders = { apikey: serviceKey, "Content-Type": "application/json" };
  if (!serviceKey.startsWith("sb_secret_")) serverHeaders.Authorization = "Bearer " + serviceKey;
  async function api(route, { method = "GET", body, auth = false } = {}) {
    const r = await fetcher(url + route, { method, headers: auth ? { apikey: serviceKey, Authorization: authorization } : serverHeaders, body: body === void 0 ? void 0 : JSON.stringify(body), signal: AbortSignal.timeout(1e4) });
    const value = await r.json().catch(() => null);
    if (!r.ok) {
      if (["Limite de salas ativas atingido.", "Muitas ações. Aguarde um momento."].includes(value?.message)) throw { status: 429, message: value.message };
      if (auth) throw { status: 401, message: "Sua identificação expirou. Tente reconectar." };
      throw { status: 503, message: "Não foi possível acessar o banco de salas. Tente novamente." };
    }
    return value;
  }
  const validId = (value) => typeof value === "string" && /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(value);
  try {
    const user = await api("/auth/v1/user", { auth: true });
    if (!validId(user?.id)) return reply({ error: "Identificação inválida." }, 401);
    const text = await request.text();
    if (text.length > 16e3) return reply({ error: "Ação muito grande." }, 413);
    let input;
    try {
      input = JSON.parse(text);
    } catch {
      return reply({ error: "Ação inválida." }, 400);
    }
    if (!["create", "join", "sync", "command", "leave", "away"].includes(input?.action) || !new RegExp("^" + adapter.prefix + "-[a-z0-9]{7}$").test(input.code || "")) return reply({ error: "Confira o código da sala." }, 400);
    if (input.action !== "sync" && !validId(input.requestId)) return reply({ error: "Identificador da ação inválido." }, 400);
    const code = input.code, actor = user.id, name = String(input.name || "Jogador").trim().slice(0, 20) || "Jogador";
    const roomRoute = "/rest/v1/prisma_rooms?code=eq." + code + "&select=*";
    const responseView = async () => {
      const rows = await api("/rest/v1/prisma_room_views?room_code=eq." + code + "&user_id=eq." + actor + "&select=version,view");
      if (!rows?.[0]) throw { status: 403, message: "Sua participação nesta sala não foi encontrada." };
      const packet = { code, ...rows[0] };
      if (includeServerClock) packet.serverClock = { receivedAt, sentAt: now() };
      return reply(packet);
    };
    const heartbeat = await handleRoomHeartbeat({ action: input.action, code, actor, game: adapter.game, api, reply, responseView });
    if (heartbeat) return heartbeat;
    for (let retry = 0; retry < 5; retry++) {
      const time = now(), rows = await api(roomRoute), row = rows?.[0];
      if (row && new Date(row.expires_at).getTime() <= time) return reply({ error: "Esta sala expirou após ficar inativa. Crie outra sala." }, 410);
      if (input.action === "create" && row) {
        const receipts = await api("/rest/v1/prisma_room_requests?room_code=eq." + code + "&request_id=eq." + input.requestId + "&user_id=eq." + actor + "&select=request_id");
        if (receipts?.length) return responseView();
        return reply({ error: "Esse código já está em uso. Tente criar outra sala." }, 409);
      }
      if (input.action !== "create" && !row) return reply({ error: "Sala não encontrada. Confira o código ou peça um novo convite." }, 404);
      if (row && input.action !== "sync" && input.action !== "create") {
        const receipts = await api("/rest/v1/prisma_room_requests?room_code=eq." + code + "&request_id=eq." + input.requestId + "&user_id=eq." + actor + "&select=request_id");
        if (receipts?.length) return responseView();
      }
      if (row && row.game !== adapter.game) return reply({ error: "Este convite pertence a outro jogo." }, 400);
      let engine = input.action === "create" ? createEngine({ leader: { id: actor, name }, now: time, config: input.config }) : restoreEngine(row.state);
      engine = withDuelPause(engine, { restore: restoreEngine, saved: row?.state?.duelPause, seen: row?.last_seen, actor, action: input.action, now: time, ...adapter.maxPlayers ? { maxParticipants: adapter.maxPlayers } : {}, participantsFor: adapter.pauseParticipants, deadlineFor: adapter.actionDeadline });
      let state = engine.checkpoint(), self = state.players.find((p) => p.id === actor), seen = { ...row?.last_seen || {} };
      if (!["create", "join"].includes(input.action) && (!self || self.left)) return reply({ error: "Você não participa desta partida. Entre pelo convite novamente." }, 403);
      if (input.action === "join") {
        const result = engine.dispatch(actor, { type: "join", name }, time);
        if (!result.ok) return reply({ error: result.error }, 409);
      }
      if (input.action !== "leave") {
        seen[actor] = time;
        engine.dispatch(actor, { type: "presence", online: true }, time);
      }
      for (const p of engine.checkpoint().players) {
        if (p.left || p.id === actor) continue;
        const last = Number(seen[p.id]);
        if (Number.isFinite(last) && time - last > 45e3) engine.dispatch(p.id, { type: "presence", online: false }, last + 45e3);
      }
      state = engine.checkpoint();
      const owner = state.players.find((p) => p.id === state.leaderId);
      if (!owner || owner.left || !owner.online) {
        const next = state.players.find((p) => p.online && !p.left);
        if (next) engine.migrateLeader(next.id, time);
      }
      if (input.action === "command") {
        const source = input.command;
        const fields = { "finish-wait": [], ...adapter.fields, message: ["message"] };
        if (!source || !Object.hasOwn(fields, source.type)) return reply({ error: "Ação não permitida." }, 400);
        const command = { type: source.type };
        for (const key of ["revision", "round", ...fields[source.type]]) if (Object.hasOwn(source, key)) command[key] = source[key];
        const result = engine.dispatch(actor, command, time);
        if (!result.ok) return reply({ error: result.error }, 409);
      } else if (input.action === "leave") {
        engine.dispatch(actor, { type: "leave" }, time);
        delete seen[actor];
        const old = engine.checkpoint(), leader = old.players.find((p) => p.id === old.leaderId);
        if (leader?.left) {
          const next = old.players.find((p) => p.online && !p.left);
          if (next) engine.migrateLeader(next.id, time);
        }
      }
      engine.tick(time);
      state = engine.checkpoint();
      const viewPlayers = adapter.maxPlayers ? [...state.players, ...(row?.state?.players || []).filter((old) => !state.players.some((player) => player.id === old.id)).map((old) => ({ ...old, left: true }))] : state.players;
      const views = viewPlayers.map((p) => ({ user_id: p.id, view: p.left ? { removed: true, players: [], phase: state.phase, version: state.version, now: time, pause: engine.view(p.id, time)?.pause } : engine.view(p.id, time) }));
      const outcome = await api("/rest/v1/rpc/prisma_commit_room", { method: "POST", body: { p_code: code, p_expected: row?.version ?? -1, p_game: adapter.game, p_actor: actor, p_state: state, p_seen: seen, p_views: views, p_request: input.action === "sync" ? null : input.requestId } });
      if (outcome === "conflict") continue;
      if (outcome === "missing") return reply({ error: "A sala expirou ou foi encerrada." }, 410);
      if (outcome === "duplicate") return responseView();
      if (outcome !== "applied") throw Error("Falha ao gravar sala.");
      return responseView();
    }
    return reply({ error: "A mesa recebeu ações ao mesmo tempo. Tente novamente." }, 409);
  } catch (error) {
    return reply({ error: error?.message && error?.status ? error.message : "Não foi possível sincronizar a sala. Tente reconectar." }, error?.status || 503);
  }
}
function persistentEngine(adapter) {
  const run = (initial) => {
    let state = structuredClone(initial);
    const self = (id) => state.players.find((p) => p.id === id);
    const seat = (id) => state.players.findIndex((p) => p.id === id);
    const tick = (time) => {
      if (adapter.tick?.(state, time)) state.revision++;
    };
    return {
      checkpoint: () => structuredClone(state),
      tick,
      migrateLeader(id) {
        if (self(id) && !self(id).left) state.leaderId = id;
      },
      dispatch(actor, command, time) {
        try {
          const p = self(actor), index = seat(actor);
          tick(time);
          if (command.type === "join") {
            if (p) {
              if (p.left) throw Error("Sua participação foi encerrada. Peça uma nova sala.");
              p.online = true;
              p.name = String(command.name || p.name).slice(0, 20);
              return { ok: true };
            }
            const maxPlayers = adapter.capacity?.(state) ?? adapter.maxPlayers ?? 2;
            const seated = adapter.maxPlayers ? state.players.filter((player) => !player.left) : state.players;
            if (seated.length >= maxPlayers || state.phase !== "lobby") throw Error(adapter.maxPlayers ? "A sala está cheia ou a partida já começou." : "Esta sala já tem dois jogadores.");
            const previousPlayers = state.players;
            state.players = seated.slice();
            state.players.push({ id: actor, name: String(command.name || "Jogador").slice(0, 20), online: true, left: false });
            adapter.join(state, time, previousPlayers);
            state.revision++;
            return { ok: true };
          }
          if (!p || p.left) throw Error("Você não participa desta partida.");
          if (command.type === "presence") {
            p.online = Boolean(command.online);
            return { ok: true };
          }
          if (command.type === "leave") {
            p.left = true;
            p.online = false;
            if (!adapter.maxPlayers && state.phase === "lobby" || state.players.every((player) => player.left)) state.phase = "closed";
            if (adapter.onLeave?.(state, index, time) === true) state.revision++;
            return { ok: true };
          }
          if (command.type === "message") {
            const source = command.message;
            if (!source || typeof source !== "object") throw Error("Mensagem inválida.");
            const types = ["prisma-emoji", "prisma-rematch-ready", "prisma-party-offer", "prisma-party-cancel", "prisma-party-accept", "prisma-party-go", "prisma-party-ack", "prisma-party-start", "prisma-party-busy", "prisma-party-left"];
            if (!types.includes(source.type) || JSON.stringify(source).length > 1200) throw Error("Mensagem não permitida.");
            const message = { type: source.type };
            for (const k of ["round", "emoji", "protocol", "id", "target", "code", "at"]) if (["string", "number"].includes(typeof source[k])) message[k] = source[k];
            message.from = p.name;
            if (source.type === "prisma-rematch-ready") {
              if (!adapter.over(state) || String(source.round) !== String(adapter.round(state))) throw Error("A rodada ainda não terminou.");
              state.ready ??= [];
              if (!state.ready.includes(actor)) state.ready.push(actor);
            }
            state.events.push({ id: crypto.randomUUID(), actor, at: time, message });
            state.events = state.events.slice(-12);
            return { ok: true };
          }
          if (command.revision !== state.revision && !adapter.acceptPreviousRevision?.(state, index, command)) throw Error("A partida foi atualizada. Aguarde a sincronização e tente novamente.");
          if (command.type === "rematch") {
            const participants2 = adapter.rematchPlayers?.(state) ?? state.players;
            if (participants2.length < 2 || !adapter.over(state) || !participants2.every((x) => !x.left && (state.ready || []).includes(x.id))) throw Error("Aguarde a confirmação da revanche.");
            state.ready = [];
          }
          adapter.command(state, index, command, time);
          state.revision++;
          return { ok: true };
        } catch (error) {
          return { ok: false, error: error.message || "Jogada inválida." };
        }
      },
      view(id, time) {
        const index = seat(id);
        if (index < 0) return null;
        return { ...adapter.view(state, index, time), seat: index, revision: state.revision, phase: state.phase, leaderId: state.leaderId, players: state.players.map((p) => ({ ...p })), events: state.events, ready: state.ready || [] };
      }
    };
  };
  return { create: ({ leader, now, config }) => run({ players: [{ ...leader, online: true, left: false }], leaderId: leader.id, phase: "lobby", revision: 0, events: [], ready: [], data: adapter.create(config, now) }), restore: run };
}

// ludo/game.mjs
var TRACK = [
  [6, 1],
  [6, 2],
  [6, 3],
  [6, 4],
  [6, 5],
  [5, 6],
  [4, 6],
  [3, 6],
  [2, 6],
  [1, 6],
  [0, 6],
  [0, 7],
  [0, 8],
  [1, 8],
  [2, 8],
  [3, 8],
  [4, 8],
  [5, 8],
  [6, 9],
  [6, 10],
  [6, 11],
  [6, 12],
  [6, 13],
  [6, 14],
  [7, 14],
  [8, 14],
  [8, 13],
  [8, 12],
  [8, 11],
  [8, 10],
  [8, 9],
  [9, 8],
  [10, 8],
  [11, 8],
  [12, 8],
  [13, 8],
  [14, 8],
  [14, 7],
  [14, 6],
  [13, 6],
  [12, 6],
  [11, 6],
  [10, 6],
  [9, 6],
  [8, 5],
  [8, 4],
  [8, 3],
  [8, 2],
  [8, 1],
  [8, 0],
  [7, 0],
  [6, 0]
];
var COLORS = [
  { id: "vermelho", name: "Vermelho", base: [0, 0], start: 0, home: [7, 1], step: [0, 1] },
  { id: "verde", name: "Verde", base: [0, 9], start: 13, home: [1, 7], step: [1, 0] },
  { id: "amarelo", name: "Amarelo", base: [9, 9], start: 26, home: [7, 13], step: [0, -1] },
  { id: "azul", name: "Azul", base: [9, 0], start: 39, home: [13, 7], step: [-1, 0] }
];
var SAFE = /* @__PURE__ */ new Set([0, 8, 13, 21, 26, 34, 39, 47]);
var BASE = -1;
var HOME = 51;
var FINISH = 56;
function goalFor(mode) {
  return mode === "quick" ? 1 : 4;
}
function createGame(count, mode = "classic") {
  if (![2, 3, 4].includes(count)) throw new RangeError("Escolha de 2 a 4 jogadores.");
  const seats = count === 2 ? [0, 2] : COLORS.slice(0, count).map((_, index) => index);
  return {
    players: seats.map((color) => ({ color, pieces: Array(4).fill(BASE) })),
    turn: 0,
    die: null,
    phase: "roll",
    winner: null,
    mode
  };
}
function trackIndex(color, progress) {
  return progress >= 0 && progress < HOME ? (COLORS[color].start + progress) % TRACK.length : null;
}
function target(progress, die) {
  if (progress === BASE) return die === 6 ? 0 : null;
  return progress + die <= FINISH ? progress + die : null;
}
function legalMoves(game) {
  if (game.phase !== "move") return [];
  const { pieces, color } = game.players[game.turn];
  return pieces.flatMap((progress, piece) => {
    const to = target(progress, game.die);
    if (to === null) return [];
    const index = trackIndex(color, to);
    if (index !== null && !SAFE.has(index) && pieces.includes(to)) return [];
    return [{ piece, to }];
  });
}
function roll(game, die) {
  if (game.phase !== "roll" || !Number.isInteger(die) || die < 1 || die > 6) return game;
  const next = { ...game, die, phase: "move" };
  return legalMoves(next).length ? next : nextTurn(next);
}
function pass(game) {
  if (game.phase !== "pass") return game;
  return nextTurn(game);
}
function nextTurn(game) {
  return { ...game, phase: "roll", turn: (game.turn + 1) % game.players.length };
}
function move(game, piece) {
  const selected = legalMoves(game).find((option) => option.piece === piece);
  if (!selected) return null;
  const { to } = selected;
  const { color } = game.players[game.turn];
  const square = trackIndex(color, to);
  const captures = [];
  const players = game.players.map((player, index) => {
    if (index === game.turn) {
      return { ...player, pieces: player.pieces.map((progress, id) => id === piece ? to : progress) };
    }
    if (square === null || SAFE.has(square)) return player;
    return { ...player, pieces: player.pieces.map((progress, id) => {
      if (trackIndex(player.color, progress) !== square) return progress;
      captures.push({ color: player.color, piece: id });
      return BASE;
    }) };
  });
  const arrived = players[game.turn].pieces.filter((progress) => progress === FINISH).length;
  const winner = arrived >= goalFor(game.mode) ? game.turn : null;
  const extra = game.die === 6 && winner === null;
  return {
    game: {
      ...game,
      players,
      winner,
      turn: winner !== null || extra ? game.turn : (game.turn + 1) % players.length,
      phase: winner === null ? "roll" : "finished"
    },
    captures,
    extra,
    to
  };
}

// ludo/cloud-game.mjs
var participants = (state) => state.players.filter((player) => !player.left);
function startMatch(state) {
  const players = participants(state);
  if (players.length < 2 || players.length > state.data.capacity)
    throw Error("Reúna de 2 a 4 jogadores para começar.");
  if (players.some((player) => !player.online)) throw Error("Aguarde todos se conectarem.");
  state.players = players;
  state.phase = "game";
  state.data.match = createGame(players.length, state.data.mode);
  state.data.matchId = crypto.randomUUID();
  state.data.outcome = null;
  state.data.lastMove = null;
}
function rollDie() {
  const value = new Uint8Array(1);
  do {
    crypto.getRandomValues(value);
  } while (value[0] >= 252);
  return value[0] % 6 + 1;
}
var ludoAdapter = {
  game: "ludo",
  prefix: "ludo",
  maxPlayers: 4,
  capacity: (state) => state.data.capacity,
  fields: { start: [], roll: [], move: ["piece"], pass: [], rematch: [] },
  create: (config) => ({
    capacity: [2, 3, 4].includes(config?.capacity) ? config.capacity : 4,
    mode: config?.mode === "quick" ? "quick" : "classic",
    match: null,
    matchId: null,
    outcome: null,
    lastMove: null
  }),
  join() {
  },
  onLeave(state) {
    if (state.phase !== "game") return false;
    state.data.outcome = "abandoned";
    if (state.players.every((player) => player.left)) state.phase = "closed";
    else state.phase = "result";
    return true;
  },
  command(state, seat, command) {
    const { data } = state;
    if (command.type === "start" || command.type === "rematch") {
      if (command.type === "start") {
        if (state.phase !== "lobby") throw Error("A partida já começou.");
        if (state.players[seat].id !== state.leaderId) throw Error("Somente o líder pode começar a partida.");
      } else if (command.round !== data.matchId || state.phase !== "result") {
        throw Error("Confira a rodada antes de começar a revanche.");
      }
      startMatch(state);
      return;
    }
    if (state.phase !== "game" || command.round !== data.matchId) throw Error("Esta partida não aceita jogadas agora.");
    if (state.players.some((player) => player.left || !player.online)) throw Error("Aguarde todos se reconectarem.");
    if (seat !== data.match.turn) throw Error("Aguarde sua vez.");
    if (command.type === "roll" && data.match.phase === "roll") {
      data.match = roll(data.match, rollDie());
      data.lastMove = null;
    } else if (command.type === "pass" && data.match.phase === "pass") {
      data.match = pass(data.match);
      data.lastMove = null;
    } else if (command.type === "move") {
      const result = move(data.match, command.piece);
      if (!result) throw Error("Escolha uma peça que possa avançar.");
      data.match = result.game;
      data.lastMove = { seat, captures: result.captures, extra: result.extra, to: result.to };
      if (result.game.winner !== null) {
        data.outcome = "win";
        state.phase = "result";
      }
    } else {
      throw Error("Ação indisponível nesta etapa.");
    }
  },
  over: (state) => state.phase === "result",
  round: (state) => state.data.matchId,
  rematchPlayers: participants,
  view: ({ data }) => ({ ...data })
};

// supabase/functions/ludo/handler.mjs
var handleLudoRequest = (request, env2) => handlePersistentRequest(request, env2, ludoAdapter);

// ludo-entry.mjs
var keys = JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") || "{}");
var env = { url: Deno.env.get("SUPABASE_URL"), serviceKey: keys.default || Object.values(keys).find((k) => typeof k === "string" && k.startsWith("sb_secret_")) || Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") };
Deno.serve((request) => handleLudoRequest(request, env));
