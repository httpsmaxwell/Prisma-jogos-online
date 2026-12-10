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
  if (missing.length) {
    if (!metadata.active) {
      let since = Math.min(...missing.map((player) => metadata.away.includes(player.id) ? now : contact[player.id] + DUEL_SILENCE_MS));
      if (state.data?.deadline > 0 && state.data.deadline <= since)
        since = Math.min(since, ...missing.map((player) => contact[player.id] ?? since));
      metadata.since = since;
    }
    metadata.active = true;
    metadata.missingIds = missing.map((player) => player.id);
  } else {
    if (metadata.active && active) {
      const delay = Math.max(0, now - metadata.since);
      for (const key of clockKeys) if (state.data?.[key] > 0) state.data[key] += delay;
      engine = restore(state);
    }
    metadata.active = false;
    metadata.missingIds = [];
  }
  const effectiveTime = (time) => {
    if (metadata.active) return Math.min(time, metadata.since);
    const deadline = engine.checkpoint().data?.deadline;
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

// jogo-da-memoria/cloud-game.mjs
var catalog = (entries) => entries.map(([icon, name]) => ({ icon, name }));
var themes = {
  animals: { name: "Animais", cards: catalog([
    ["🐶", "Cachorro"],
    ["🐱", "Gato"],
    ["🦊", "Raposa"],
    ["🐼", "Panda"],
    ["🦁", "Leão"],
    ["🐯", "Tigre"],
    ["🐸", "Sapo"],
    ["🐢", "Tartaruga"],
    ["🐙", "Polvo"],
    ["🦋", "Borboleta"],
    ["🐝", "Abelha"],
    ["🐠", "Peixe"],
    ["🐬", "Golfinho"],
    ["🐳", "Baleia"],
    ["🐧", "Pinguim"],
    ["🦉", "Coruja"],
    ["🐰", "Coelho"],
    ["🦄", "Unicórnio"]
  ]) },
  food: { name: "Comidas", cards: catalog([
    ["🍉", "Melancia"],
    ["🍍", "Abacaxi"],
    ["🍒", "Cereja"],
    ["🍇", "Uva"],
    ["🍎", "Maçã"],
    ["🍌", "Banana"],
    ["🍊", "Laranja"],
    ["🍋", "Limão"],
    ["🍓", "Morango"],
    ["🍑", "Pêssego"],
    ["🍐", "Pera"],
    ["🥥", "Coco"],
    ["🥑", "Abacate"],
    ["🥕", "Cenoura"],
    ["🌽", "Milho"],
    ["🍕", "Pizza"],
    ["🍔", "Hambúrguer"],
    ["🍩", "Rosquinha"]
  ]) },
  objects: { name: "Objetos", cards: catalog([
    ["🚀", "Foguete"],
    ["🎸", "Guitarra"],
    ["⚽", "Bola"],
    ["🎁", "Presente"],
    ["🚲", "Bicicleta"],
    ["📷", "Câmera"],
    ["⏰", "Despertador"],
    ["🔑", "Chave"],
    ["📚", "Livros"],
    ["✏️", "Lápis"],
    ["💡", "Lâmpada"],
    ["☂️", "Guarda-chuva"],
    ["🎈", "Balão"],
    ["🎧", "Fones"],
    ["✂️", "Tesoura"],
    ["🔨", "Martelo"],
    ["🧭", "Bússola"],
    ["⚓", "Âncora"]
  ]) }
};
function deal(d) {
  const cards = themes[d.theme].cards.slice(0, d.size * d.size / 2);
  const deck = [...cards, ...cards].map((c) => ({ ...c, key: c.name, rev: false, by: 0, seen: false }));
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  d.g = { theme: d.theme, roundKey: crypto.randomUUID(), cards: deck, flipped: [], turn: d.starter, locked: false, over: false, draw: false, winner: 0, lastMsg: "" };
  d.unlockAt = 0;
}
var memoryAdapter = {
  game: "jogo-da-memoria",
  prefix: "memoria",
  fields: { pick: ["i"], rematch: [] },
  create(config) {
    return { size: config?.size === 6 ? 6 : 4, rule: config?.rule === "risk" ? "risk" : "classic", theme: Object.hasOwn(themes, config?.theme) ? config.theme : "animals", starter: 1, scores: [0, 0], g: null, unlockAt: 0 };
  },
  join(s) {
    s.phase = "game";
    deal(s.data);
  },
  tick(s, time) {
    const d = s.data, g = d.g;
    if (!g?.locked || time < d.unlockAt) return false;
    for (const i of g.flipped) {
      g.cards[i].rev = false;
      g.cards[i].seen = true;
    }
    g.flipped = [];
    g.locked = false;
    g.turn = 3 - g.turn;
    g.lastMsg = "";
    d.unlockAt = 0;
    return true;
  },
  command(s, seat, c, time) {
    const d = s.data, g = d.g;
    if (c.type === "rematch") {
      d.starter = 3 - d.starter;
      deal(d);
      return;
    }
    if (!g || g.over || g.locked || g.turn !== seat + 1) throw Error("Aguarde sua vez de jogar.");
    if (!Number.isInteger(c.i) || c.i < 0 || c.i >= g.cards.length) throw Error("Carta inválida.");
    const x = g.cards[c.i];
    if (x.rev || x.by) throw Error("Esta carta já está aberta.");
    x.rev = true;
    g.flipped.push(c.i);
    if (g.flipped.length === 1) return;
    const [A, B] = g.flipped.map((i) => g.cards[i]);
    if (A.key === B.key) {
      A.by = B.by = g.turn;
      d.scores[g.turn - 1]++;
      g.flipped = [];
      g.lastMsg = s.players[g.turn - 1].name + " formou o par de " + A.name + "!";
      if (g.cards.every((x2) => x2.by)) {
        g.over = true;
        g.draw = d.scores[0] === d.scores[1];
        g.winner = d.scores[0] > d.scores[1] ? 1 : d.scores[1] > d.scores[0] ? 2 : 0;
      }
    } else {
      g.locked = true;
      d.unlockAt = time + 1800;
      let extra = "";
      if (d.rule === "risk" && (A.seen || B.seen)) {
        d.scores[2 - g.turn]++;
        extra = " Bônus de +1 para " + s.players[2 - g.turn].name + " por erro em carta vista!";
      }
      g.lastMsg = "Não combinou (" + A.name + " e " + B.name + ")." + extra;
    }
  },
  over: (s) => Boolean(s.data.g?.over),
  round: (s) => s.data.g?.roundKey,
  view(s) {
    const d = s.data;
    return { g: d.g ? { ...d.g, cards: d.g.cards.map((c) => ({ ...c, key: c.rev || c.by ? c.key : null, icon: c.rev || c.by ? c.icon : null, name: c.rev || c.by ? c.name : null })) } : null, sc: d.scores, names: s.players.map((p) => p.name), size: d.size, rule: d.rule, theme: d.theme };
  }
};

// supabase/functions/jogo-da-memoria/handler.mjs
var handleMemoryRequest = (request, env2) => handlePersistentRequest(request, env2, memoryAdapter);

// jogo-da-memoria-entry.mjs
var keys = JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") || "{}");
var env = { url: Deno.env.get("SUPABASE_URL"), serviceKey: keys.default || Object.values(keys).find((k) => typeof k === "string" && k.startsWith("sb_secret_")) || Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") };
Deno.serve((request) => handleMemoryRequest(request, env));
