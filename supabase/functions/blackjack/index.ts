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
function withDuelPause(original, { restore, saved, seen = {}, actor, action, now }) {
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
  const active = participants.length === 2 && !["lobby", "result", "finished", "closed"].includes(state.phase) && !state.data?.over && !state.data?.g?.over && !state.data?.match?.round?.done;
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
      engine = withDuelPause(engine, { restore: restoreEngine, saved: row?.state?.duelPause, seen: row?.last_seen, actor, action: input.action, now: time });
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
      const views = state.players.map((p) => ({ user_id: p.id, view: p.left ? { removed: true, players: [], phase: state.phase, version: state.version, now: time, pause: engine.view(p.id, time)?.pause } : engine.view(p.id, time) }));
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
            if (state.players.length >= 2 || state.phase !== "lobby") throw Error("Esta sala já tem dois jogadores.");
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
            if (state.phase === "lobby" || state.players.every((x) => x.left)) state.phase = "closed";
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
          if (command.revision !== state.revision) throw Error("A partida foi atualizada. Aguarde a sincronização e tente novamente.");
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

// blackjack/game.mjs
var SUITS = { S: "espadas", H: "copas", D: "ouros", C: "paus" };
var RANKS = ["A", "2", "3", "4", "5", "6", "7", "8", "9", "10", "J", "Q", "K"];
function shuffledDeck(random = Math.random) {
  const cards = Object.keys(SUITS).flatMap((suit) => RANKS.map((rank) => rank + suit));
  for (let i = cards.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [cards[i], cards[j]] = [cards[j], cards[i]];
  }
  return cards;
}
function handValue(cards) {
  let total = 0;
  for (const card of cards) {
    const rank = card.slice(0, -1);
    total += rank === "A" ? 1 : Number(rank) || 10;
  }
  return total;
}
function rankHand(cards) {
  const total = handValue(cards);
  if (total > 21) return 0;
  return total;
}
function createRound(playerNames, deck = shuffledDeck(), againstDealer = true, saved = null) {
  const players = saved ? structuredClone(saved.players) : playerNames.map((name) => ({ name, cards: [], result: null }));
  const dealer = saved ? saved.dealer.slice() : [];
  const remaining = (saved ? saved.remaining : deck).slice();
  const draw = (cards) => cards.push(remaining.pop());
  for (let pass = 0; !saved && pass < 1; pass++) {
    players.forEach(({ cards }) => draw(cards));
    if (againstDealer) draw(dealer);
  }
  let { turn, done, duelWinner } = saved ?? { turn: -1, done: false, duelWinner: null };
  function finish() {
    if (againstDealer) {
      if (players.some(({ cards }) => rankHand(cards) > 0)) {
        while (handValue(dealer) < 17) draw(dealer);
      }
      const house = rankHand(dealer);
      players.forEach((player) => {
        const rank = rankHand(player.cards);
        player.result = !rank || rank < house ? "loss" : rank === house ? "tie" : "win";
      });
    } else {
      const [left, right] = players.map(({ cards }) => rankHand(cards));
      duelWinner = left === right ? null : left > right ? 0 : 1;
      players.forEach((player, index) => {
        player.result = duelWinner === null ? "tie" : duelWinner === index ? "win" : "loss";
      });
    }
    if (players.length === 2) {
      const [left, right] = players.map(({ cards }) => rankHand(cards));
      if (left !== right) duelWinner = left > right ? 0 : 1;
    }
    turn = -1;
    done = true;
  }
  function advance() {
    for (let i = turn + 1; i < players.length; i++) {
      if (handValue(players[i].cards) < 21) {
        turn = i;
        return;
      }
    }
    finish();
  }
  if (!saved) advance();
  return {
    // Estado privado do anfitrião. Nunca enviar ao convidado.
    checkpoint: () => structuredClone({ players, dealer, remaining, turn, done, duelWinner }),
    play(seat, action) {
      if (done || seat !== turn || !["hit", "stand"].includes(action)) return false;
      const { cards } = players[seat];
      if (action === "hit") draw(cards);
      if (action === "stand" || handValue(cards) >= 21) advance();
      return true;
    },
    snapshot() {
      return {
        turn,
        done,
        duelWinner,
        players: players.map((player) => ({ ...player, cards: player.cards.slice() })),
        againstDealer,
        dealer: !againstDealer ? [] : done ? dealer.slice() : dealer.map((card, index) => index === 0 ? card : null)
      };
    }
  };
}
function createMatch(names, deal = shuffledDeck, { againstDealer = true, saved = null } = {}) {
  let round = createRound(names, saved ? [] : deal(), againstDealer, saved?.round);
  let version = saved?.version ?? 0;
  return {
    checkpoint: () => ({ version, round: round.checkpoint() }),
    state: () => ({ ...round.snapshot(), version }),
    act(seat, { action, version: expected }) {
      if (expected !== version) return false;
      if (action === "again" && round.snapshot().done) round = createRound(names, deal(), againstDealer);
      else if (!round.play(seat, action)) return false;
      version++;
      return true;
    }
  };
}

// blackjack/cloud-game.mjs
var blackjackAdapter = {
  game: "blackjack",
  prefix: "blackjack",
  fields: { move: ["move"], rematch: [] },
  create: () => ({ match: null, wins: [0, 0], counted: -1 }),
  join(s) {
    s.phase = "game";
    s.data.match = createMatch(s.players.map((p) => p.name), void 0, { againstDealer: false }).checkpoint();
    this.count(s);
  },
  count(s) {
    const d = s.data, m = createMatch(s.players.map((p) => p.name), void 0, { againstDealer: false, saved: d.match }), v = m.state();
    if (v.done && d.counted !== v.version) {
      d.counted = v.version;
      if (v.duelWinner !== null) d.wins[v.duelWinner]++;
    }
  },
  command(s, seat, c) {
    const d = s.data;
    if (!d.match) throw Error("Aguarde seu amigo entrar.");
    const m = createMatch(s.players.map((p) => p.name), void 0, { againstDealer: false, saved: d.match });
    const move = c.type === "rematch" ? { action: "again", version: m.state().version } : c.move;
    if (c.type === "move" && (!move || !["hit", "stand"].includes(move.action))) throw Error("Jogada inválida.");
    if (!m.act(seat, move)) throw Error("Não é sua vez ou esta jogada já foi aplicada.");
    d.match = m.checkpoint();
    this.count(s);
  },
  over: (s) => Boolean(s.data.match?.round.done),
  round: (s) => String(s.data.match?.version),
  view(s, seat) {
    const d = s.data;
    if (!d.match) return { snapshot: null, wins: d.wins };
    const v = createMatch(s.players.map((p) => p.name), void 0, { againstDealer: false, saved: d.match }).state();
    return { snapshot: { ...v, players: v.players.map((p, i) => ({ ...p, cards: v.done || i === seat ? p.cards : p.cards.map(() => null) })) }, wins: d.wins };
  }
};

// supabase/functions/blackjack/handler.mjs
var handleBlackjackRequest = (request, env2) => handlePersistentRequest(request, env2, blackjackAdapter);

// blackjack-entry.mjs
var keys = JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") || "{}");
var env = { url: Deno.env.get("SUPABASE_URL"), serviceKey: keys.default || Object.values(keys).find((k) => typeof k === "string" && k.startsWith("sb_secret_")) || Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") };
Deno.serve((request) => handleBlackjackRequest(request, env));
