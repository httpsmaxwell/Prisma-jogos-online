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
  const participants = participantsFor(state);
  const active = participants.length >= 2 && participants.length <= maxParticipants && !["lobby", "result", "finished", "closed"].includes(state.phase) && !state.data?.over && !(maxParticipants > 2 && state.data?.outcome) && !state.data?.g?.over && !state.data?.match?.round?.done && state.data?.arena?.outcome == null;
  const missing = active ? participants.filter((player) => metadata.away.includes(player.id) || Number.isFinite(contact[player.id]) && now - contact[player.id] >= DUEL_SILENCE_MS) : [];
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
    if (active && deadline > 0 && deadline <= time && participants.some((player) => (contact[player.id] ?? 0) < deadline)) return deadline - 1;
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
        return { ok: false, error: participants.length > 2 ? "Partida pausada. Aguarde a reconexão." : "Partida pausada. Aguarde seu amigo voltar." };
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
            const participants = adapter.rematchPlayers?.(state) ?? state.players;
            if (participants.length < 2 || !adapter.over(state) || !participants.every((x) => !x.left && (state.ready || []).includes(x.id))) throw Error("Aguarde a confirmação da revanche.");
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

// sinal-duplo/game.mjs
var SYMBOL_IDS = Object.freeze(Array.from({ length: 18 }, (_, index) => index));
var TOTAL_ROUNDS = 8;
var REVEAL_MS = 2e3;
var FLOW_SECONDS = 60;
var FLOW_INPUT_DELAY = 350;
var RELAY_SECONDS = 20;
var RELAY_RETRY_DELAY = 600;
function shuffled(values, random) {
  const result = [...values];
  for (let index = result.length - 1; index > 0; index--) {
    const other = Math.floor(random() * (index + 1));
    [result[index], result[other]] = [result[other], result[index]];
  }
  return result;
}
function createSignalPair(density, previous = [], random = Math.random, mode = "classic") {
  if (density !== 4 && density !== 6) throw new Error("Escolha quatro ou seis símbolos.");
  const deck = shuffled(SYMBOL_IDS, random);
  const carry = mode === "chain" ? previous.at(-1) ?? null : null;
  if (carry !== null) {
    deck.splice(deck.indexOf(carry), 1);
    const fresh = deck.findIndex((symbol) => !previous.includes(symbol));
    const [next] = deck.splice(fresh, 1);
    deck.unshift(carry, next);
  } else if (previous.includes(deck[0]) && previous.includes(deck[1])) {
    [deck[1], deck[2]] = [deck[2], deck[1]];
  }
  const solution = deck.slice(0, 2);
  return {
    solution,
    carry,
    reference: shuffled(deck.slice(0, density), random),
    response: shuffled([...solution, ...deck.slice(density, 2 * density - 2)], random)
  };
}
function createTripleChallenge(density, previous, random) {
  const deck = shuffled(SYMBOL_IDS, random);
  if (deck[0] === previous?.[0]) [deck[0], deck[1]] = [deck[1], deck[0]];
  const [common, ab, ac, bc, ...extras] = deck;
  const perRow = density - 3;
  const references = [[ab, ac], [ab, bc], [ac, bc]].map((pair, index) => shuffled([common, ...pair, ...extras.slice(index * perRow, (index + 1) * perRow)], random));
  return {
    reference: references[0],
    extraReferences: references.slice(1),
    solution: [common],
    response: shuffled([common, ab, ac, bc, ...extras.slice(0, density - 4)], random)
  };
}
function createSignalRules({ solo = false, random = Math.random } = {}) {
  const allowedSeconds = solo ? [0, 10, 20] : [10, 20];
  const modes = ["classic", "chain", "flow", "triple", ...solo ? [] : ["relay"]];
  const minimum = solo ? 1 : 2;
  function configFor(source) {
    const density = source?.density ?? 6;
    const mode = source?.mode ?? "classic";
    const seconds = mode === "flow" ? FLOW_SECONDS : mode === "relay" ? RELAY_SECONDS : source?.seconds ?? (solo ? 0 : 10);
    if (![4, 6].includes(density) || mode !== "flow" && !allowedSeconds.includes(seconds)) {
      throw new Error("Escolha a quantidade de símbolos e um tempo válido.");
    }
    if (!modes.includes(mode)) throw new Error("Escolha um modo de jogo válido.");
    return { density, seconds, mode };
  }
  function create(config) {
    return {
      config: configFor({
        density: [4, 6].includes(config?.density) ? config.density : 6,
        seconds: allowedSeconds.includes(config?.seconds) ? config.seconds : solo ? 0 : 10,
        mode: modes.includes(config?.mode) ? config.mode : "classic"
      }),
      capacity: solo ? 1 : [2, 3, 4].includes(config?.capacity) ? config.capacity : 4,
      matchId: null,
      roundId: null,
      round: 0,
      deadline: null,
      pair: null,
      scores: [],
      selections: [],
      roundScores: null,
      winners: []
    };
  }
  function flowPair(data, index) {
    if (!data.flow.pairs[index]) {
      const previous = data.flow.pairs.at(-1)?.solution;
      data.flow.pairs.push({ id: crypto.randomUUID(), ...createSignalPair(data.config.density, previous, random) });
    }
    return data.flow.pairs[index];
  }
  function openRound(state, time) {
    const data = state.data;
    state.phase = "search";
    data.round++;
    data.roundId = crypto.randomUUID();
    data.pair = data.config.mode === "triple" ? createTripleChallenge(data.config.density, data.pair?.solution, random) : createSignalPair(data.config.density, data.pair?.solution, random, data.config.mode);
    data.selections = state.players.map(() => null);
    data.roundScores = null;
    data.deadline = data.config.seconds ? time + data.config.seconds * 1e3 : null;
    if (data.config.mode === "relay") {
      const offset = (data.round - 1) % state.players.length;
      const candidates = [...state.players.slice(offset), ...state.players.slice(0, offset)];
      const holder = candidates.find((player) => player.online && !player.left);
      data.relay = { holderId: holder?.id ?? null, unlockAt: 0, event: null };
    }
  }
  function start(state, time, config = state.data.config) {
    const players = state.players.filter((player) => !player.left);
    if (players.length < minimum) throw new Error("Reúna pelo menos duas pessoas para jogar.");
    if (players.some((player) => !player.online)) throw new Error("Aguarde todos se conectarem para começar.");
    state.players = players;
    const data = state.data;
    data.config = config;
    data.matchId = crypto.randomUUID();
    data.round = 0;
    data.pair = null;
    data.scores = players.map(() => 0);
    data.winners = [];
    delete data.flow;
    delete data.relay;
    if (config.mode === "flow") {
      data.flow = { pairs: [], players: players.map(() => ({ index: 0, earned: null, unlockAt: 0 })) };
      flowPair(data, 0);
      data.deadline = time + FLOW_SECONDS * 1e3;
      state.phase = "search";
    } else {
      openRound(state, time);
    }
  }
  function reveal(state, time) {
    const data = state.data;
    data.roundScores = data.relay ? state.players.map((player) => player.id === data.relay.holderId ? -1 : 0) : data.selections.map((selection) => selection?.filter((symbol) => data.pair.solution.includes(symbol)).length ?? 0);
    data.scores = data.scores.map((score, seat) => score + data.roundScores[seat]);
    state.phase = "reveal";
    data.deadline = data.config.seconds ? time + REVEAL_MS : null;
  }
  function advance(state, time) {
    if (state.data.round < TOTAL_ROUNDS) {
      openRound(state, time);
      return;
    }
    finish(state);
  }
  function finish(state) {
    state.phase = "finished";
    const ranking = state.players.flatMap((player, seat) => player.left ? [] : [{ id: player.id, score: state.data.scores[seat] }]);
    const best = Math.max(...ranking.map((entry) => entry.score));
    state.data.winners = ranking.filter((entry) => entry.score === best).map((entry) => entry.id);
    state.data.deadline = null;
  }
  function tick(state, time) {
    const { deadline } = state.data;
    if (deadline === null || !state.players.some((player) => player.online && !player.left)) return false;
    if (time < deadline) return replaceMissingHolder(state);
    if (state.phase === "search" && state.data.flow) finish(state);
    else if (state.phase === "search") reveal(state, time);
    else if (state.phase === "reveal") advance(state, time);
    else return false;
    return true;
  }
  function canSubmit(state, seat, time) {
    const player = state.players[seat];
    const data = state.data;
    return state.phase === "search" && player.online && !player.left && (!data.relay || data.relay.holderId === player.id && time >= data.relay.unlockAt && state.players.some((other) => other.id !== player.id && other.online && !other.left)) && (data.flow ? time >= data.flow.players[seat].unlockAt : data.selections[seat] === null) && (data.deadline === null || time < data.deadline);
  }
  function revealWhenReady(state, time) {
    if (state.data.flow || state.data.relay) return false;
    if (state.phase === "search" && state.players.some((player) => player.online && !player.left) && state.players.every((player, seat) => player.left || state.data.selections[seat] !== null)) {
      reveal(state, time);
      return true;
    }
    return false;
  }
  function renewRelayChallenge(data) {
    data.roundId = crypto.randomUUID();
    data.pair = createSignalPair(data.config.density, data.pair.solution, random);
  }
  function replaceMissingHolder(state) {
    const { data } = state;
    if (!data.relay || state.phase !== "search") return false;
    const holder = state.players.find((player) => player.id === data.relay.holderId);
    if (holder?.online && !holder.left) return false;
    const next = state.players.find((player) => player.online && !player.left);
    if (!next) return false;
    data.relay = { holderId: next.id, unlockAt: 0, event: { type: "absence" } };
    renewRelayChallenge(data);
    return true;
  }
  function onLeave(state, time) {
    if (state.data.relay && ["search", "reveal"].includes(state.phase) && state.players.filter((player) => !player.left).length === 1) {
      state.data.roundScores ??= state.players.map(() => 0);
      finish(state);
      return true;
    }
    return replaceMissingHolder(state) || revealWhenReady(state, time);
  }
  function submitRelay(state, seat, targetId, selection, time) {
    const { data } = state;
    const fromId = state.players[seat].id;
    const target = state.players.find((player) => player.id === targetId && player.id !== fromId && player.online && !player.left);
    if (!target) throw new Error("Escolha outro jogador conectado para receber o desafio.");
    const correct = selection.every((symbol) => data.pair.solution.includes(symbol));
    if (correct) {
      data.scores[seat]++;
      data.relay = { holderId: target.id, unlockAt: 0, event: { type: "pass", fromId } };
    } else {
      data.relay.unlockAt = time + RELAY_RETRY_DELAY;
      data.relay.event = { type: "miss" };
    }
    renewRelayChallenge(data);
  }
  function isCurrentRound(data, command2, seat) {
    const roundId = data.flow ? data.flow.pairs[data.flow.players[seat]?.index]?.id : data.roundId;
    return command2.matchId === data.matchId && command2.roundId === roundId;
  }
  function command(state, seat, input, time) {
    const data = state.data;
    const { type } = input;
    if (["configure", "start", "rematch"].includes(type)) {
      if (state.players[seat].id !== state.leaderId) throw new Error("Apenas o líder pode fazer isso.");
      if (type === "rematch") {
        if (state.phase !== "finished") throw new Error("A partida ainda não terminou.");
        start(state, time);
        return;
      }
      if (state.phase !== "lobby") throw new Error("A partida já começou.");
      const config = configFor({
        density: input.density ?? data.config.density,
        seconds: input.seconds ?? data.config.seconds,
        mode: input.mode ?? data.config.mode
      });
      if (type === "start") start(state, time, config);
      else data.config = config;
      return;
    }
    if (!isCurrentRound(data, input, seat)) throw new Error("A rodada mudou. Aguarde a atualização.");
    if (type === "next" && solo && state.phase === "reveal" && data.config.seconds === 0) {
      advance(state, time);
      return;
    }
    if (type !== "submit" || !canSubmit(state, seat, time)) throw new Error("O desafio já encerrou ou sua resposta já foi confirmada.");
    const progress = data.flow?.players[seat];
    const pair = progress ? data.flow.pairs[progress.index] : data.pair;
    const selection = input.selection;
    const triple = data.config.mode === "triple";
    if (!Array.isArray(selection) || selection.length < (progress || data.relay ? 2 : 1) || selection.length > (triple ? 1 : 2) || new Set(selection).size !== selection.length || !selection.every((symbol) => pair.response.includes(symbol))) {
      if (triple) throw new Error("Escolha um símbolo da barra de opções.");
      if (progress || data.relay) throw new Error("Escolha dois símbolos da barra de opções.");
      throw new Error("Escolha um ou dois símbolos do painel de resposta.");
    }
    if (data.relay) {
      submitRelay(state, seat, input.targetId, selection, time);
      return;
    }
    if (progress) {
      progress.earned = selection.filter((symbol) => pair.solution.includes(symbol)).length;
      data.scores[seat] += progress.earned;
      progress.index++;
      progress.unlockAt = time + FLOW_INPUT_DELAY;
      flowPair(data, progress.index);
      return;
    }
    data.selections[seat] = [...selection];
    revealWhenReady(state, time);
  }
  function view(state, seat, time) {
    const data = state.data;
    const progress = data.flow?.players[seat];
    const pair = progress ? data.flow.pairs[progress.index] : data.pair;
    const revealed = !progress && (state.phase === "reveal" || state.phase === "finished");
    return {
      config: { ...data.config },
      matchId: data.matchId,
      roundId: progress ? pair.id : data.roundId,
      round: progress ? progress.index + 1 : data.round,
      totalRounds: TOTAL_ROUNDS,
      deadline: data.deadline,
      now: time,
      reference: [...pair?.reference ?? []],
      response: [...pair?.response ?? []],
      ...pair?.extraReferences && { extraReferences: pair.extraReferences.map((symbols) => [...symbols]) },
      carry: pair?.carry ?? null,
      earned: progress?.earned ?? null,
      unlockAt: progress?.unlockAt ?? data.relay?.unlockAt ?? 0,
      ...data.relay && { relay: { holderId: data.relay.holderId, event: data.relay.event } },
      selection: data.selections[seat] ? [...data.selections[seat]] : null,
      solution: revealed ? [...data.pair.solution] : null,
      scores: [...data.scores],
      roundScores: revealed ? [...data.roundScores] : null,
      winners: [...data.winners],
      submissions: data.selections.filter(Boolean).length,
      canSubmit: canSubmit(state, seat, Math.max(time, progress?.unlockAt ?? data.relay?.unlockAt ?? 0))
    };
  }
  return { create, view, command, tick, onLeave, isCurrentRound };
}

// sinal-duplo/cloud-game.mjs
var rules = createSignalRules();
var settings = ["density", "seconds", "mode"];
var signalAdapter = {
  game: "sinal-duplo",
  prefix: "sinal",
  maxPlayers: 4,
  capacity: (state) => state.data.capacity,
  fields: { configure: settings, start: settings, submit: ["matchId", "roundId", "selection", "targetId"], rematch: [] },
  create: rules.create,
  join() {
  },
  tick: rules.tick,
  onLeave: (state, _seat, time) => rules.onLeave(state, time),
  command: rules.command,
  view: rules.view,
  over: (state) => state.phase === "finished",
  round: (state) => state.data.matchId,
  rematchPlayers: (state) => state.players.filter((player) => !player.left),
  // A queda individual não congela o relógio de uma disputa por precisão.
  pauseParticipants: () => [],
  acceptPreviousRevision(state, seat, command) {
    return command.type === "submit" && state.phase === "search" && Number.isInteger(command.revision) && command.revision >= 0 && command.revision < state.revision && rules.isCurrentRound(state.data, command, seat);
  }
};

// supabase/functions/sinal-duplo/handler.mjs
var handleSignalRequest = (request, env2) => handlePersistentRequest(request, env2, signalAdapter, { includeServerClock: true });

// sinal-duplo-entry.mjs
var keys = JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") || "{}");
var env = { url: Deno.env.get("SUPABASE_URL"), serviceKey: keys.default || Object.values(keys).find((k) => typeof k === "string" && k.startsWith("sb_secret_")) || Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") };
Deno.serve((request) => handleSignalRequest(request, env));
