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

// arco/missions.mjs
var target = (name, x, y, hp, phase = 0, drift = 0) => ({ name, x, y, hp, phase, drift });
var LEGACY_MISSIONS = {
  colinas: {
    name: "Vigias do Vale",
    objective: "Derrubem as três sentinelas antes que o vale fique sem defesa.",
    limit: 22,
    interval: 4,
    targets: [
      target("Vigia oeste", 176, 190, 48),
      target("Vigia central", 320, 134, 66),
      target("Vigia leste", 465, 178, 48)
    ]
  },
  dunas: {
    name: "Patrulha de Areia",
    objective: "Interceptem os três batedores. Eles mudam de posição a cada turno.",
    limit: 24,
    interval: 4,
    targets: [
      target("Batedor oeste", 170, 153, 45, 0, 23),
      target("Batedor central", 320, 107, 65, 0, 32),
      target("Batedor leste", 468, 164, 45, 0, 23)
    ]
  },
  ilhas: {
    name: "Balizas do Céu",
    objective: "Apaguem as balizas suspensas. A dupla mais alta só se expõe depois da primeira.",
    limit: 26,
    interval: 5,
    targets: [
      target("Baliza oeste", 190, 153, 42),
      target("Baliza leste", 450, 151, 42),
      target("Baliza alta oeste", 258, 92, 54, 1),
      target("Baliza alta leste", 382, 86, 54, 1)
    ]
  },
  conves: {
    name: "Motor à Deriva",
    objective: "Destruam os propulsores e depois o motor. Os barris do convés ainda podem explodir.",
    limit: 24,
    interval: 4,
    targets: [
      target("Propulsor de bombordo", 205, 159, 46),
      target("Propulsor de estibordo", 435, 149, 46),
      target("Motor", 320, 143, 104, 1)
    ]
  },
  praia: {
    name: "Farol da Maré",
    objective: "Protejam o farol enquanto derrubam as três sondas que se aproximam pela costa.",
    limit: 25,
    interval: 4,
    protection: { name: "Farol", x: 313 },
    targets: [
      target("Sonda costeira oeste", 172, 151, 40, 0, 16),
      target("Sonda costeira leste", 483, 159, 40, 0, 16),
      target("Sonda de comando", 411, 102, 78, 1)
    ]
  },
  caverna: {
    name: "Coração de Quartzo",
    objective: "Quebrem os cristais de proteção e atinjam o coração exposto.",
    limit: 27,
    interval: 4,
    targets: [
      target("Cristal de proteção oeste", 210, 192, 52),
      target("Cristal de proteção leste", 433, 185, 52),
      target("Coração de Quartzo", 322, 149, 116, 1)
    ]
  },
  canyon: {
    name: "Correio da Rajada",
    objective: "Derrubem os dois postos e interceptem o mensageiro que atravessa o cânion.",
    limit: 24,
    interval: 4,
    targets: [
      target("Posto alto", 192, 134, 48),
      target("Posto do mirante", 432, 189, 48),
      target("Mensageiro", 320, 115, 84, 1, 39)
    ]
  },
  lagoa: {
    name: "Última Lanterna",
    objective: "Defendam a lanterna e desativem os coletores nas bordas da corrente de ar.",
    limit: 25,
    interval: 4,
    protection: { name: "Lanterna", x: 322 },
    targets: [
      target("Coletor baixo", 214, 186, 44),
      target("Coletor alto", 425, 111, 52),
      target("Coletor mestre", 350, 136, 73, 1, 20)
    ]
  },
  ponte: {
    name: "Guarda do Tabuleiro",
    objective: "Mantenham o centro da ponte de pé por 12 turnos. Derrubem os invasores para parar os ataques.",
    limit: 12,
    interval: 3,
    protection: { name: "Tabuleiro central", x: 320, deck: true },
    hold: true,
    targets: [target("Invasor oeste", 206, 137, 65, 0, 12), target("Invasor leste", 437, 127, 65, 0, 12)]
  }
};
var chief = (name, x, y, hp, phase, color, sigil, drift = 0) => ({ ...target(name, x, y, hp, phase, drift), boss: { color, sigil } });
var MISSIONS = {
  colinas: {
    ...LEGACY_MISSIONS.colinas,
    objective: "Derrubem os vigias dos flancos e abatam o Guardião do Vale. Destruir um vigia cancela a salva daquele lado.",
    victory: "O Guardião do Vale foi abatido.",
    pattern: "salva",
    targets: [
      target("Vigia oeste", 176, 190, 43),
      target("Vigia leste", 465, 178, 43),
      chief("Guardião do Vale", 320, 134, 106, 1, "#acd88a", "♜")
    ]
  },
  dunas: {
    ...LEGACY_MISSIONS.dunas,
    objective: "Interceptem os batedores móveis e acertem a Serpente de Areia. Desviem dos redemoinhos que avançam pelas dunas.",
    victory: "A Serpente de Areia saiu da rota.",
    pattern: "redemoinhos",
    targets: [
      target("Batedor oeste", 170, 153, 40, 0, 23),
      target("Batedor leste", 468, 164, 40, 0, 23),
      chief("Serpente de Areia", 320, 107, 102, 1, "#efc47c", "≈", 40)
    ]
  },
  ilhas: {
    ...LEGACY_MISSIONS.ilhas,
    objective: "Apaguem as balizas e derrubem o Vigia Celeste. Pousem na ilha móvel para se abrigar dos pulsos.",
    victory: "O Vigia Celeste caiu e as ilhas estão livres.",
    pattern: "pulso",
    targets: [
      target("Baliza oeste", 190, 153, 40),
      target("Baliza leste", 450, 151, 40),
      chief("Vigia Celeste", 320, 88, 108, 1, "#a5d8ff", "✦")
    ]
  },
  conves: {
    ...LEGACY_MISSIONS.conves,
    objective: "Desativem os propulsores e o Capitão de Rebites. Afastem-se dos barris que ele marcar para detonar.",
    victory: "O Capitão de Rebites perdeu o controle do convés.",
    pattern: "barris",
    targets: [
      target("Propulsor de bombordo", 205, 159, 45),
      target("Propulsor de estibordo", 435, 149, 45),
      chief("Capitão de Rebites", 320, 143, 110, 1, "#ffc786", "⚓")
    ]
  },
  praia: {
    ...LEGACY_MISSIONS.praia,
    objective: "Defendam o Farol. Afastem as sondas costeiras e derrotem a Capitã da Ressaca antes que a maré destrua o objetivo.",
    victory: "A Capitã da Ressaca recuou e o Farol resistiu.",
    pattern: "mare",
    targets: [
      target("Sonda oeste", 172, 151, 41, 0, 16),
      target("Sonda leste", 483, 159, 41, 0, 16),
      chief("Capitã da Ressaca", 411, 102, 101, 1, "#85ecd5", "≋", 18)
    ]
  },
  caverna: {
    ...LEGACY_MISSIONS.caverna,
    objective: "Quebrem os cristais de proteção para expor o Coração de Quartzo. Cada cristal quebrado interrompe o ataque do seu lado.",
    victory: "O Coração de Quartzo foi partido.",
    pattern: "quartzo",
    targets: [
      target("Cristal de proteção oeste", 210, 192, 45),
      target("Cristal de proteção leste", 433, 185, 45),
      chief("Coração de Quartzo", 322, 149, 115, 1, "#d1b0ff", "◆")
    ]
  },
  canyon: {
    ...LEGACY_MISSIONS.canyon,
    objective: "Derrubem os postos e interceptem o Mensageiro da Rajada. A rajada empurra quem ficar na faixa marcada.",
    victory: "O Mensageiro da Rajada foi interceptado.",
    pattern: "rajada",
    targets: [
      target("Posto alto", 192, 134, 43),
      target("Posto do mirante", 432, 189, 43),
      chief("Mensageiro da Rajada", 320, 115, 104, 1, "#ffa784", "↝", 39)
    ]
  },
  lagoa: {
    ...LEGACY_MISSIONS.lagoa,
    objective: "Mantenham a Lanterna acesa. Derrubem os coletores e a Senhora da Corrente, que puxa jogadores para o centro da faixa.",
    victory: "A Senhora da Corrente foi vencida e a Lanterna continua acesa.",
    pattern: "corrente",
    targets: [
      target("Coletor baixo", 214, 186, 43),
      target("Coletor alto", 425, 111, 49),
      chief("Senhora da Corrente", 350, 136, 104, 1, "#f2a6dd", "◈", 18)
    ]
  },
  ponte: {
    ...LEGACY_MISSIONS.ponte,
    objective: "Desarmem as cargas nos dois flancos, derrotem a Mestra de Cerco e mantenham o centro da ponte de pé por 12 turnos.",
    victory: "A Mestra de Cerco caiu e o tabuleiro resistiu.",
    pattern: "cerco",
    hold: 12,
    limit: 25,
    targets: [
      target("Carga oeste", 206, 137, 43),
      target("Carga leste", 437, 127, 43),
      chief("Mestra de Cerco", 320, 115, 107, 1, "#e8c598", "▥")
    ]
  }
};
var missionSpec = (mission) => (mission.revision === 2 ? MISSIONS : LEGACY_MISSIONS)[mission.id];
function missionPhase(mission) {
  return missionSpec(mission).targets.find((_, i) => mission.hp[i] > 0)?.phase;
}
function missionStrikeZones(arena, strike = arena.mission?.strike) {
  return (strike?.zones ?? (strike ? [{ x: strike.x, radius: strike.radius, damage: 18 }] : [])).filter((zone) => (zone.source === void 0 || arena.mission.hp[zone.source] > 0) && (zone.barrel === void 0 || (arena.mapState?.barrels?.[zone.barrel] ?? 1) > 0));
}
function createMission(id, playerCount) {
  const spec = MISSIONS[id];
  const hp = spec.targets.map((entry) => entry.hp + (playerCount - 2) * 8);
  return {
    id,
    hp,
    revision: 2,
    waves: 0,
    limit: spec.limit + (playerCount - 2) * 3,
    ...spec.protection ? { integrity: 100 } : {}
  };
}
function missionTargets(arena) {
  if (!arena.mission) return [];
  const spec = missionSpec(arena.mission);
  const phase = missionPhase(arena.mission);
  return spec.targets.flatMap((entry, id) => {
    const hp = arena.mission.hp[id];
    if (!hp || entry.phase !== phase) return [];
    const x = entry.x + Math.round(entry.drift * Math.sin((arena.shot + id) * Math.PI / 3));
    const maxHp = entry.hp + (arena.fighters.length - 2) * 8;
    return [{
      id,
      name: entry.name,
      x,
      y: entry.y,
      hp,
      maxHp,
      radius: entry.boss ? 22 : entry.hp >= 78 ? 19 : 15,
      boss: entry.boss
    }];
  });
}

// arco/game.mjs
var WIDTH = 640;
var HEIGHT = 360;
var demolitionMaps = ["ilhas", "ponte"];
var turnDuration = 2e4;
var turnLimit = (arena) => arena.mission?.limit ?? arena.fighters.length * 15;
var turnPresentation = 4e3;
var chargeDuration = 3200;
var chargeWindow = 4500;
var chargeDeliveryMargin = 4300 - chargeDuration;
var KITS = {
  brisa: { name: "Brisa", skill: "Calmaria", detail: "Ignora o vento neste disparo." },
  duna: { name: "Duna", skill: "Escavação", detail: "Abre uma cratera maior, mas causa menos dano." },
  casca: { name: "Casca", skill: "Casulo", detail: "Reduz pela metade o dano do próximo tiro rival, até 15 pontos." },
  salto: { name: "Salto", skill: "Impulso", detail: "Permite se deslocar até 36 m neste turno." },
  lumo: { name: "Lumo", skill: "Pulso", detail: "Aumenta o raio da explosão e reduz o dano máximo." },
  nevoa: { name: "Névoa", skill: "Contravento", detail: "Inverte o vento durante este disparo." }
};
var POWERS = Object.fromEntries(Object.entries(KITS).map(([id, kit]) => [id, { name: kit.skill, detail: kit.detail }]));
var clamp = (value, min, max) => Math.max(min, Math.min(max, value));
var wind = () => crypto.getRandomValues(new Uint32Array(1))[0] % 9 - 4;
var gentleTerrainRise = 12;
var terrainSlopeHalfWidth = 1.5;
function groundAt(terrain, x, map, revision = 1) {
  const column = clamp(x / 4, 0, terrain.length - 1);
  const left = Math.floor(column);
  const a = terrain[left], b = terrain[left + 1] ?? a;
  if (revision === 2) {
    const right = Math.ceil(column);
    if (!hasSolidColumn(map, terrain, left) || !hasSolidColumn(map, terrain, right)) return HEIGHT;
    return terrainBetween(a, b, column - left);
  }
  if (map === "ilhas" || map === "ponte" || Math.abs(a - b) > gentleTerrainRise)
    return terrain[Math.round(column)];
  const distance = (column - left) * 4 - 2;
  return terrainBetween(a, b, clamp((distance + terrainSlopeHalfWidth) / (2 * terrainSlopeHalfWidth), 0, 1));
}
var arenaGroundAt = (arena, x) => groundAt(arena.terrain, x, arena.map, arena.terrainRevision);
var terrainBetween = (left, right, phase) => left + (right - left) * phase;
var validKit = (id) => Object.hasOwn(KITS, id);
var validPower = (id) => Object.hasOwn(POWERS, id);
var powerOf = (fighter) => fighter.power ?? fighter.kit;
var moveLimit = (power, skill, kit) => {
  const base = kit === "casca" ? 15 : kit === "salto" ? 21 : 18;
  return skill && power === "salto" ? 36 : base;
};
var WEAPONS = {
  tijolo: { name: "Tijolo", icon: "🧱", detail: "Equilibrado: dano e cratera médios.", damageScale: 1, craterScale: 1 },
  cesto: { name: "Cesto de Frutas", icon: "🧺", detail: "Projétil de frutas que abre uma cratera maior.", damageScale: 0.9, craterScale: 1.35 },
  ventosa: { name: "Ventosa", icon: "🪠", detail: "Deixa uma cratera pequena.", damageScale: 0.9, craterScale: 0.35 },
  arcoiris: { name: "Canhão Arco-Íris", icon: "🌈", detail: "Cratera bem maior, dano direto menor.", damageScale: 0.88, craterScale: 1.45 },
  trovao: { name: "Trovão", icon: "⚡", detail: "Cratera mais estreita e dano direto maior.", damageScale: 1.05, craterScale: 0.85 },
  kitmedico: { name: "Kit Médico", icon: "🩺", detail: "Cura +5 de vida ao acertar (até 2x).", damageScale: 0.88, craterScale: 0.9 },
  cometa: { name: "Cometa de Papel", icon: "🪁", detail: "Voa mais longe com a mesma força. Causa menos dano.", damageScale: 0.84, craterScale: 0.85, speedScale: 1.14 },
  sino: { name: "Sino de Bolso", icon: "🔔", detail: "O impacto alcança mais longe e abre uma cratera rasa.", damageScale: 0.8, craterScale: 0.58, splashScale: 1.24 }
};
var WEAPON_SPECIALIZATIONS = {
  tijolo: {
    pesado: { name: "Tijolo Pesado", detail: "Mais dano no impacto e uma área de dano menor.", damageScale: 1.16, splashScale: 0.84 },
    desmonte: { name: "Desmonte", detail: "Abre uma cratera maior e causa menos dano.", craterScale: 1.26, damageScale: 0.9 }
  },
  cesto: {
    maduras: { name: "Frutas Maduras", detail: "Espalha o dano por uma área maior, com impacto menos forte.", splashScale: 1.24, damageScale: 0.9 },
    sementes: { name: "Sementes Duras", detail: "Abre uma cratera mais estreita e mais funda.", craterScale: 0.83, craterDepth: 1.5 }
  },
  ventosa: {
    pressao: { name: "Pressão", detail: "Perfura mais fundo e deixa uma cratera mais estreita.", craterScale: 0.88, craterDepth: 1.75 },
    aderencia: { name: "Aderência", detail: "Arranca uma faixa mais larga e rasa do terreno.", craterScale: 1.6, craterDepth: 0.42 }
  },
  arcoiris: {
    espectro: { name: "Espectro Longo", detail: "O projétil alcança mais longe com a mesma força e causa menos dano.", speedScale: 1.12, damageScale: 0.9 },
    prisma: { name: "Prisma Largo", detail: "Amplia a área de dano e reduz o alcance do projétil.", splashScale: 1.27, speedScale: 0.87 }
  },
  trovao: {
    ponta: { name: "Ponta de Raio", detail: "Concentra mais dano no impacto em uma área menor.", damageScale: 1.18, splashScale: 0.77 },
    descarga: { name: "Descarga Rasa", detail: "Espalha o dano e escava menos fundo.", splashScale: 1.28, craterDepth: 0.72 }
  },
  kitmedico: {
    recuperacao: { name: "Recuperação", detail: "Recupera até 8 PV por acerto, até duas vezes, com dano menor.", healOnHit: 8, damageScale: 0.88 },
    resgate: { name: "Resgate", detail: "Alcança mais longe e recupera até 3 PV por acerto, até duas vezes.", healOnHit: 3, speedScale: 1.11 }
  },
  cometa: {
    corrente: { name: "Corrente Alta", detail: "Aumenta o alcance do Cometa e reduz a área de dano.", speedScale: 1.09, splashScale: 0.88 },
    laminado: { name: "Papel Laminado", detail: "Causa mais dano, com alcance menor que o do Cometa comum.", damageScale: 1.12, speedScale: 0.89 }
  },
  sino: {
    toque: { name: "Toque Focado", detail: "Concentra mais dano em uma área menor.", damageScale: 1.17, splashScale: 0.76 },
    onda: { name: "Onda Longa", detail: "Espalha a onda por uma área maior, com dano máximo menor.", splashScale: 1.25, damageScale: 0.88 }
  }
};
function weaponSpecialization(weapon, id) {
  const choices = Object.hasOwn(WEAPON_SPECIALIZATIONS, weapon) ? WEAPON_SPECIALIZATIONS[weapon] : null;
  return choices && typeof id === "string" && Object.hasOwn(choices, id) ? choices[id] : null;
}
var MAPS = {
  colinas: {
    name: "Colinas da Brisa",
    detail: "Colinas desiguais, ruína de pedra e rajadas a cada três turnos.",
    hills: [[153, 106, 38], [488, 92, 57], [296, 25, 37]],
    gust: { every: 3, bonus: 2, x: 320 }
  },
  dunas: {
    name: "Dunas da Duna",
    detail: "Duas cristas, uma bacia e areia que desmorona nas crateras.",
    hills: [[320, 57, 57], [135, 33, 27], [216, 34, -17]],
    sand: { rise: 12 }
  },
  ilhas: {
    name: "Ilhas do Céu",
    detail: "Plataformas em alturas diferentes e uma pequena ilha móvel.",
    movingIsland: { from: 212, to: 428, y: 118, width: 30, depth: 12, every: 5 }
  },
  conves: {
    name: "Convés do Salto",
    detail: "Popa alta, mastro indestrutível e barris explosivos.",
    deck: { stern: 250, bow: 283 },
    mast: { x: 320, y: 191, width: 9, depth: 85 },
    barrels: { positions: [186, 455], hp: 2, radius: 42, damage: 16 }
  },
  praia: {
    name: "Praia da Casca",
    detail: "Duna arredondada e banco de areia que a maré cobre.",
    hills: [[307, 61, 38], [457, 47, 13]],
    tide: { from: 395, to: 532, every: 3, moveScale: 0.5 }
  },
  caverna: {
    name: "Caverna de Cristal",
    detail: "Estalactites com vãos e cristais que fortalecem o disparo.",
    ceiling: [[60, 31, 58], [222, 35, 64], [416, 42, 50], [574, 31, 68]],
    crystal: { fromTurn: 15, positions: [225, 415], y: 167, radius: 17, bonus: 20 }
  },
  canyon: {
    name: "Cânion dos Ventos",
    detail: "Vento mais forte e um mirante de arenito que pode ruir.",
    hills: [[94, 95, 87], [551, 83, 48], [393, 29, 39]],
    windScale: 1.5,
    ledge: { x: 393, width: 54, hp: 36, drop: 38 }
  },
  lagoa: {
    name: "Lagoa das Lanternas",
    detail: "Margens em degraus e corrente ascendente que muda de posição.",
    updraft: { centers: [320, 232, 408], every: 4, halfWidth: 70, lift: 0.72 }
  },
  ponte: {
    name: "Ponte Suspensa",
    detail: "Tabuleiro destrutível e cordas que balançam com os impactos.",
    planks: { hp: 24, count: 8 }
  }
};
var mapPhase = (arena, every, length) => Math.floor((arena.shot + (arena.mapSeed ?? 0) % every) / every) % length;
var featureCache = /* @__PURE__ */ new WeakMap();
function mapFeature(arena) {
  if (arena.mapSeed == null) return null;
  const cached = featureCache.get(arena);
  if (cached?.shot === arena.shot && cached.terrain === arena.terrain && cached.collapsed === arena.mapState?.collapsed) return cached.feature;
  const feature = resolveMapFeature(arena);
  featureCache.set(arena, { shot: arena.shot, terrain: arena.terrain, collapsed: arena.mapState?.collapsed, feature });
  return feature;
}
function resolveMapFeature(arena) {
  const spec = MAPS[arena.map];
  const { movingIsland, updraft, tide, gust, crystal, ledge } = spec;
  if (movingIsland) {
    const { from, to, y, width, depth, every } = movingIsland;
    const phase = (arena.shot + arena.mapSeed % (2 * every)) % (2 * every);
    const x = Math.round(from + (to - from) * (1 - Math.abs(phase - every) / every));
    return { kind: "island", x, y, width, depth, label: "Ilha móvel" };
  }
  if (updraft) {
    const x = updraft.centers[mapPhase(arena, updraft.every, updraft.centers.length)];
    return { kind: "updraft", x, y: 220, width: updraft.halfWidth * 2, label: "Corrente ascendente" };
  }
  if (tide) return {
    kind: "tide",
    x: (tide.from + tide.to) / 2,
    y: 286,
    width: tide.to - tide.from,
    active: mapPhase(arena, tide.every, 2) === 1,
    label: "Maré"
  };
  if (gust) return { kind: "gust", x: gust.x, y: 105, active: (arena.shot + 1) % gust.every === 0, label: "Rajada" };
  if (crystal && arena.shot >= crystal.fromTurn) return {
    kind: "crystal",
    x: crystal.positions[arena.mapSeed % crystal.positions.length],
    y: crystal.y,
    radius: crystal.radius,
    label: "Cristal de poder"
  };
  if (ledge && !arena.mapState?.collapsed) return { kind: "ledge", x: ledge.x, y: arenaGroundAt(arena, ledge.x), label: "Mirante frágil" };
  return null;
}
var bridgeSpans = [[0, 36], [48, 112], [124, WIDTH / 4]];
var bridgeDeck = bridgeSpans[1];
function bridgeTop(column) {
  const x = column * 4;
  return 178 + 18 * (1 - ((x - WIDTH / 2) / 128) ** 2);
}
function bridgeBottom(column) {
  return column >= bridgeDeck[0] && column <= bridgeDeck[1] ? bridgeTop(column) + 16 : HEIGHT;
}
function platformGroundAt(terrain, x, map, revision, spans) {
  const column = x / 4;
  const span = spans.find(([first, last]) => column >= first && column <= last);
  if (!span) return null;
  const left = Math.floor(column), right = Math.ceil(column);
  if (revision === 2 && (!hasSolidColumn(map, terrain, left) || !hasSolidColumn(map, terrain, right))) return null;
  const phase = column - left;
  const lowerFace = (col) => map === "ponte" ? bridgeBottom(col) : islandDepth(terrain, ...span, col, revision);
  return {
    top: terrainBetween(terrain[left], terrain[right], phase),
    bottom: terrainBetween(lowerFace(left), lowerFace(right), phase)
  };
}
function platformContact(arena, spans, fromX, fromY, toX, toY) {
  const steps = Math.ceil(Math.max(Math.abs(toX - fromX), Math.abs(toY - fromY))) || 1;
  for (let step = 1; step <= steps; step++) {
    const phase = step / steps;
    const x = terrainBetween(fromX, toX, phase), y = terrainBetween(fromY, toY, phase);
    const ground = platformGroundAt(arena.terrain, x, arena.map, arena.terrainRevision, spans);
    if (ground && ground.top < ground.bottom && y >= ground.top && y <= ground.bottom) {
      return [Math.round(x), Math.round(y)];
    }
  }
  return null;
}
function mastContact(mast, fromX, fromY, toX, toY) {
  const left = mast.x - mast.width / 2, right = mast.x + mast.width / 2;
  if (Math.max(fromX, toX) < left || Math.min(fromX, toX) > right) return null;
  const dx = toX - fromX, dy = toY - fromY;
  let entry = 0, exit = 1;
  for (const [origin, delta, min, max] of [
    [fromX, dx, left, right],
    [fromY, dy, mast.y, mast.y + mast.depth]
  ]) {
    if (!delta) {
      if (origin < min || origin > max) return null;
      continue;
    }
    const start = (min - origin) / delta, end = (max - origin) / delta;
    entry = Math.max(entry, Math.min(start, end));
    exit = Math.min(exit, Math.max(start, end));
    if (entry > exit) return null;
  }
  return [fromX + dx * entry, fromY + dy * entry];
}
var skyIslands = [
  [16, 172, 250, 8],
  [196, 236, 209, 4],
  [264, 376, 170, 10],
  [404, 444, 226, 5],
  [468, 624, 250, 8]
];
MAPS.ilhas.platforms = skyIslands;
MAPS.ponte.spans = bridgeSpans;
function islandSpans(terrain) {
  return solidSpans("ilhas", terrain);
}
function solidSpans(map, terrain) {
  const spans = [];
  let first = null;
  for (let i = 0; i <= terrain.length; i++) {
    if (hasSolidColumn(map, terrain, i)) first ??= i;
    else if (first !== null) {
      spans.push([first, i - 1]);
      first = null;
    }
  }
  return spans;
}
function islandDepth(terrain, first, last, column, revision) {
  if (revision === 2) return fixedIslandBottom[column];
  return islandBottom(terrain[column], first, last, column);
}
function islandBottom(top, first, last, column) {
  const along = (column - first) / Math.max(1, last - first);
  const depth = 9 + Math.min(89, (last - first) * 2.6) * Math.sin(Math.PI * along) ** 0.65;
  return Math.min(HEIGHT, top + depth);
}
var terrainShoulders = {
  colinas: [[240, 64, 6], [395, 47, 4], [582, 35, -4]],
  dunas: [[60, 87, 4], [387, 66, 10], [535, 72, 7]],
  praia: [[210, 98, 6], [525, 68, -4]],
  canyon: [[183, 36, 5], [255, 57, -5], [485, 26, 4]]
};
var craterMaterial = {
  dunas: [1.08, 0.9],
  ilhas: [0.96, 1.02],
  conves: [0.92, 0.85],
  praia: [1.06, 0.87],
  caverna: [0.94, 1.05],
  canyon: [0.98, 1.1],
  lagoa: [1, 0.95]
};
function smoothstep(value) {
  const t = clamp(value, 0, 1);
  return t * t * (3 - 2 * t);
}
function buildTerrain(mapId, revision = 2) {
  const spec = MAPS[mapId];
  const revised = revision === 2;
  const len = WIDTH / 4 + 1;
  return Array.from({ length: len }, (_, i) => {
    const x = i * 4;
    const d = Math.abs(x - 320);
    if (mapId === "ilhas") {
      const platform = spec.platforms.find(([first2, last2]) => x >= first2 && x <= last2);
      if (!platform) return HEIGHT;
      const [first, last, height, ridge] = platform;
      const along = (x - first) / (last - first);
      const arch = Math.sin(Math.PI * along);
      const ridgeDetail = revised ? 1.3 * arch * Math.sin(Math.PI * 5 * along) : 3 * Math.sin(Math.PI * 4 * along);
      return Math.round(height - ridge * arch + ridgeDetail);
    }
    if (spec.deck) {
      const ends = revised ? 5 * (1 - smoothstep(x / 76)) + 3 * (1 - smoothstep((WIDTH - x) / 65)) : 0;
      return Math.round(terrainBetween(spec.deck.stern, spec.deck.bow, x / WIDTH) - ends);
    }
    if (mapId === "caverna") {
      const shelf = revised ? 4 * Math.cos(x * Math.PI / 150) : 0;
      return Math.round(286 - 24 * Math.cos(d * Math.PI / 160) + 8 * Math.sin(i * Math.PI / 14) - shelf);
    }
    if (mapId === "lagoa") {
      const bank = revised ? 18 * smoothstep((d - 44) / 25) + 24 * smoothstep((d - 100) / 34) + 30 * smoothstep((d - 161) / 39) : d > 180 ? 72 : d > 115 ? 42 : d > 56 ? 18 : 0;
      return Math.round(312 - bank + 6 * Math.sin(x / 25));
    }
    if (mapId === "ponte") {
      const bankShape = revised ? 3 * Math.sin(x / 49) : 0;
      if (i <= bridgeSpans[0][1]) return Math.round(266 - x / 12 + 4 * Math.sin(x / 22) + bankShape);
      if (i >= bridgeSpans[2][0]) return Math.round(253 + (x - 496) / 21 + 4 * Math.sin(x / 22) + bankShape);
      if (i >= bridgeDeck[0] && i <= bridgeDeck[1]) return bridgeTop(i);
      return HEIGHT;
    }
    const hills = revised ? [...spec.hills, ...terrainShoulders[mapId]] : spec.hills;
    return Math.round(300 - hills.reduce((height, [center, spread, rise]) => height + rise * Math.exp(-(((x - center) / spread) ** 2)), 0));
  });
}
var fixedIslandBottom = buildTerrain("ilhas").map((top, column) => {
  const span = skyIslands.find(([first, last]) => column * 4 >= first && column * 4 <= last);
  return span ? islandBottom(top, span[0] / 4, span[1] / 4, column) : HEIGHT;
});
function mapWind(map, breeze, rule = "padrao", shot = 0, seed = 0) {
  const { windScale = 1, gust } = MAPS[map];
  const boost = gust && (shot + 1) % gust.every === 0 ? gust.bonus : 0;
  const direction = Math.sign(breeze) || (seed % 2 ? -1 : 1);
  const scaled = direction * Math.ceil((Math.abs(breeze) + boost) * windScale) || 0;
  return rule === "ventoForte" ? scaled * 2 : scaled;
}
var WEAPON_POW = {
  tijolo: { damageScale: 1.55, directBonus: 8, splashScale: 0.9, craterScale: 1.1, craterDepth: 1, speedScale: 1, healOnHit: 0, summary: "Impacto concentrado com +8 de dano no acerto direto." },
  cesto: { damageScale: 1.25, directBonus: 0, splashScale: 1.45, craterScale: 1.15, craterDepth: 1, speedScale: 1, healOnHit: 0, summary: "Respingo amplo (+45% de área), com dano menor no centro." },
  ventosa: { damageScale: 1.35, directBonus: 0, splashScale: 1, craterScale: 0.72, craterDepth: 1.75, speedScale: 1, healOnHit: 0, summary: "Cratera estreita e funda para derrubar o alvo." },
  arcoiris: { damageScale: 1.35, directBonus: 0, splashScale: 1.05, craterScale: 1.65, craterDepth: 0.6, speedScale: 1, healOnHit: 0, summary: "Cratera larga e rasa para tirar apoio em área maior." },
  trovao: { damageScale: 1.85, directBonus: 0, splashScale: 0.75, craterScale: 1, craterDepth: 1, speedScale: 1, healOnHit: 0, summary: "Descarga concentrada: dano alto no centro, queda rápida fora." },
  kitmedico: { damageScale: 1.15, directBonus: 0, splashScale: 1, craterScale: 1, craterDepth: 1, speedScale: 1, healOnHit: 18, summary: "Recupera até 18 de vida ao acertar (teto 100), com dano menor." },
  cometa: { damageScale: 1.4, directBonus: 0, splashScale: 1, craterScale: 1.1, craterDepth: 1, speedScale: 1.18, healOnHit: 0, summary: "Velocidade inicial +18%. O alcance varia com ângulo, força, vento e obstáculos." },
  sino: { damageScale: 1.35, directBonus: 0, splashScale: 1.55, craterScale: 0.45, craterDepth: 0.7, speedScale: 1, healOnHit: 0, summary: "Onda ampla (+55% de alcance) com pouca escavação." }
};
var groupStarts = {
  ilhas: { 3: [88, 320, 552], 4: [56, 216, 424, 584] },
  ponte: { 3: [88, 320, 552], 4: [72, 232, 408, 568] }
};
var teamForSeat = (seat) => seat % 2;
var sameTeam = (arena, a, b) => arena.mode === "duplas" && teamForSeat(a) === teamForSeat(b);
var aliveSeats = (arena) => arena.fighters.flatMap((fighter, seat) => fighter.hp > 0 ? [seat] : []);
function teamLife(arena) {
  const life = [0, 0];
  arena.fighters.forEach((fighter, seat) => {
    life[teamForSeat(seat)] += fighter.hp;
  });
  return life;
}
function shotSupportItems({ item, items } = {}) {
  return items ?? (item == null ? [] : [item]);
}
var ITEM_COMBO_SURCHARGE = 30;
var RANGED_SUPPORT_ITEMS = [
  {
    id: "reparoAliado",
    name: "Reparo à distância",
    icon: "reparo",
    amount: 20,
    delay: 45,
    detail: "Recupera até 20 PV ao acertar um aliado vivo."
  },
  {
    id: "escudoAliado",
    name: "Escudo à distância",
    icon: "casca",
    amount: 15,
    delay: 60,
    detail: "Protege um aliado vivo contra até 15 de dano inimigo. Escudos não somam."
  }
];
var rangedSupport = (id) => RANGED_SUPPORT_ITEMS.find((item) => item.id === id);
var availableSupport = (room, id) => !rangedSupport(id) || room.mode === "duplas" || room.mode === "coop";
var usesTimeline = (arena) => arena.rule === "delay" || arena.itemCombos === true || arena.fighters.some((fighter) => fighter.supportItems?.some(rangedSupport));
function shotDelay(shot = {}, arena) {
  const { move = 0, skill, pow } = shot;
  const items = shotSupportItems(shot);
  const distance = arena && move ? movementTarget(arena, move) - arena.fighters[arena.turn].x : move;
  return 100 + Math.abs(distance) + items.reduce((total, id) => total + (rangedSupport(id)?.delay ?? 45), 0) + (items.length === 2 ? ITEM_COMBO_SURCHARGE : 0) + (skill ? 40 : 0) + (pow ? 60 : 0);
}
function timelineOrder(arena, shot) {
  const extra = shot ? shotDelay(shot, arena) : 0;
  const count = arena.fighters.length;
  const cyclicDistance = (seat) => (seat - arena.turn + count - 1) % count;
  return aliveSeats(arena).map((seat) => ({
    seat,
    delay: (arena.fighters[seat].delay || 0) + (seat === arena.turn ? extra : 0)
  })).sort((a, b) => a.delay - b.delay || cyclicDistance(a.seat) - cyclicDistance(b.seat));
}
function shotDirection(arena, direction, seat = arena.turn) {
  if (!arena.mission && arena.fighters.length === 2) {
    return Math.sign(arena.fighters[1 - seat].x - arena.fighters[seat].x) || (seat ? -1 : 1);
  }
  if (direction === -1 || direction === 1) return direction;
  const { x } = arena.fighters[seat];
  const rivals = arena.mission ? missionTargets(arena) : arena.fighters.filter((fighter, i) => i !== seat && fighter.hp > 0 && !sameTeam(arena, seat, i));
  const closest = rivals.reduce((best, fighter) => !best || Math.abs(fighter.x - x) < Math.abs(best.x - x) ? fighter : best, null);
  return Math.sign((closest?.x ?? WIDTH / 2) - x) || 1;
}
var activeCombatants = ({ players, data }) => players.filter((player, seat) => !player.left && (!data.arena || !data.arena.mission && data.arena.fighters.length === 2 || data.arena.fighters[seat].hp > 0));
function newArena(kits, first = 0, breeze = wind(), powers = kits, mapId = "colinas", weapons = ["tijolo", "tijolo"], rule = "padrao", mapSeed = Math.abs(breeze), { mode, classicAim, friendlyFire, specializations = [], itemCombos } = {}) {
  const resolvedMap = Object.hasOwn(MAPS, mapId) ? mapId : "colinas";
  const terrain = buildTerrain(resolvedMap);
  const resolvedRule = ["demolicao", "ventoForte", "delay"].includes(rule) ? rule : "padrao";
  const teams = mode === "duplas" && kits.length === 4;
  const mission = mode === "coop" ? createMission(resolvedMap, kits.length) : null;
  const arena = {
    map: resolvedMap,
    mapSeed,
    mapState: {},
    terrainRevision: 2,
    rule: resolvedRule,
    ...teams ? { mode: "duplas", friendlyFire: friendlyFire === true } : {},
    ...mission ? { mode: "coop", mission } : {},
    ...(teams || mission) && itemCombos === true ? { itemCombos: true } : {},
    ...classicAim === true ? { classicAim: true } : {},
    terrain,
    wind: mapWind(resolvedMap, breeze, resolvedRule),
    turn: first,
    shot: 0,
    last: null,
    outcome: null,
    chestTurn: 8 + Math.abs(breeze) % 4,
    fighters: kits.map((kit, i) => {
      const position = teams ? teamForSeat(i) * 2 + Math.floor(i / 2) : i;
      const weapon = Object.hasOwn(WEAPONS, weapons[i]) ? weapons[i] : "tijolo";
      const specialization = specializations[i];
      return {
        kit,
        power: validPower(powers[i]) ? powers[i] : kit,
        weapon,
        ...weaponSpecialization(weapon, specialization) ? { specialization } : {},
        heals: 0,
        pow: 0,
        turns: 0,
        delay: 0,
        items: { duplo: false, aviao: false, reparo: false, saltoVento: false, tiroForte: false },
        x: groupStarts[resolvedMap]?.[kits.length]?.[position] ?? Math.round(90 + position * 460 / Math.max(1, kits.length - 1)),
        hp: 100,
        shield: 0,
        used: false,
        stats: { shots: 0, hits: 0, damageDealt: 0 }
      };
    })
  };
  if (mission) scheduleMissionStrike(arena);
  return arena;
}
function movementTarget(arena, move) {
  const actor = arena.fighters[arena.turn];
  const rival = arena.fighters[1 - arena.turn];
  const feature = mapFeature(arena), tide = MAPS[arena.map].tide;
  if (feature?.kind === "tide" && feature.active && actor.x >= tide.from && actor.x <= tide.to)
    move = Math.trunc(move * tide.moveScale);
  if (feature?.kind === "island" && actor.platform === "island") {
    let min2 = Math.ceil(feature.x - feature.width / 2);
    let max2 = Math.floor(feature.x + feature.width / 2);
    for (const other of arena.fighters) {
      if (other === actor || !other.hp || other.platform !== "island") continue;
      if (other.x < actor.x) min2 = Math.max(min2, Math.min(actor.x, other.x + 24));
      if (other.x > actor.x) max2 = Math.min(max2, Math.max(actor.x, other.x - 24));
    }
    return clamp(actor.x + move, min2, max2);
  }
  let min = 12, max = WIDTH - 12;
  if (!arena.mission && arena.fighters.length === 2) {
    min = arena.turn ? Math.max(332, rival.x + 24) : 12;
    max = arena.turn ? WIDTH - 12 : Math.min(308, rival.x - 24);
    if (actor.x < min || actor.x > max) {
      min = actor.x > rival.x ? Math.min(actor.x, rival.x + 24) : 12;
      max = actor.x <= rival.x ? Math.max(actor.x, rival.x - 24) : WIDTH - 12;
    }
  } else {
    for (const other of arena.fighters) {
      if (other === actor || !other.hp) continue;
      if (other.x < actor.x) min = Math.max(min, Math.min(actor.x, other.x + 24));
      if (other.x > actor.x) max = Math.min(max, Math.max(actor.x, other.x - 24));
    }
  }
  const spans = arena.map === "ponte" ? arena.terrainRevision === 2 ? solidSpans("ponte", arena.terrain) : bridgeSpans : arena.map === "ilhas" ? islandSpans(arena.terrain) : [];
  const support = spans.find(([first, last]) => actor.x >= first * 4 - 2 && actor.x <= last * 4 + 2);
  if (support) {
    min = Math.max(min, Math.min(actor.x, support[0] * 4));
    max = Math.min(max, Math.max(actor.x, support[1] * 4));
  }
  return clamp(actor.x + move, min, max);
}
function aim(arena, shot) {
  const { angle, power, move = 0, skill = false, pow = false, direction } = shot;
  const support = shotSupportItems(shot).some(rangedSupport);
  const actor = arena.fighters[arena.turn];
  const rivals = arena.mission ? [] : arena.fighters.filter((fighter, seat) => seat !== arena.turn && (arena.fighters.length === 2 || fighter.hp > 0) && (arena.friendlyFire || !sameTeam(arena, arena.turn, seat)));
  const targets = missionTargets(arena);
  const active = skill && !actor.used;
  const x = movementTarget(arena, move);
  const islandMap = arena.map === "ilhas";
  const islands = islandMap ? islandSpans(arena.terrain) : [];
  const bridge = arena.map === "ponte";
  const swept = bridge || islandMap && arena.terrainRevision === 2;
  const spec = MAPS[arena.map], feature = mapFeature(arena);
  const mast = arena.mapSeed != null && spec.mast;
  const y = fighterGround(arena, actor, x, feature) - 16;
  const radians = angle * Math.PI / 180;
  const powSpec = pow ? WEAPON_POW[actor.weapon] ?? WEAPON_POW.tijolo : null;
  const specialization = weaponSpecialization(actor.weapon, actor.specialization);
  const velocity = (2 + power * 0.115) * (WEAPONS[actor.weapon]?.speedScale ?? 1) * (specialization?.speedScale ?? 1) * (powSpec?.speedScale ?? 1);
  const facing = shotDirection(arena, direction);
  const vx = facing * Math.cos(radians) * velocity;
  const vy = -Math.sin(radians) * velocity;
  const equipped = active ? powerOf(actor) : null;
  const effectiveWind = equipped === "brisa" ? 0 : equipped === "nevoa" ? -arena.wind || 0 : arena.wind;
  const airflow = effectiveWind * (arena.practiceAssist ? 5e-3 : 9e-3);
  const points = [[x, y]];
  let updraft = 0;
  let impact = null, obstacle, charged = false, contactSeat;
  let lastX = x, lastY = y;
  for (let t = 1; t < 220; t++) {
    const px = x + vx * t + airflow * t * t;
    if (spec.updraft && Math.abs(px - (feature?.x ?? 320)) <= spec.updraft.halfWidth) updraft += spec.updraft.lift;
    const py = y + vy * t + 0.115 * t * t - updraft;
    if (swept) {
      impact = platformContact(arena, bridge ? bridgeSpans : islands, lastX, lastY, px, py);
      if (impact) {
        points.push(impact);
        break;
      }
    }
    if (mast) {
      const contact = mastContact(mast, lastX, lastY, px, py);
      if (contact && contact[1] < arenaGroundAt(arena, contact[0])) {
        impact = contact.map(Math.round);
        points.push(impact);
        obstacle = "mast";
        break;
      }
    }
    lastX = px;
    lastY = py;
    points.push([Math.round(px) || 0, Math.round(py) || 0]);
    if (feature?.kind === "crystal" && (px - feature.x) ** 2 + (py - feature.y) ** 2 <= feature.radius ** 2) charged = true;
    obstacle = obstacleAt(arena, feature, spec, px, py);
    if (obstacle !== void 0) {
      impact = points.at(-1);
      break;
    }
    const target2 = targets.find((entry) => Math.hypot(px - entry.x, py - entry.y) <= entry.radius);
    if (target2) {
      impact = points.at(-1);
      obstacle = "mission-target";
      break;
    }
    if (px < 0 || px > WIDTH || (bridge || islandMap) && py > HEIGHT) break;
    const ground = islandMap && !swept ? platformGroundAt(arena.terrain, px, arena.map, arena.terrainRevision, islands) : null;
    const groundHit = ground ? py >= ground.top && py <= ground.bottom : !bridge && !islandMap && py >= arenaGroundAt(arena, px);
    const touches = (fighter) => Math.hypot(px - fighter.x, py - fighterGround(arena, fighter, fighter.x, feature) + 12) < 14;
    if (support && !groundHit) {
      const seat = arena.fighters.findIndex((fighter, i) => i !== arena.turn && fighter.hp > 0 && touches(fighter));
      if (seat !== -1) contactSeat = seat;
    }
    if (groundHit || (support ? contactSeat !== void 0 : rivals.some(touches))) {
      impact = [Math.round(px), Math.round(py)];
      break;
    }
  }
  return {
    x,
    y,
    points,
    impact,
    wind: effectiveWind,
    obstacle,
    charged,
    facing,
    ...contactSeat !== void 0 ? { contactSeat } : {}
  };
}
function fighterGround(arena, fighter, x = fighter.x, feature = mapFeature(arena)) {
  return fighter.platform === "island" && feature?.kind === "island" ? feature.y : arenaGroundAt(arena, x);
}
function obstacleAt(arena, feature, spec, x, y) {
  if (arena.mapSeed == null) return;
  if (feature?.kind === "island" && Math.abs(x - feature.x) <= feature.width / 2 && y >= feature.y && y <= feature.y + feature.depth) return "island";
  if (spec.ceiling) {
    for (const [center, halfWidth, depth] of spec.ceiling) {
      const fraction = 1 - Math.abs(x - center) / halfWidth;
      if (fraction >= 0 && y >= 0 && y <= depth * fraction) return "ceiling";
    }
  }
  const barrels = spec.barrels;
  if (barrels) {
    const index = barrels.positions.findIndex((bx, i) => (arena.mapState?.barrels?.[i] ?? barrels.hp) > 0 && (x - bx) ** 2 + (y - arenaGroundAt(arena, bx) + 10) ** 2 < 12 ** 2);
    if (index >= 0) return index;
  }
}
var SHOT_MODIFIERS = [
  { id: "triplo", icon: "+2", name: "Rajada Tripla", turn: 5, detail: "Três tiros em sequência, com 45% do dano base por tiro." },
  { id: "leque", icon: "↗", name: "Tiro em Leque", turn: 4, detail: "Três projéteis juntos em ângulos diferentes, com 45% do dano base por projétil." },
  { id: "duplo", icon: "+1", name: "Tiro Duplo", turn: 3, detail: "Dois tiros em sequência, com 65% do dano base por tiro." },
  ...[50, 40, 30, 20, 10].map((bonus) => ({
    id: bonus === 20 ? "tiroForte" : "dano" + bonus,
    icon: "+" + bonus + "%",
    name: "Dano +" + bonus + "%",
    bonus,
    turn: bonus >= 30 ? 3 + (bonus - 30) / 10 : 1,
    detail: "Aumenta o dano do próximo tiro sem mudar a trajetória."
  }))
];
var damageBonus = (item) => SHOT_MODIFIERS.find((entry) => entry.id === item)?.bonus || 0;
var firingPattern = (item) => item === "duplo" || item === "triplo" || item === "leque";
function supportComboError(items) {
  if (items.length > 2) return "Escolha no máximo dois itens de apoio.";
  if (items.length !== 2) return "";
  if (new Set(items).size !== items.length) return "Escolha dois itens diferentes.";
  if (items.some(rangedSupport)) return "O disparo de apoio ocupa o turno inteiro.";
  if (items.includes("saltoVento") && !items.includes("reparo")) return "Salto de Vento combina apenas com Reparo.";
  if (items.every(firingPattern)) return "Combine apenas um tipo de rajada.";
  return "";
}
var SUPPORT_ITEMS = [
  { id: "reparo", name: "Reparo +15", detail: "Recupera até 15 de vida. A partir do turno 5." },
  { id: "saltoVento", name: "Salto de Vento", detail: "Reposiciona sem causar dano." },
  ...SHOT_MODIFIERS,
  ...RANGED_SUPPORT_ITEMS
];
var validSupportItems = (room, items) => Array.isArray(items) && items.length === 3 && new Set(items).size === 3 && items.every((id) => availableSupport(room, id) && SUPPORT_ITEMS.some((item) => item.id === id));
var WIND_JUMP_INVALID = "Sem pouso válido aqui. Item mantido.";
function windJumpLanding(arena, { impact, obstacle, points }) {
  if (!impact) return null;
  const x = Math.round(impact[0]);
  if (x < 12 || x > WIDTH - 12 || impact[1] >= HEIGHT - 20) return null;
  if (arena.fighters.some((fighter, seat) => seat !== arena.turn && fighter.hp > 0 && Math.abs(x - fighter.x) < 24)) return null;
  if (obstacle === "island") {
    const island = mapFeature(arena);
    if (island?.kind === "island" && points.at(-2)?.[1] <= island.y && impact[1] >= island.y) {
      return { x, y: island.y, platform: "island" };
    }
    return null;
  }
  if (obstacle !== void 0) return null;
  const y = arenaGroundAt(arena, x);
  if (y >= HEIGHT - 20 || (arena.map === "ilhas" || arena.map === "ponte") && Math.abs(impact[1] - y) > 3) return null;
  return { x, y };
}
function fire(arena, shot, nextWind = turnWind(arena)) {
  const { angle, power, move, skill, pow = false } = shot;
  const shooter = arena.fighters[arena.turn];
  const group = Boolean(arena.mission) || arena.fighters.length > 2;
  if (group && !shooter.hp) throw Error("O jogador foi eliminado.");
  if (shot.direction !== void 0 && shot.direction !== -1 && shot.direction !== 1)
    throw Error("Confira a direção do disparo.");
  if (arena.outcome !== null) throw Error("O duelo terminou.");
  if (!Number.isInteger(angle) || angle < 8 || angle > 85 || !Number.isInteger(power) || power < 10 || power > 100 || !Number.isInteger(move) || Math.abs(move) > moveLimit(powerOf(shooter), skill, shooter.kit) || typeof skill !== "boolean" || skill && shooter.used) throw Error("Confira os ajustes do disparo.");
  if (shot.items !== void 0 && (!Array.isArray(shot.items) || shot.item != null))
    throw Error("Confira os itens de apoio do disparo.");
  const items = shotSupportItems(shot);
  if ((skill ? 1 : 0) + (items.length ? 1 : 0) + (pow ? 1 : 0) > 1)
    throw Error("Poder e POW ocupam o turno inteiro.");
  if (items.length > 1 && (!arena.itemCombos || !["duplas", "coop"].includes(arena.mode)))
    throw Error("A sala permite apenas um item por turno.");
  const comboError = supportComboError(items);
  if (comboError) throw Error(comboError);
  for (const id of items) {
    const support2 = rangedSupport(id);
    const modifier = SHOT_MODIFIERS.find((entry) => entry.id === id);
    const minItemTurn = modifier?.turn ?? (id === "reparo" ? 5 : id === "saltoVento" || support2 ? 1 : Infinity);
    if (!availableSupport(arena, id) || (support2 || shooter.supportItems) && !shooter.supportItems?.includes(id) || shooter.items?.[id] || (shooter.turns || 0) + 1 < minItemTurn)
      throw Error("Este item ainda não está disponível.");
  }
  if (pow && (shooter.pow || 0) < 60) throw Error("POW ainda não está pronto.");
  const item = items.find(firingPattern) ?? items.find((id) => id === "saltoVento") ?? items.find(damageBonus) ?? items[0] ?? null;
  const trajectory = aim(arena, shot);
  const jump = item === "saltoVento" ? windJumpLanding(arena, trajectory) : null;
  if (item === "saltoVento" && !jump) throw Error(WIND_JUMP_INVALID);
  const projectileShot = { ...shot, item, items };
  const next = structuredClone(arena);
  const actor = next.fighters[arena.turn];
  actor.stats ??= { shots: 0, hits: 0, damageDealt: 0 };
  actor.turns = (actor.turns || 0) + 1;
  if (usesTimeline(next)) {
    actor.delay = (actor.delay || 0) + shotDelay(shot, arena);
  }
  const usedSpecials = items.length ? items : pow ? ["pow"] : skill ? [powerOf(actor)] : [];
  for (const id of usedSpecials) {
    const used = actor.stats.specials ??= {};
    used[id] = (used[id] || 0) + 1;
  }
  for (const id of items) (actor.items ??= {})[id] = true;
  if (items.includes("reparo")) actor.hp = Math.min(100, actor.hp + 15);
  if (pow) actor.pow = 0;
  const support = rangedSupport(item);
  if (support) {
    applyRangedSupport(next, shot, trajectory, support);
    return finishTurn(next, nextWind);
  }
  if (jump) {
    const { points, impact, wind: effectiveWind, x: startX } = trajectory;
    delete actor.platform;
    Object.assign(actor, jump);
    const summary2 = {
      points,
      impact,
      damage: 0,
      rawDamage: 0,
      seat: next.turn,
      angle,
      power,
      wind: effectiveWind,
      facing: trajectory.facing,
      ...group ? { targets: [] } : {},
      turnWind: next.wind,
      feedback: "teleport",
      landing: impact,
      special: "saltoVento",
      ...items.length === 2 ? { items } : {},
      teleport: { from: startX, to: actor.x, moved: true }
    };
    next.last = summary2;
    next.lastBySeat = { ...arena.lastBySeat ?? {}, [arena.turn]: summary2 };
    return finishTurn(next, nextWind);
  }
  if (skill) {
    actor.used = true;
    if (powerOf(actor) === "casca") actor.shield = 15;
  }
  const fanAngles = item === "leque" ? [-7, 7].map((delta) => clamp(angle + delta, 8, 85)) : [];
  const fan = next.mission ? [] : fanAngles.map((rayAngle) => aim(arena, { ...shot, angle: rayAngle }));
  const count = item === "duplo" ? 2 : item === "triplo" || item === "leque" ? 3 : 1;
  const shots = [];
  let beforeTerrain = arena.terrain;
  for (let index = 0; index < count; index++) {
    const rayAngle = fanAngles[index - 1] ?? angle;
    const path = index === 0 ? trajectory : fan[index - 1] ? { ...fan[index - 1], x: actor.x } : aim(next, { ...shot, angle: rayAngle, direction: trajectory.facing, move: 0 });
    const projectile = applyProjectile(next, { ...projectileShot, angle: rayAngle }, path);
    shots.push(projectile);
    if (group && next.rule === "demolicao") {
      for (const fall of projectile.falls ?? []) if (fall.voidFall) next.fighters[fall.seat].hp = 0;
    }
    if (index === count - 1 || group && (!actor.hp || !next.mission && survivingWinner(next) !== null) || !group && item !== "leque" && next.rule === "demolicao" && (projectile.falls?.some((f) => f.voidFall) || !next.fighters[0].hp || !next.fighters[1].hp)) break;
    projectile.after = {
      fighters: next.fighters.map(({ x, hp, pow: pow2, shield }) => ({ x, hp, pow: pow2, shield })),
      terrainPatch: next.terrain.flatMap((height, column) => height === beforeTerrain[column] ? [] : [[column, height]]),
      chest: next.chest ?? null,
      ...next.mapState ? { mapState: structuredClone(next.mapState) } : {},
      ...next.mission ? { mission: structuredClone(next.mission) } : {}
    };
    beforeTerrain = next.terrain;
  }
  const last = shots.at(-1);
  const { after, ...summary } = last;
  summary.angle = angle;
  summary.damage = shots.reduce((total, entry) => total + entry.damage, 0);
  summary.rawDamage = shots.reduce((total, entry) => total + entry.rawDamage, 0);
  const healed = shots.reduce((total, entry) => total + (entry.healed ?? 0), 0);
  if (healed) summary.healed = healed;
  if (items.length === 2) summary.items = items;
  if (summary.damage) summary.feedback = "damage";
  if (group && shots.length > 1) {
    const targets = /* @__PURE__ */ new Map();
    for (const target2 of shots.flatMap((entry) => entry.targets)) {
      const total = targets.get(target2.seat) ?? { seat: target2.seat, damage: 0, rawDamage: 0 };
      total.damage += target2.damage;
      total.rawDamage += target2.rawDamage;
      if (target2.absorbedDamage !== void 0)
        total.absorbedDamage = (total.absorbedDamage ?? 0) + target2.absorbedDamage;
      targets.set(target2.seat, total);
    }
    summary.targets = [...targets.values()];
  }
  const collection = shots.find((entry) => entry.chestReward);
  if (collection) {
    summary.chestReward = collection.chestReward;
    summary.chestGain = collection.chestGain;
  }
  const falls = shots.flatMap((entry) => entry.falls ?? []);
  if (falls.length) summary.falls = falls;
  const selfHits = shots.flatMap((entry) => entry.selfHit ? [entry.selfHit] : []);
  if (selfHits.length) summary.selfHit = {
    seat: arena.turn,
    damage: selfHits.reduce((total, hit) => total + hit.damage, 0),
    rawDamage: selfHits.reduce((total, hit) => total + hit.rawDamage, 0)
  };
  const mapEvents = shots.flatMap((entry) => entry.mapEvents ?? []);
  if (mapEvents.length) summary.mapEvents = mapEvents;
  if (next.mission) {
    summary.missionHits = shots.flatMap((entry) => entry.missionHits);
    summary.protectionDamage = shots.reduce((sum, entry) => sum + entry.protectionDamage, 0);
  }
  if (shots.some((entry) => entry.absorbedDamage !== void 0)) {
    summary.absorbedDamage = shots.reduce((total, entry) => total + (entry.absorbedDamage ?? 0), 0);
  }
  next.last = shots.length > 1 ? { ...summary, projectiles: shots } : summary;
  next.lastBySeat = { ...arena.lastBySeat ?? {}, [arena.turn]: summary };
  return finishTurn(next, nextWind);
}
var VOID_FALL_DAMAGE = 15;
function hasSolidColumn(map, terrain, col) {
  if (col < 0 || col >= terrain.length) return false;
  if (map === "ilhas") return terrain[col] < HEIGHT;
  if (map === "ponte") {
    const [start, end] = bridgeSpans[1];
    if (col >= start && col <= end) return terrain[col] < bridgeBottom(col);
    return terrain[col] < HEIGHT && (col <= bridgeSpans[0][1] || col >= bridgeSpans[2][0]);
  }
  return true;
}
function findNearestSolidX(map, terrain, targetX, occupied) {
  const startCol = Math.round(clamp(targetX, 12, WIDTH - 12) / 4);
  let fallback, fallbackGap = -1;
  for (let dist = 0; dist < terrain.length; dist++) {
    for (const dir of dist === 0 ? [0] : [-1, 1]) {
      const col = startCol + dir * dist;
      const x = col * 4;
      if (x < 12 || x > WIDTH - 12) continue;
      if (!hasSolidColumn(map, terrain, col)) continue;
      const gap = occupied.reduce((distance, other) => Math.min(distance, Math.abs(x - other)), Infinity);
      if (gap >= 24) return x;
      if (gap > fallbackGap) {
        fallback = x;
        fallbackGap = gap;
      }
    }
  }
  return fallback;
}
function settleFighter(next, seat) {
  const fighter = next.fighters[seat];
  const occupied = next.fighters.filter((other, i) => i !== seat && other.hp > 0).map((other) => other.x);
  const col = Math.round(clamp(fighter.x, 0, WIDTH) / 4);
  const fromX = fighter.x;
  const fromY = fighter.y ?? fighterGround(next, fighter);
  if (fighter.platform === "island") {
    fighter.y = fighterGround(next, fighter);
    return null;
  }
  const ground = arenaGroundAt(next, fromX);
  if (hasSolidColumn(next.map, next.terrain, col) && ground < HEIGHT) {
    const toY2 = ground;
    fighter.y = toY2;
    if (toY2 > fromY + 2) {
      return { seat, fromX, fromY, toX: fromX, toY: toY2, voidFall: false, damage: 0 };
    }
    return null;
  }
  const support = findNearestSolidX(next.map, next.terrain, fromX, occupied);
  const damage = support === void 0 ? fighter.hp : Math.min(fighter.hp, VOID_FALL_DAMAGE);
  fighter.hp -= damage;
  const toX = support ?? fromX;
  const toY = arenaGroundAt(next, toX);
  fighter.x = toX;
  fighter.y = toY;
  return { seat, fromX, fromY, toX, toY, voidFall: true, damage };
}
function applyRangedSupport(next, { angle, power }, { x, points, impact, wind: wind2, facing, contactSeat }, item) {
  const actor = next.fighters[next.turn];
  actor.x = x;
  actor.y = fighterGround(next, actor);
  const ally = contactSeat !== void 0 && (next.mission || sameTeam(next, next.turn, contactSeat)) ? next.fighters[contactSeat] : null;
  const support = { seat: ally ? contactSeat : null, healed: 0, shield: 0 };
  if (ally && item.id === "reparoAliado") {
    support.healed = Math.min(item.amount, 100 - ally.hp);
    ally.hp += support.healed;
  } else if (ally) {
    support.shield = Math.max(0, item.amount - (ally.shield || 0));
    ally.shield = Math.max(ally.shield || 0, item.amount);
  }
  const [endX, endY] = impact ?? points.at(-1);
  const summary = {
    points,
    impact,
    wind: wind2,
    facing,
    seat: next.turn,
    angle,
    power,
    turnWind: next.wind,
    damage: 0,
    rawDamage: 0,
    targets: [],
    special: item.id,
    support,
    landing: [clamp(endX, 0, WIDTH), clamp(endY, 0, HEIGHT)]
  };
  next.last = summary;
  next.lastBySeat = { ...next.lastBySeat ?? {}, [next.turn]: summary };
}
function applyProjectile(next, shot, { x, points, impact, wind: effectiveWind, obstacle, charged, facing }) {
  const { angle, power, skill, item, items, pow = false } = shot;
  const actor = next.fighters[next.turn];
  const group = Boolean(next.mission) || next.fighters.length > 2;
  const targets = next.mission ? [] : next.fighters.flatMap((fighter, seat) => {
    const teammate = sameTeam(next, next.turn, seat);
    return fighter !== actor && (!group || fighter.hp > 0) && (!teammate || next.friendlyFire) ? [{ fighter, seat, teammate, damage: 0, rawDamage: 0 }] : [];
  });
  const standing = next.fighters.map((fighter) => !group || fighter.hp > 0);
  const terrain = next.terrain;
  actor.x = x;
  if (next.terrainRevision === 2) {
    next.fighters.forEach((fighter, seat) => {
      if (standing[seat]) fighter.y = fighterGround(next, fighter);
    });
  }
  actor.stats.shots = (actor.stats.shots || 0) + 1;
  let damage = 0, rawDamage = 0, absorbedDamage = 0;
  let enemyDamage = 0, enemyAbsorbed = 0;
  let powGain = 0, healed = 0, selfHit;
  let protectionDamage = 0;
  const missionHits = [];
  const mapEvents = [];
  const spec = MAPS[next.map];
  const hadShield = targets.some(({ fighter, teammate }) => !teammate && fighter.shield > 0);
  if (impact) {
    const [ix, iy] = impact;
    const weapon = WEAPONS[actor.weapon] || WEAPONS.tijolo;
    const specialization = weaponSpecialization(actor.weapon, actor.specialization);
    const powSpec = pow ? WEAPON_POW[actor.weapon] ?? WEAPON_POW.tijolo : null;
    const pulse = skill && powerOf(actor) === "lumo";
    const damageScale = weapon.damageScale * (specialization?.damageScale ?? 1) * (actor.kit === "duna" ? 0.92 : 1) * (item === "duplo" ? 0.65 : item === "triplo" || item === "leque" ? 0.45 : 1) * (1 + items.reduce((total, id) => total + damageBonus(id), 0) / 100) * (powSpec ? powSpec.damageScale : 1) * (pulse ? 0.78 : 1);
    const craterScale = weapon.craterScale * (specialization?.craterScale ?? 1) * (actor.kit === "brisa" || actor.kit === "salto" ? 0.9 : actor.kit === "duna" ? 1.1 : 1) * (powSpec ? powSpec.craterScale : 1);
    const computerLearning = next.practiceAssist && next.turn === 1 ? Math.min(1, 0.55 + (actor.stats.shots - 1) * 0.05) : 1;
    const cap = Math.round((skill && powerOf(actor) === "duna" ? 24 : 37) * damageScale * computerLearning * (charged ? 1 + spec.crystal.bonus / 100 : 1));
    const playerAssist = next.practiceAssist && next.turn === 0;
    const damageRadius = (playerAssist ? 150 : 60) * (weapon.splashScale ?? 1) * (specialization?.splashScale ?? 1) * (pulse ? 1.28 : 1) * (powSpec ? powSpec.splashScale : 1);
    let barrelRadius = 0, barrelDamage = 0;
    if (typeof obstacle === "number") {
      const { positions, hp, radius: radius2, damage: blast } = spec.barrels;
      const barrels = (next.mapState ??= {}).barrels ??= positions.map(() => hp);
      if (--barrels[obstacle] === 0) {
        barrelRadius = radius2;
        barrelDamage = blast;
        if (Math.hypot(actor.x - ix, fighterGround(next, actor) - iy) < radius2) {
          const dealt = Math.min(actor.hp, blast);
          actor.hp -= dealt;
          if (dealt) selfHit = { seat: next.turn, damage: dealt, rawDamage: blast };
        }
        mapEvents.push({ kind: "barrel", x: ix, y: iy });
      }
    }
    if (charged) mapEvents.push({ kind: "crystal", x: ix, y: iy });
    if (next.mission) {
      for (const target2 of missionTargets(next)) {
        const distance = Math.hypot(ix - target2.x, iy - target2.y);
        const potential = Math.max(0, Math.round(cap * (1 - Math.max(0, distance - target2.radius) / damageRadius)));
        const dealt = Math.min(target2.hp, potential);
        if (!dealt) continue;
        next.mission.hp[target2.id] -= dealt;
        missionHits.push({
          name: target2.name,
          x: target2.x,
          y: target2.y,
          damage: dealt,
          rawDamage: potential,
          destroyed: !next.mission.hp[target2.id]
        });
        damage += dealt;
        rawDamage += potential;
        enemyDamage += dealt;
        powGain += dealt;
        actor.stats.damageDealt = (actor.stats.damageDealt || 0) + dealt;
      }
      const protection = missionSpec(next.mission).protection;
      if (protection) {
        const distance = Math.hypot(ix - protection.x, iy - arenaGroundAt(next, protection.x) + 18);
        protectionDamage = Math.min(next.mission.integrity, Math.max(0, Math.round(cap * 0.35 * (1 - distance / 35))));
        next.mission.integrity -= protectionDamage;
      }
    }
    for (const target2 of targets) {
      const rival = target2.fighter;
      const distance = Math.hypot(ix - rival.x, iy - fighterGround(next, rival) + 12);
      const falloff = clamp(distance / damageRadius, 0, 1);
      const splash = playerAssist ? falloff * (0.62 + 0.38 * falloff) : falloff;
      let potential = Math.max(0, Math.round(cap * (1 - splash)));
      if (skill && powerOf(actor) === "duna" && potential > 0) potential += 5;
      if (powSpec?.directBonus && distance < 14 && potential > 0) potential += powSpec.directBonus;
      if (distance < barrelRadius) potential += barrelDamage;
      if (!target2.teammate && rival.shield > 0) {
        target2.absorbedDamage = Math.min(rival.shield, Math.round(potential * 0.5));
        absorbedDamage += target2.absorbedDamage;
      }
      const afterShield = potential - (target2.absorbedDamage ?? 0);
      target2.rawDamage = potential;
      target2.damage = Math.min(rival.hp, afterShield);
      rival.hp -= target2.damage;
      damage += target2.damage;
      rawDamage += potential;
      if (!target2.teammate) {
        enemyDamage += target2.damage;
        enemyAbsorbed += target2.absorbedDamage ?? 0;
        powGain += target2.damage;
        actor.stats.damageDealt = (actor.stats.damageDealt || 0) + target2.damage;
      }
      if (target2.damage > 0) rival.pow = Math.min(60, (rival.pow || 0) + target2.damage);
    }
    if (enemyDamage + enemyAbsorbed > 0) actor.stats.hits = (actor.stats.hits || 0) + 1;
    if (powGain > 0 && !pow) actor.pow = Math.min(60, (actor.pow || 0) + powGain);
    const beforeHealing = actor.hp;
    const canHeal = enemyDamage > 0 && actor.hp > 0;
    if (actor.weapon === "kitmedico" && canHeal && (actor.heals || 0) < 2) {
      actor.hp = Math.min(100, actor.hp + (specialization?.healOnHit ?? 5));
      actor.heals = (actor.heals || 0) + 1;
    }
    if (powSpec?.healOnHit && canHeal) {
      actor.hp = Math.min(100, actor.hp + powSpec.healOnHit);
    }
    healed = actor.hp - beforeHealing;
    const revised = next.terrainRevision === 2;
    const [spread, penetration] = revised ? craterMaterial[next.map] ?? [1, 1] : [1, 1];
    const radius = Math.round((skill && powerOf(actor) === "duna" ? 55 : 28) * craterScale * spread);
    const craterBase = Math.max(iy, arenaGroundAt(next, ix));
    if (obstacle !== "ceiling" && obstacle !== "island" && obstacle !== "mast" && (obstacle !== "mission-target" || craterBase - iy < damageRadius * 0.45)) next.terrain = terrain.map((height, i) => {
      if (next.map === "ponte" && height >= bridgeBottom(i)) return height;
      const offset = Math.abs(i * 4 - ix);
      if (offset >= radius) return height;
      const depth = (powSpec?.craterDepth ?? 1) * (specialization?.craterDepth ?? 1);
      const onDeck = next.map === "ponte" && i >= bridgeDeck[0] && i <= bridgeDeck[1];
      const profile = 0.5 + 0.5 * Math.cos(Math.PI * offset / radius);
      const rounded = height + Math.round((radius * 0.55 * depth * penetration + Math.max(0, craterBase - height) * 0.45) * profile);
      const legacy = craterBase + Math.round((radius - offset) * 0.55 * depth);
      const carved = Math.min(HEIGHT - 20, revised && !onDeck ? rounded : legacy);
      if (revised && next.map === "ilhas" && carved >= fixedIslandBottom[i]) return HEIGHT;
      return Math.max(height, next.map === "ponte" ? Math.min(carved, bridgeBottom(i)) : carved);
    });
    if (spec.sand && next.terrain !== terrain) {
      for (let i = 1; i < terrain.length; i++)
        next.terrain[i] = Math.max(next.terrain[i], next.terrain[i - 1] - spec.sand.rise);
      for (let i = terrain.length - 2; i >= 0; i--)
        next.terrain[i] = Math.max(next.terrain[i], next.terrain[i + 1] - spec.sand.rise);
      mapEvents.push({ kind: "sand", x: ix, y: iy });
    }
    if (next.terrainRevision === 2 && next.map === "ilhas" && next.terrain !== terrain) {
      for (const [first, last] of islandSpans(next.terrain)) {
        if (first === last) next.terrain[first] = HEIGHT;
      }
    }
    if (spec.ledge && next.terrain !== terrain && Math.abs(ix - spec.ledge.x) < spec.ledge.width / 2 && !next.mapState?.collapsed) {
      const state = next.mapState ??= {};
      state.ledgeHp = Math.max(0, (state.ledgeHp ?? spec.ledge.hp) - radius);
      if (!state.ledgeHp) {
        state.collapsed = true;
        for (let i = 0; i < next.terrain.length; i++) {
          const scale = 1 - Math.abs(i * 4 - spec.ledge.x) / (spec.ledge.width / 2);
          if (scale > 0) next.terrain[i] = Math.min(HEIGHT - 20, next.terrain[i] + Math.round(spec.ledge.drop * scale));
        }
        mapEvents.push({ kind: "ledge", x: ix, y: iy });
      }
    }
    if (spec.planks && next.terrain !== terrain && ix >= bridgeDeck[0] * 4 && ix <= bridgeDeck[1] * 4) {
      const state = next.mapState ??= {};
      const health = state.planks ??= Array(spec.planks.count).fill(spec.planks.hp);
      const span = bridgeDeck[1] - bridgeDeck[0] + 1;
      const column = Math.round(ix / 4);
      const plank = Math.min(health.length - 1, Math.floor((column - bridgeDeck[0]) * health.length / span));
      health[plank] = Math.max(0, health[plank] - Math.ceil(radius / 2));
      for (let j = 0; j < health.length; j++) {
        const first = bridgeDeck[0] + Math.ceil(j * span / health.length);
        const stop = bridgeDeck[0] + Math.ceil((j + 1) * span / health.length);
        for (let i = first; i < stop; i++) {
          if (!health[j]) next.terrain[i] = bridgeBottom(i);
          else if (terrain[i] < bridgeBottom(i) && next.terrain[i] >= bridgeBottom(i)) next.terrain[i] = bridgeBottom(i) - 1;
        }
      }
      mapEvents.push({ kind: "plank", x: ix, y: iy });
    }
  }
  let chestReward, chestGain;
  const eligibleForChest = () => actor.hp >= 20 && next.fighters.every((fighter) => fighter.hp >= 20 || group && !fighter.hp);
  if (next.chest && eligibleForChest()) {
    const { x: x2, y } = next.chest;
    const hitChest = points.some(([px, py], index) => {
      const [fromX, fromY] = points[Math.max(0, index - 1)];
      const dx = px - fromX, dy = py - fromY;
      const lengthSquared = dx * dx + dy * dy;
      const phase = lengthSquared ? clamp(((x2 - fromX) * dx + (y - fromY) * dy) / lengthSquared, 0, 1) : 0;
      return (x2 - fromX - phase * dx) ** 2 + (y - fromY - phase * dy) ** 2 < 22 ** 2;
    });
    if (hitChest) {
      chestReward = next.chest.reward;
      if (chestReward === "hp") {
        chestGain = Math.min(10, 100 - actor.hp);
        actor.hp += chestGain;
      } else if (chestReward === "pow") {
        chestGain = Math.min(30, 60 - (actor.pow || 0));
        actor.pow = (actor.pow || 0) + chestGain;
      } else if (next.chest.reward === "kit" && actor.items) actor.items.reparo = false;
      else if (next.chest.reward === "salto" && actor.items) actor.items.saltoVento = false;
      else if (next.chest.reward === "forte" && actor.items) {
        for (const modifier of SHOT_MODIFIERS) if (modifier.bonus) actor.items[modifier.id] = false;
      }
      next.chest = null;
    }
  }
  for (const target2 of targets) {
    if (target2.teammate) continue;
    if (target2.fighter.shield > 0) target2.absorbedDamage ??= 0;
    target2.fighter.shield = 0;
  }
  const falls = standing.flatMap((wasStanding, seat) => wasStanding ? [settleFighter(next, seat)].filter(Boolean) : []);
  for (const fall of falls) {
    if (!fall.voidFall || !fall.damage || fall.seat === next.turn || sameTeam(next, next.turn, fall.seat) || next.mission || groundAt(terrain, fall.fromX, next.map, next.terrainRevision) >= HEIGHT) continue;
    actor.stats.enemyFalls = (actor.stats.enemyFalls || 0) + 1;
    actor.stats.enemyFallDamage = (actor.stats.enemyFallDamage || 0) + fall.damage;
  }
  if (next.chest && !eligibleForChest()) next.chest = null;
  const [endX, endY] = impact ?? points.at(-1);
  const reference = group ? targets.filter(({ fighter, teammate }) => !teammate && (fighter.x - x) * facing > 0).sort((a, b) => Math.abs(a.fighter.x - x) - Math.abs(b.fighter.x - x))[0] : targets[0];
  const pastTarget = reference ? (endX - reference.fighter.x) * facing : 0;
  const feedback = damage > 0 ? "damage" : pastTarget < -26 ? "short" : pastTarget > 26 ? "long" : impact ? "terrain" : "miss";
  const landing = [clamp(endX, 0, WIDTH), clamp(endY, 0, HEIGHT)];
  const outSide = !impact ? endX <= 0 ? "left" : endX >= WIDTH ? "right" : null : null;
  return {
    points,
    impact,
    damage,
    rawDamage,
    seat: next.turn,
    angle,
    power,
    facing,
    wind: effectiveWind,
    turnWind: next.wind,
    feedback,
    landing,
    outSide,
    special: skill ? powerOf(actor) : pow ? "pow" : item,
    ...chestReward ? { chestReward, ...chestGain === void 0 ? {} : { chestGain } } : {},
    ...falls.length ? { falls } : {},
    ...healed ? { healed } : {},
    ...selfHit ? { selfHit } : {},
    ...mapEvents.length ? { mapEvents } : {},
    ...hadShield ? { absorbedDamage } : {},
    ...next.mission ? { missionHits, protectionDamage } : {},
    ...group ? { targets: targets.filter((target2) => target2.damage || target2.absorbedDamage !== void 0).map(({ seat, damage: damage2, rawDamage: rawDamage2, absorbedDamage: absorbedDamage2 }) => ({
      seat,
      damage: damage2,
      rawDamage: rawDamage2,
      ...absorbedDamage2 === void 0 ? {} : { absorbedDamage: absorbedDamage2 }
    })) } : {}
  };
}
function turnWind(arena) {
  if (arena.mapSeed == null) return wind();
  let value = Math.imul(arena.mapSeed ^ arena.shot + 1, 73244475);
  value = Math.imul(value ^ value >>> 16, 73244475);
  return ((value ^ value >>> 16) >>> 0) % 9 - 4;
}
function passTurn(arena, reason = "pass", nextWind = turnWind(arena)) {
  if (arena.outcome !== null) throw Error("O duelo terminou.");
  const next = structuredClone(arena);
  const actor = next.fighters[next.turn];
  actor.turns = (actor.turns || 0) + 1;
  if (usesTimeline(next)) {
    actor.delay = (actor.delay || 0) + shotDelay();
  }
  next.last = { seat: arena.turn, reason, turnWind: arena.wind };
  return finishTurn(next, nextWind);
}
function survivingWinner(arena, seats = aliveSeats(arena)) {
  if (seats.length <= 1) return seats[0] ?? "draw";
  if (arena.mode === "duplas" && seats.every((seat) => sameTeam(arena, seats[0], seat))) return seats[0];
  return null;
}
function groupOutcome(arena, seats = aliveSeats(arena)) {
  const survivor = survivingWinner(arena, seats);
  if (survivor !== null || arena.shot < turnLimit(arena)) return survivor;
  if (arena.mode === "duplas") {
    const life = teamLife(arena);
    return life[0] === life[1] ? "draw" : seats.find((seat) => teamForSeat(seat) === Number(life[1] > life[0]));
  }
  const mostLife = Math.max(...seats.map((seat) => arena.fighters[seat].hp));
  const leaders = seats.filter((seat) => arena.fighters[seat].hp === mostLife);
  return leaders.length === 1 ? leaders[0] : "draw";
}
function finishGroupTurn(arena) {
  const seats = aliveSeats(arena);
  arena.outcome = groupOutcome(arena, seats);
  if (arena.outcome === null) {
    arena.turn = usesTimeline(arena) ? timelineOrder(arena)[0].seat : seats.find((seat) => seat > arena.turn) ?? seats[0];
  }
}
function scheduleMissionStrike(arena) {
  const { mission } = arena;
  const spec = missionSpec(mission);
  const standing = aliveSeats(arena);
  if (!standing.length || !mission.hp.some(Boolean)) {
    delete mission.strike;
    return;
  }
  const wave = mission.waves ?? Math.floor(arena.shot / spec.interval);
  const seat = standing[((arena.mapSeed ?? 0) + wave) % standing.length];
  const aimed = arena.fighters[seat].x;
  if (mission.revision !== 2) {
    mission.strike = { x: aimed, radius: 43, turn: arena.shot + spec.interval };
    return;
  }
  const phase = missionPhase(mission);
  const bossIndex = spec.targets.findIndex((target2) => target2.boss);
  const isBoss = spec.targets[bossIndex].phase === phase;
  const enraged = isBoss && mission.hp[bossIndex] * 2 <= spec.targets[bossIndex].hp + (arena.fighters.length - 2) * 8;
  const turn = arena.shot + spec.interval - (enraged ? 1 : 0);
  const source = isBoss ? { source: bossIndex } : {};
  const zone = (x, radius, damage, options = {}) => ({ x, radius, damage: damage + (enraged ? 4 : 0), ...source, ...options });
  const side = wave % 2 ? -1 : 1;
  const offsetAim = (radius) => clamp(aimed + (aimed > WIDTH / 2 ? -1 : 1) * (radius - 9), radius, WIDTH - radius);
  const forecast = spec.pattern === "mare" || spec.pattern === "corrente" ? mapFeature({ ...arena, shot: turn }) : null;
  let name, zones;
  switch (spec.pattern) {
    case "salva":
      name = isBoss ? "Bombardeio em leque" : "Salva cruzada dos vigias";
      zones = isBoss ? [zone(offsetAim(23), 23, 22), zone(clamp(aimed + side * 72, 24, WIDTH - 24), 24, 20)] : [zone(clamp(aimed, 36, 254), 31, 15, { source: 0 }), zone(clamp(aimed, 386, 604), 31, 15, { source: 1 })];
      break;
    case "redemoinhos":
      name = "Redemoinhos em marcha";
      zones = [
        zone(offsetAim(25), 25, 16),
        zone(clamp(aimed + side * 73, 28, 612), 22, 14, { push: side * 15 })
      ];
      break;
    case "pulso":
      name = "Pulso das ilhas fixas";
      zones = [
        zone(aimed, 47, 18, { shelter: true }),
        ...isBoss ? [zone(clamp(WIDTH - aimed, 35, 605), 35, 16, { shelter: true })] : []
      ];
      break;
    case "barris": {
      name = "Detonação dos barris";
      const barrels = MAPS.conves.barrels;
      const preferred = wave % barrels.positions.length;
      const intact = (i) => (arena.mapState?.barrels?.[i] ?? barrels.hp) > 0;
      const available = intact(preferred) ? preferred : barrels.positions.findIndex((_, i) => intact(i));
      zones = available >= 0 ? [zone(barrels.positions[available], barrels.radius + 10, 23, { barrel: available })] : [zone(offsetAim(36), 36, 19)];
      break;
    }
    case "mare":
      name = forecast.active ? "Ressaca sobre a costa" : "Arrebentação contra o Farol";
      zones = [zone(
        forecast.active ? forecast.x : spec.protection.x,
        forecast.active ? 101 : 51,
        forecast.active ? 19 : 12,
        { protection: forecast.active ? 18 : 9 }
      )];
      break;
    case "quartzo":
      name = isBoss ? "Fratura do coração" : "Reflexo dos cristais";
      zones = isBoss ? [zone(offsetAim(34), 34, 25)] : [zone(clamp(aimed, 55, 255), 39, 17, { source: 0 }), zone(clamp(aimed, 385, 585), 39, 17, { source: 1 })];
      break;
    case "rajada": {
      name = "Corredor de rajada";
      const push = (Math.sign(arena.wind) || side) * (enraged ? 26 : 20);
      zones = [zone(offsetAim(61), 61, 14, { push })];
      break;
    }
    case "corrente":
      name = "Sucção da lagoa";
      zones = [zone(forecast.x, isBoss ? 95 : 72, 17, { pull: 22, protection: 13 })];
      break;
    case "cerco":
      name = isBoss ? "Carga no tabuleiro central" : "Cargas nos flancos";
      zones = isBoss ? [zone(320, 58, 22, { deckDamage: 8, protection: 16 })] : [
        zone(264, 45, 16, { source: 0, deckDamage: 8, protection: 8 }),
        zone(376, 45, 16, { source: 1, deckDamage: 8, protection: 8 })
      ];
      break;
    default:
      return;
  }
  mission.strike = { name, phase, turn, zones, enraged, x: zones[0].x, radius: zones[0].radius };
}
function missionOutcome(arena) {
  const { mission } = arena;
  const spec = missionSpec(mission);
  if (!aliveSeats(arena).length) return ["missionLost", "A equipe inteira foi eliminada."];
  if (spec.protection && (mission.integrity <= 0 || spec.protection.deck && arenaGroundAt(arena, spec.protection.x) >= HEIGHT))
    return ["missionLost", "A defesa do objetivo falhou."];
  const cleared = !mission.hp.some(Boolean);
  const won = spec.hold ? arena.shot >= (mission.revision === 2 ? spec.hold : mission.limit) && (mission.revision !== 2 || cleared) : cleared;
  if (won) return ["missionWon", spec.victory ?? (spec.hold ? "O centro da ponte resistiu." : "Todos os alvos da missão foram derrubados.")];
  if (arena.shot >= mission.limit) return ["missionLost", "Os turnos da missão acabaram."];
  return [null, null];
}
function nextMissionPlayer(arena) {
  const standing = aliveSeats(arena);
  arena.turn = usesTimeline(arena) ? timelineOrder(arena)[0].seat : standing.find((seat) => seat > arena.turn) ?? standing[0];
}
function strikeBridge(arena, x, damage) {
  const spec = MAPS.ponte.planks;
  const health = (arena.mapState ??= {}).planks ??= Array(spec.count).fill(spec.hp);
  const [start, end] = bridgeDeck;
  const span = end - start + 1;
  const plank = Math.floor((Math.round(x / 4) - start) * health.length / span);
  if (plank < 0 || plank >= health.length || !health[plank]) return false;
  health[plank] = Math.max(0, health[plank] - damage);
  if (health[plank]) return false;
  const first = start + Math.ceil(plank * span / health.length);
  const stop = start + Math.ceil((plank + 1) * span / health.length);
  arena.terrain = arena.terrain.map((height, i) => i >= first && i < stop ? bridgeBottom(i) : height);
  return true;
}
function finishMissionTurn(arena) {
  const { mission } = arena;
  const spec = missionSpec(mission);
  const protection = spec.protection;
  const strike = mission.strike;
  const zones = missionStrikeZones(arena, strike);
  if (!mission.hp.some(Boolean)) delete mission.strike;
  else if (mission.revision === 2 && (!strike || strike.phase !== missionPhase(mission) || !zones.length)) {
    scheduleMissionStrike(arena);
  } else if (strike && arena.shot >= strike.turn) {
    const hits = [];
    const beforeDeckStrike = zones.some((zone) => zone.deckDamage) ? arena.fighters.map((fighter) => fighterGround(arena, fighter)) : null;
    let brokePlank = false;
    for (const zone of zones) {
      if (zone.barrel !== void 0) {
        const barrels = (arena.mapState ??= {}).barrels ??= MAPS.conves.barrels.positions.map(() => MAPS.conves.barrels.hp);
        barrels[zone.barrel] = 0;
      }
      if (zone.deckDamage) brokePlank = strikeBridge(arena, zone.x, zone.deckDamage) || brokePlank;
    }
    arena.fighters.forEach((fighter, seat) => {
      if (!fighter.hp) return;
      const zone = zones.reduce((strongest, current) => Math.abs(fighter.x - current.x) <= current.radius && (!current.shelter || fighter.platform !== "island") && (!strongest || current.damage > strongest.damage) ? current : strongest, null);
      if (zone) {
        const absorbed = Math.min(fighter.shield, Math.round(zone.damage * 0.5));
        const damage = Math.min(fighter.hp, zone.damage - absorbed);
        fighter.shield = 0;
        fighter.hp -= damage;
        const before = fighter.x;
        const move = zone.push ?? (zone.pull ? clamp(zone.x - before, -zone.pull, zone.pull) : 0);
        if (move && fighter.hp) fighter.x = movementTarget({ ...arena, turn: seat }, move);
        hits.push({ seat, damage, rawDamage: zone.damage, absorbed, absorbedDamage: absorbed, moved: fighter.x !== before });
      }
      if (brokePlank && fighter.hp) {
        fighter.y = beforeDeckStrike[seat];
        const fall = settleFighter(arena, seat);
        if (fall) (arena.last.falls ??= []).push(fall);
      }
    });
    const threat = mission.revision === 2 ? zones.reduce((total, zone) => total + (zone.protection ?? 0), 0) : spec.hold ? 27 : 17;
    const protectionDamage = mission.integrity === void 0 ? 0 : Math.min(mission.integrity, threat);
    if (protectionDamage) mission.integrity -= protectionDamage;
    arena.last.missionStrike = { ...strike, zones, hits, protectionDamage, brokePlank };
    if (mission.revision === 2) mission.waves++;
    scheduleMissionStrike(arena);
  }
  if (protection?.deck && arenaGroundAt(arena, protection.x) >= HEIGHT) mission.integrity = 0;
  [arena.outcome, arena.outcomeReason] = missionOutcome(arena);
  if (arena.outcome === null) nextMissionPlayer(arena);
  else delete mission.strike;
}
function finishTurn(next, nextWind) {
  const group = Boolean(next.mission) || next.fighters.length > 2;
  const oldFeature = mapFeature(next);
  next.shot++;
  const nextFeature = mapFeature(next);
  if (oldFeature?.kind === "island") {
    for (const fighter of next.fighters) {
      if (fighter.platform === "island") fighter.x += nextFeature.x - oldFeature.x;
    }
  }
  if (next.mission) finishMissionTurn(next);
  else if (group) finishGroupTurn(next);
  else if (next.rule === "demolicao") {
    const falls = next.last?.falls ?? [];
    const out0 = falls.some((f) => f.seat === 0 && f.voidFall);
    const out1 = falls.some((f) => f.seat === 1 && f.voidFall);
    if (out0 && out1) {
      next.outcome = "draw";
      next.outcomeReason = "Os dois caíram da arena.";
    } else if ((out0 || out1) && next.fighters.some((fighter) => fighter.hp > 0)) {
      next.outcome = out0 ? 1 : 0;
      next.outcomeReason = "Queda para fora da arena.";
    }
  }
  if (!group && next.outcome === null) {
    const [first, second] = next.fighters;
    if (first.hp === 0 && second.hp === 0) {
      next.outcome = "draw";
      next.outcomeReason = "Nocaute duplo.";
    } else if (first.hp === 0 || second.hp === 0 || next.shot >= turnLimit(next)) {
      next.outcome = first.hp === second.hp ? "draw" : Number(second.hp > first.hp);
    }
  }
  const remaining = group ? next.fighters.filter((fighter) => fighter.hp > 0) : next.fighters;
  const eligibleForChest = next.outcome === null && remaining.every((fighter) => fighter.hp >= 20);
  if (!eligibleForChest) next.chest = null;
  else if (next.shot === (next.chestTurn ?? 8) && !next.chestUsed) {
    const x = WIDTH / 2;
    const y = clamp(arenaGroundAt(next, x) - 64, 94, 166);
    const reward = remaining.every((fighter) => fighter.hp <= 90) ? "hp" : "pow";
    next.chest = { x, y, reward };
    next.chestUsed = true;
  }
  if (!group && next.rule === "delay") {
    next.turn = timelineOrder(next)[0]?.seat ?? next.turn;
  } else if (!group) {
    next.turn = 1 - next.turn;
  }
  next.wind = mapWind(next.map, nextWind, next.rule, next.mapSeed == null ? 0 : next.shot, next.mapSeed);
  return next;
}
function startTurnClock(data, time, presentation = 0) {
  const finished = data.arena.outcome !== null;
  if (data.arena.mode === "duplas" && typeof data.arena.outcome === "number" && data.scoredMatchId !== data.matchId) {
    (data.teamScore ??= [0, 0])[teamForSeat(data.arena.outcome)]++;
    data.scoredMatchId = data.matchId;
  }
  delete data.chargeId;
  delete data.windJumpSeat;
  delete data.windJumpRetryUsed;
  delete data.windJumpRetryItems;
  data.unlockAt = finished ? 0 : time + presentation;
  data.deadline = finished ? 0 : data.unlockAt + turnDuration;
}
function finishesCharge(data, command) {
  return Boolean(data.chargeId) && data.chargeId === command.chargeId && (command.type === "fire" || command.type === "cancelCharge");
}
function actionDeadline(data) {
  return data.windJumpRetryUsed ? Math.min(data.deadline, data.unlockAt + turnDuration) : data.deadline;
}
function assignLobbySeats(data, seats) {
  data.powers = seats.map((seat) => data.powers?.[seat] ?? data.kits[seat] ?? null);
  data.kits = seats.map((seat) => data.kits[seat] ?? null);
  data.weapons = seats.map((seat) => data.weapons?.[seat] ?? "tijolo");
  data.specializations = seats.map((seat, i) => {
    const id = data.specializations?.[seat];
    return weaponSpecialization(data.weapons[i], id) ? id : null;
  });
  if (data.loadout) {
    data.supportItems = seats.map((seat) => data.supportItems[seat] ?? null);
    data.loadoutReady = seats.map((seat) => data.loadoutReady[seat] ?? false);
  }
}
var arcoAdapter = {
  game: "arco",
  prefix: "arco",
  maxPlayers: 4,
  pauseParticipants: activeCombatants,
  actionDeadline,
  fields: {
    kit: ["kit", "power", "weapon", "specialization", "supportItems", "confirmed"],
    start: [],
    charge: ["chargeId"],
    cancelCharge: ["chargeId"],
    fire: ["angle", "power", "move", "skill", "item", "items", "pow", "chargeId", "direction"],
    pass: [],
    rematch: []
  },
  acceptPreviousRevision(state, seat, command) {
    if (state.phase === "game" && command.revision === state.revision - 1)
      return finishesCharge(state.data, command);
    return state.phase === "lobby" && command.type === "start" && command.revision < state.revision && state.players[seat].id === state.leaderId;
  },
  create(config) {
    const kit = validKit(config?.kit) ? config.kit : "brisa";
    const coop = config?.mode === "coop";
    const requestedMap = coop ? config.mission : config?.map;
    const map = Object.hasOwn(MAPS, requestedMap) ? requestedMap : "colinas";
    const weapon = Object.hasOwn(WEAPONS, config?.weapon) ? config.weapon : "tijolo";
    const rules = coop ? ["ventoForte", "delay"] : ["demolicao", "ventoForte", "delay"];
    const allowedRule = rules.includes(config?.rule) && (config.rule !== "demolicao" || demolitionMaps.includes(map));
    const rule = allowedRule ? config.rule : "padrao";
    return {
      kits: [kit, null],
      powers: [validPower(config?.power) ? config.power : kit, null],
      weapons: [weapon, "tijolo"],
      map,
      rule,
      arena: null,
      matchId: null,
      specializations: [weaponSpecialization(weapon, config?.specialization) ? config.specialization : null, null],
      ...config?.mode === "duplas" ? { mode: "duplas", friendlyFire: config.friendlyFire === true, teamScore: [0, 0] } : {},
      ...coop ? { mode: "coop" } : {},
      ...(coop || config?.mode === "duplas") && config?.itemCombos === true ? { itemCombos: true } : {},
      ...config?.classicAim === true ? { classicAim: true } : {},
      ...config?.loadout === true ? { loadout: true, supportItems: [null, null], loadoutReady: [false, false] } : {}
    };
  },
  rematchPlayers: (state) => state.data.mode === "coop" ? state.players.filter((player) => !player.left) : state.players,
  join(state, _time, previousPlayers) {
    const seats = state.players.map((player) => previousPlayers.findIndex((previous) => previous.id === player.id));
    assignLobbySeats(state.data, seats);
  },
  onLeave(state, seat, time) {
    const { data } = state;
    const { arena } = data;
    if (state.phase === "lobby" || !arena || arena.outcome !== null) return true;
    const wasTurn = arena.turn === seat;
    if (arena.mission) {
      arena.fighters[seat].hp = 0;
      arena.fighters[seat].shield = 0;
      [arena.outcome, arena.outcomeReason] = missionOutcome(arena);
      if (arena.outcome === null && wasTurn) nextMissionPlayer(arena);
      else if (arena.outcome !== null) delete arena.mission.strike;
    } else if (arena.fighters.length === 2) arena.outcome = "abandoned";
    else {
      const fighter = arena.fighters[seat];
      fighter.hp = 0;
      fighter.shield = 0;
      if (wasTurn) finishGroupTurn(arena);
      else arena.outcome = groupOutcome(arena);
    }
    if (arena.outcome !== null || wasTurn) startTurnClock(data, time, turnPresentation);
    return true;
  },
  tick(state, time) {
    const { data } = state;
    const deadline = actionDeadline(data);
    if (state.phase !== "game" || data.arena?.outcome !== null || activeCombatants(state).some((p) => !p.online) || !Number.isFinite(time) || !deadline || time < deadline) return false;
    data.arena = passTurn(data.arena, "timeout");
    startTurnClock(data, time, turnPresentation);
    return true;
  },
  command(state, seat, command, time) {
    const { data, players } = state;
    if (command.type === "kit" && state.phase === "lobby") {
      const power = command.power ?? command.kit;
      if (!validKit(command.kit) || !validPower(power)) throw Error("Escolha um personagem e um poder disponíveis.");
      if (command.weapon != null && !Object.hasOwn(WEAPONS, command.weapon)) throw Error("Escolha uma arma disponível.");
      const previousWeapon = data.weapons?.[seat] ?? "tijolo";
      const weapon = command.weapon ?? previousWeapon;
      if (command.specialization != null && !weaponSpecialization(weapon, command.specialization))
        throw Error("Escolha uma especialização da arma equipada.");
      if (data.loadout && (typeof command.confirmed !== "boolean" || !validSupportItems(data, command.supportItems)))
        throw Error("Escolha três itens diferentes e confirme sua combinação.");
      data.powers ??= [...data.kits];
      data.kits[seat] = command.kit;
      data.powers[seat] = power;
      if (command.weapon != null) {
        data.weapons ??= ["tijolo", "tijolo"];
        data.weapons[seat] = weapon;
      }
      if (Object.hasOwn(command, "specialization") || weapon !== previousWeapon) {
        data.specializations ??= data.kits.map(() => null);
        data.specializations[seat] = command.specialization ?? null;
      }
      if (data.loadout) {
        data.supportItems[seat] = [...command.supportItems];
        data.loadoutReady[seat] = command.confirmed;
      }
      return;
    }
    if (command.type === "start" || command.type === "rematch") {
      if (command.type === "start" && (state.phase !== "lobby" || players[seat].id !== state.leaderId))
        throw Error("Somente o líder pode iniciar no lobby.");
      const seats = players.flatMap((player, i) => player.left ? [] : [i]);
      if (data.mode === "duplas" && seats.length !== 4)
        throw Error("A partida em duplas precisa de quatro jogadores.");
      if (seats.length < 2 || seats.length > 4 || seats.some((i) => !players[i].online || !validKit(data.kits[i])))
        throw Error("Aguarde pelo menos dois jogadores conectados com personagem escolhido.");
      if (data.loadout && seats.some((i) => !data.loadoutReady[i] || !validSupportItems(data, data.supportItems[i])))
        throw Error("Aguarde todos os jogadores confirmarem suas escolhas.");
      state.players = seats.map((i) => players[i]);
      assignLobbySeats(data, seats);
      const first = command.type === "rematch" ? (data.first + 1) % seats.length : crypto.getRandomValues(new Uint8Array(1))[0] % seats.length;
      data.arena = newArena(data.kits, first, void 0, data.powers, data.map, data.weapons, data.rule, void 0, data);
      if (data.loadout) data.arena.fighters.forEach((fighter, i) => {
        fighter.supportItems = [...data.supportItems[i]];
      });
      data.first = data.arena.turn;
      data.matchId = crypto.randomUUID();
      startTurnClock(data, time);
      state.phase = "game";
      return;
    }
    if (!["charge", "cancelCharge", "fire", "pass"].includes(command.type) || state.phase !== "game" || data.arena.turn !== seat || !data.arena.fighters[seat].hp || command.round !== data.matchId || activeCombatants(state).some((p) => !p.online))
      throw Error("Aguarde sua vez.");
    if (data.deadline && time < data.unlockAt) throw Error("Aguarde o início da sua vez.");
    const retry = data.windJumpRetryUsed === true;
    const chargeDeadline = retry ? actionDeadline(data) : data.unlockAt + turnDuration;
    if (retry && (!Number.isFinite(time) || time >= chargeDeadline)) throw Error("Tempo encerrado.");
    if (retry && command.type === "pass") throw Error("Só o Salto de Vento pode usar a tentativa extra.");
    if (command.type === "charge") {
      if (!data.deadline || data.chargeId || !Number.isFinite(time) || time < chargeDeadline - chargeWindow || time >= chargeDeadline || typeof command.chargeId !== "string" || !/^[a-f\d]{8}-(?:[a-f\d]{4}-){3}[a-f\d]{12}$/i.test(command.chargeId))
        throw Error("Não foi possível iniciar a carga.");
      data.chargeId = command.chargeId;
      delete data.windJumpSeat;
      data.deadline = retry ? chargeDeadline : Math.max(chargeDeadline, time + chargeDuration + chargeDeliveryMargin);
      return;
    }
    if (command.type === "cancelCharge") {
      if (!finishesCharge(data, command)) throw Error("Esta carga não está mais ativa.");
      if (time < chargeDeadline) {
        delete data.chargeId;
        data.deadline = chargeDeadline;
      } else {
        data.arena = passTurn(data.arena, "timeout");
        startTurnClock(data, time, turnPresentation);
      }
      return;
    }
    if (command.type === "fire" && (data.chargeId || command.chargeId != null) && !finishesCharge(data, command))
      throw Error("Esta carga não está mais ativa.");
    if (command.type === "pass" && data.deadline && time >= chargeDeadline) throw Error("Tempo encerrado.");
    if (retry) {
      const items = shotSupportItems(command);
      const expected = data.windJumpRetryItems ?? ["saltoVento"];
      if (!Array.isArray(items) || items.length !== expected.length || !expected.every((id) => items.includes(id)) || command.skill || command.pow) throw Error("Só o Salto de Vento pode usar a tentativa extra.");
    }
    try {
      data.arena = command.type === "fire" ? fire(data.arena, command) : passTurn(data.arena);
    } catch (error) {
      if (error.message !== WIND_JUMP_INVALID || !retry && !finishesCharge(data, command)) throw error;
      delete data.chargeId;
      data.windJumpSeat = seat;
      if (time < chargeDeadline) data.deadline = chargeDeadline;
      else {
        data.windJumpRetryUsed = true;
        data.windJumpRetryItems = shotSupportItems(command);
        data.deadline = time + chargeWindow;
        data.unlockAt = data.deadline - turnDuration;
      }
      return;
    }
    startTurnClock(data, time, turnPresentation);
  },
  over: (state) => state.data.arena?.outcome != null && state.data.arena.outcome !== "abandoned",
  round: (state) => state.data.matchId,
  view: ({ data }, seat, time) => {
    const { windJumpSeat, windJumpRetryUsed, windJumpRetryItems, ...publicData } = data;
    return structuredClone({
      ...publicData,
      powers: data.powers ?? data.kits,
      now: time,
      ...windJumpRetryUsed ? { deadline: actionDeadline(data), windJumpRetry: windJumpRetryItems ?? ["saltoVento"] } : {},
      ...windJumpSeat === seat ? { windJumpNotice: WIND_JUMP_INVALID } : {}
    });
  }
};

// supabase/functions/arco/handler.mjs
var handleArcoRequest = (request, env2) => handlePersistentRequest(request, env2, arcoAdapter, { includeServerClock: true });

// arco-entry.mjs
var keys = JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") || "{}");
var env = { url: Deno.env.get("SUPABASE_URL"), serviceKey: keys.default || Object.values(keys).find((k) => typeof k === "string" && k.startsWith("sb_secret_")) || Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") };
Deno.serve((request) => handleArcoRequest(request, env));
