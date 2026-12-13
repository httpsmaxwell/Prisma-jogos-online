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
function withDuelPause(original, { restore, saved, seen = {}, actor, action, now, maxParticipants = 2 }) {
  let engine = original;
  const metadata = structuredClone(saved || {});
  metadata.away = Array.isArray(metadata.away) ? metadata.away : [];
  if (action === "away") {
    if (!metadata.away.includes(actor)) metadata.away.push(actor);
  } else if (action === "join" || action === "sync") metadata.away = metadata.away.filter((id) => id !== actor);
  const contact = { ...seen };
  if (action !== "leave" && action !== "away") contact[actor] = now;
  let state = engine.checkpoint();
  const participants = state.players.filter((player) => !player.left);
  const active = participants.length >= 2 && participants.length <= maxParticipants && !["lobby", "result", "finished", "closed"].includes(state.phase) && !state.data?.over && !(maxParticipants > 2 && state.data?.outcome) && !state.data?.g?.over && !state.data?.match?.round?.done;
  const missing = active ? participants.filter((player) => metadata.away.includes(player.id) || Number.isFinite(contact[player.id]) && now - contact[player.id] >= DUEL_SILENCE_MS) : [];
  const clockKeys = ["deadline", "unlockAt"];
  const clockDeadline = (value) => value.clock && Number.isFinite(value.clock.startedAt) ? value.clock.startedAt + value.clock.remaining[value.clock.turn] : value.data?.deadline;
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
        return { ok: false, error: "Partida pausada. Aguarde seu amigo voltar." };
      return engine.dispatch(id, command, effectiveTime(time));
    },
    view(id, time = now) {
      const view = engine.view(id, effectiveTime(time));
      return { ...view, pause: {
        active: Boolean(metadata.active),
        finished: Boolean(metadata.finished),
        since: metadata.since || null,
        waitUntil: metadata.active ? metadata.since + DUEL_WAIT_MS : null,
        remainingMs: metadata.active ? Math.max(0, (engine.checkpoint().data?.deadline || 0) - metadata.since) : null,
        missingIds: metadata.missingIds || [],
        now: time
      } };
    }
  };
}

// blackjack/server-common.mjs
async function handlePersistentRequest(request, env2, adapter) {
  const { create: createEngine, restore: restoreEngine } = persistentEngine(adapter);
  const { url, serviceKey, fetch: fetcher = globalThis.fetch, now = Date.now } = env2;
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
      return reply({ code, ...rows[0] });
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
      engine = withDuelPause(engine, { restore: restoreEngine, saved: row?.state?.duelPause, seen: row?.last_seen, actor, action: input.action, now: time, ...adapter.maxPlayers ? { maxParticipants: adapter.maxPlayers } : {} });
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
            state.players = seated;
            state.players.push({ id: actor, name: String(command.name || "Jogador").slice(0, 20), online: true, left: false });
            adapter.join(state, time);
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
            adapter.onLeave?.(state, index);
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
            if (!adapter.over(state) || !state.players.every((x) => !x.left && (state.ready || []).includes(x.id))) throw Error("Aguarde seu amigo aceitar a revanche.");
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

// the-mind/cloud-game.mjs
var TOTAL_ROUNDS = 6;
var MAX_MISTAKES = 3;
var NUMBER_LIMIT = 72;
var MIN_PLAYERS = 2;
var MAX_PLAYERS = 4;
var MODES = ["classic", "hard", "quick", "duel", "blind"];
var isAscending = (mode) => mode === "classic" || mode === "hard";
var errorLimit = (mode) => mode === "hard" ? 1 : MAX_MISTAKES;
var directionFor = (round, mode) => !isAscending(mode) && round % 2 === 0 ? "desc" : "asc";
var pileFor = (card) => card % 2 === 0 ? "desc" : "asc";
var emptyPiles = () => ({ asc: null, desc: null });
function deal(round, playerCount, mode) {
  const count = 2 + Math.floor((round - 1) / 2);
  const deck = Array.from({ length: isAscending(mode) ? 100 : NUMBER_LIMIT }, (_, index) => index + 1);
  const cards = new Uint32Array(count * playerCount);
  crypto.getRandomValues(cards);
  for (const [index, random] of cards.entries()) {
    const next = index + Math.floor(random / 2 ** 32 * (deck.length - index));
    [deck[index], deck[next]] = [deck[next], deck[index]];
  }
  if (mode === "duel" && deck.slice(0, cards.length).every((card) => pileFor(card) === pileFor(deck[0]))) {
    const last = cards.length - 1;
    const opposite = deck.findIndex((card) => pileFor(card) !== pileFor(deck[0]));
    [deck[last], deck[opposite]] = [deck[opposite], deck[last]];
  }
  return Array.from({ length: playerCount }, (_, seat) => deck.slice(seat * count, (seat + 1) * count).sort((a, b) => a - b));
}
function startMindMatch(state, mode) {
  state.phase = "game";
  state.data = {
    matchId: crypto.randomUUID(),
    round: 1,
    settings: state.data.settings,
    mode,
    hands: deal(1, state.players.length, mode),
    mistakes: 0,
    outcome: null,
    lastPlay: null,
    ...mode === "classic" ? { assist: { votes: [], used: false, discarded: [] } } : {},
    ...mode === "duel" ? { piles: emptyPiles() } : {},
    ...mode === "blind" ? { blindPlays: [], revealCorrect: null } : {}
  };
}
function advanceRound(state) {
  const data = state.data;
  data.round++;
  if (data.assist && !data.assist.used) data.assist.votes = [];
  data.hands = deal(data.round, state.players.length, data.mode);
  if (data.mode === "duel") data.piles = emptyPiles();
  if (data.mode === "blind") {
    data.blindPlays = [];
    data.revealCorrect = null;
  }
}
function playBlind(data, hand, index) {
  const [card] = hand.splice(index, 1);
  data.blindPlays.push(card);
  if (data.hands.some((cards) => cards.length > 0)) return;
  const ascending = directionFor(data.round) === "asc";
  data.revealCorrect = data.blindPlays.every((value, position, played) => position === 0 || (ascending ? played[position - 1] < value : played[position - 1] > value));
  if (!data.revealCorrect) data.mistakes++;
  if (data.mistakes === MAX_MISTAKES) data.outcome = "loss";
  else if (data.round === TOTAL_ROUNDS) data.outcome = "win";
}
function completeRound(state) {
  if (state.data.hands.some((hand) => hand.length > 0)) return;
  if (state.data.round === TOTAL_ROUNDS) state.data.outcome = "win";
  else advanceRound(state);
}
function approveAssist(state, seat, matchId) {
  const { data, players } = state;
  const assist = data.assist;
  if (matchId !== data.matchId || !assist || assist.used)
    throw new Error("A ajuda em grupo está indisponível.");
  const id = players[seat].id;
  if (assist.votes.includes(id)) throw new Error("Seu voto já foi confirmado.");
  assist.votes.push(id);
  if (assist.votes.length !== players.length) return;
  const lowest = Math.min(...data.hands.flat());
  const hand = data.hands.find((cards) => cards[0] === lowest);
  hand.shift();
  assist.discarded = [lowest];
  assist.used = true;
  completeRound(state);
}
var mindAdapter = {
  game: "the-mind",
  prefix: "mind",
  maxPlayers: MAX_PLAYERS,
  capacity: (state) => state.data.settings?.capacity ?? MAX_PLAYERS,
  fields: { start: ["mode"], play: ["card"], next: [], assist: ["matchId"], rematch: [] },
  acceptPreviousRevision(state, seat, command) {
    return command.type === "assist" && Number.isInteger(command.revision) && command.revision >= 0 && command.revision < state.revision && command.matchId === state.data.matchId && command.round === state.data.round;
  },
  create: (config) => ({
    settings: {
      mode: MODES.includes(config?.mode) ? config.mode : "classic",
      capacity: [2, 3, 4].includes(config?.capacity) ? config.capacity : MAX_PLAYERS
    },
    matchId: null,
    round: 0,
    hands: [],
    mistakes: 0,
    outcome: null,
    lastPlay: null
  }),
  join() {
  },
  onLeave(state) {
    if (state.phase === "game" && !state.data.outcome) state.data.outcome = "abandoned";
  },
  command(state, seat, command) {
    const data = state.data;
    const mode = data.mode ?? "quick";
    if (command.type === "start") {
      if (state.phase !== "lobby") throw new Error("A partida já começou.");
      if (state.players[seat].id !== state.leaderId)
        throw new Error("Somente o líder pode começar a partida.");
      const players = state.players.filter((player) => !player.left);
      if (players.length < MIN_PLAYERS || players.length > MAX_PLAYERS)
        throw new Error("Reúna de 2 a 4 pessoas para começar.");
      if (players.some((player) => !player.online))
        throw new Error("Aguarde todos se conectarem para começar.");
      const selectedMode = command.mode ?? data.settings?.mode ?? "quick";
      if (!MODES.includes(selectedMode)) throw new Error("Escolha um modo de jogo válido.");
      state.players = players;
      startMindMatch(state, selectedMode);
      return;
    }
    if (command.type === "rematch") {
      startMindMatch(state, mode);
      return;
    }
    if (!["play", "next", "assist"].includes(command.type) || state.phase !== "game" || data.outcome)
      throw new Error("Esta partida não aceita jogadas agora.");
    if (state.players.some((player) => !player.online || player.left))
      throw new Error("Aguarde a volta do grupo para jogar.");
    if (command.round !== data.round)
      throw new Error("A rodada mudou. Aguarde a atualização da partida.");
    if (command.type === "assist") {
      approveAssist(state, seat, command.matchId);
      return;
    }
    if (command.type === "next") {
      if (mode !== "blind" || data.revealCorrect === null)
        throw new Error("Aguarde a revelação das cartas.");
      if (state.players[seat].id !== state.leaderId)
        throw new Error("Somente o líder pode avançar a rodada.");
      advanceRound(state);
      return;
    }
    const hand = data.hands[seat];
    const index = hand.indexOf(command.card);
    if (index < 0) throw new Error("Esta carta não está na sua mão.");
    if (mode === "blind") {
      playBlind(data, hand, index);
      return;
    }
    let remaining = data.hands.flat();
    const direction = mode === "duel" ? pileFor(command.card) : directionFor(data.round, mode);
    if (mode === "duel") remaining = remaining.filter((card) => pileFor(card) === direction);
    const expected = direction === "asc" ? Math.min(...remaining) : Math.max(...remaining);
    const correct = command.card === expected;
    hand.splice(index, 1);
    data.lastPlay = { card: command.card, seat, correct, round: data.round };
    if (mode === "duel") data.piles[direction] = data.lastPlay;
    if (!correct) data.mistakes++;
    if (data.mistakes >= errorLimit(mode)) data.outcome = "loss";
    else completeRound(state);
  },
  over: (state) => ["win", "loss"].includes(state.data.outcome),
  round: (state) => state.data.matchId,
  view({ data, players }, seat) {
    const cardCounts = players.map((_, index) => data.hands[index]?.length ?? 0);
    const mode = data.mode ?? "quick";
    const revealCorrect = mode === "blind" ? data.revealCorrect : null;
    const review = revealCorrect !== null;
    return {
      matchId: data.matchId,
      round: data.round,
      totalRounds: TOTAL_ROUNDS,
      mode,
      direction: directionFor(data.round, mode),
      settings: data.settings ?? { mode: "quick", capacity: MAX_PLAYERS },
      hand: [...data.hands[seat] || []],
      cardCounts: mode === "blind" && !review ? cardCounts.map((count, index) => index === seat ? count : null) : cardCounts,
      partnerCount: cardCounts.reduce((total, count) => total + count, 0) - cardCounts[seat],
      mistakes: data.mistakes,
      maxMistakes: errorLimit(mode),
      lives: mode === "classic" ? Math.max(0, MAX_MISTAKES - data.mistakes) : null,
      assist: data.assist ? {
        available: !data.assist.used && !data.outcome,
        votes: [...data.assist.votes],
        used: data.assist.used,
        discarded: [...data.assist.discarded]
      } : null,
      outcome: data.outcome,
      lastPlay: data.lastPlay ? { ...data.lastPlay } : null,
      piles: data.piles ? structuredClone(data.piles) : emptyPiles(),
      blindCount: data.blindPlays?.length ?? 0,
      review,
      reveal: review ? [...data.blindPlays] : [],
      revealCorrect
    };
  }
};

// supabase/functions/the-mind/handler.mjs
var handleMindRequest = (request, env2) => handlePersistentRequest(request, env2, mindAdapter);

// the-mind-entry.mjs
var keys = JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") || "{}");
var env = { url: Deno.env.get("SUPABASE_URL"), serviceKey: keys.default || Object.values(keys).find((k) => typeof k === "string" && k.startsWith("sb_secret_")) || Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") };
Deno.serve((request) => handleMindRequest(request, env));
