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

// sinuca/physics.mjs
var WIDTH = 900;
var HEIGHT = 450;
var RADIUS = 11;
var POCKETS = [
  { x: 0, y: 0 },
  { x: WIDTH / 2, y: 0 },
  { x: WIDTH, y: 0 },
  { x: 0, y: HEIGHT },
  { x: WIDTH / 2, y: HEIGHT },
  { x: WIDTH, y: HEIGHT }
];
var POCKET_RADIUS = 23;
var DIAMETER = RADIUS * 2;
var REST_SPEED = 7;
var LEGACY_ROLL_DRAG = 1.08;
var FELT_DRAG = 0.74;
var MAX_SPIN = 0.8;
function validSpin(x, y) {
  return Number.isFinite(x) && Number.isFinite(y) && Math.hypot(x, y) <= MAX_SPIN + 1e-9;
}
function shotSpeed(power, opening) {
  return 75 + power * 1130 + power ** 3 * (opening ? 595 : 285);
}
function canPlace(balls, x, y, omit = 0) {
  return Number.isFinite(x) && Number.isFinite(y) && x >= RADIUS && x <= WIDTH - RADIUS && y >= RADIUS && y <= HEIGHT - RADIUS && POCKETS.every((pocket) => Math.hypot(x - pocket.x, y - pocket.y) > POCKET_RADIUS + 4) && balls.every((ball) => ball.id === omit || ball.down || Math.hypot(x - ball.x, y - ball.y) >= DIAMETER + 0.5);
}
function freePosition(balls, x, y, omit = 0) {
  if (canPlace(balls, x, y, omit)) return { x, y };
  for (let radius = 24; radius <= 240; radius += 24) {
    for (let step = 0; step < 16; step++) {
      const angle = step * Math.PI / 8;
      const next = { x: x + Math.cos(angle) * radius, y: y + Math.sin(angle) * radius };
      if (canPlace(balls, next.x, next.y, omit)) return next;
    }
  }
  return { x: WIDTH / 4, y: HEIGHT / 2 };
}
function collide(a, b) {
  const dx = b.x - a.x, dy = b.y - a.y;
  const distance = Math.hypot(dx, dy);
  if (distance >= DIAMETER) return false;
  const nx = distance ? dx / distance : 1, ny = distance ? dy / distance : 0;
  const correction = (DIAMETER - distance + 1e-3) / 2;
  a.x -= nx * correction;
  a.y -= ny * correction;
  b.x += nx * correction;
  b.y += ny * correction;
  const relative = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny;
  if (relative <= 0) return false;
  const impulse = relative * 0.985;
  a.vx -= impulse * nx;
  a.vy -= impulse * ny;
  b.vx += impulse * nx;
  b.vy += impulse * ny;
  return impulse;
}
function orderedContacts(balls) {
  const contacts = [];
  for (let i = 0; i < balls.length - 1; i++) {
    const a = balls[i];
    if (a.down) continue;
    for (let j = i + 1; j < balls.length; j++) {
      const b = balls[j];
      if (b.down) continue;
      const dx = b.x - a.x, dy = b.y - a.y;
      const squared = dx * dx + dy * dy;
      if (squared >= DIAMETER ** 2) continue;
      const distance = Math.sqrt(squared);
      const closing = distance ? ((a.vx - b.vx) * dx + (a.vy - b.vy) * dy) / distance : 0;
      const age = closing > 0 ? (DIAMETER - distance) / closing : -Infinity;
      contacts.push({ a, b, age });
    }
  }
  return contacts.sort((a, b) => a.age === b.age ? 0 : b.age - a.age);
}
function cushion(ball, spin) {
  let hit = false;
  if (ball.x < RADIUS || ball.x > WIDTH - RADIUS) {
    ball.x = Math.max(RADIUS, Math.min(WIDTH - RADIUS, ball.x));
    const normal = ball.x === RADIUS ? -1 : 1;
    if (spin) railSpin(ball, spin, 0, normal, Math.abs(ball.vx));
    ball.vx = -normal * Math.abs(ball.vx) * 0.79;
    hit = true;
  }
  if (ball.y < RADIUS || ball.y > HEIGHT - RADIUS) {
    ball.y = Math.max(RADIUS, Math.min(HEIGHT - RADIUS, ball.y));
    const normal = ball.y === RADIUS ? -1 : 1;
    if (spin) railSpin(ball, spin, -normal, 0, Math.abs(ball.vy));
    ball.vy = -normal * Math.abs(ball.vy) * 0.79;
    hit = true;
  }
  return hit;
}
function railSpin(ball, spin, tx, ty, normalSpeed) {
  const slip = ball.vx * tx + ball.vy * ty + spin.side;
  const limit = normalSpeed * 0.22;
  const change = Math.max(-limit, Math.min(limit, -slip / 3.5));
  ball.vx += change * tx;
  ball.vy += change * ty;
  spin.side += change * 2.5;
}
function clothSpin(ball, spin, step, friction) {
  if (spin.vertical) {
    const dx = ball.vx - spin.rollX, dy = ball.vy - spin.rollY;
    const slip = Math.hypot(dx, dy);
    if (slip > 0) {
      const fraction = Math.min(1 / 3.5, 420 * step / slip);
      ball.vx -= dx * fraction;
      ball.vy -= dy * fraction;
      spin.rollX += dx * fraction * 2.5;
      spin.rollY += dy * fraction * 2.5;
    }
    spin.rollX *= friction;
    spin.rollY *= friction;
  }
  spin.side *= Math.exp(-0.85 * step);
}
function simulate(source, angle, power, record = false, launchSpeed, spinX = 0, spinY = 0, rollDrag) {
  const balls = source.map((ball) => ({ ...ball, vx: 0, vy: 0 }));
  const sunk = [];
  const frames = [];
  const events = [];
  const snapshot = () => balls.map(({ vx, vy, ...ball }) => ball);
  const stepsPerFrame = launchSpeed === void 0 ? 3 : 5;
  const ticksPerSecond = stepsPerFrame * 50;
  const step = 1 / ticksPerSecond;
  const friction = Math.exp(-(rollDrag ?? LEGACY_ROLL_DRAG) * step);
  const speed = launchSpeed ?? 75 + power * 1130;
  balls[0].vx = Math.cos(angle) * speed;
  balls[0].vy = Math.sin(angle) * speed;
  const spin = validSpin(spinX, spinY) && (spinX || spinY) ? {
    vertical: spinY !== 0,
    rollX: balls[0].vx * spinY * 2,
    rollY: balls[0].vy * spinY * 2,
    side: -speed * spinX * 2
  } : null;
  let first = null, rail = false;
  function resolve(a, b) {
    const impact = collide(a, b);
    if (!impact) return;
    if (a.id === 0 && first === null) first = b.id;
    if (record) events.push({
      type: "ball",
      frame: frames.length,
      x: (a.x + b.x) / 2,
      y: (a.y + b.y) / 2,
      strength: Math.min(1, impact / 840)
    });
  }
  if (record) frames.push(snapshot());
  const maxTicks = (rollDrag === void 0 ? 7 : 10) * ticksPerSecond;
  for (let tick = 0; tick < maxTicks; tick++) {
    for (const ball of balls) {
      if (ball.down) continue;
      ball.x += ball.vx * step;
      ball.y += ball.vy * step;
      const pocket = POCKETS.find((pocket2) => Math.hypot(ball.x - pocket2.x, ball.y - pocket2.y) < POCKET_RADIUS);
      if (pocket) {
        if (record) events.push({
          type: "pocket",
          frame: frames.length,
          id: ball.id,
          x: pocket.x,
          y: pocket.y,
          fromX: ball.x,
          fromY: ball.y,
          strength: 1
        });
        ball.down = true;
        ball.vx = ball.vy = 0;
        sunk.push(ball.id);
      } else if (cushion(ball, ball.id === 0 && spin?.side ? spin : null)) {
        if (first !== null) rail = true;
        if (record) events.push({
          type: "rail",
          frame: frames.length,
          id: ball.id,
          x: ball.x,
          y: ball.y,
          strength: Math.min(1, Math.hypot(ball.vx, ball.vy) / 640)
        });
      }
    }
    if (launchSpeed === void 0) {
      for (let i = 0; i < balls.length - 1; i++) {
        if (balls[i].down) continue;
        for (let j = i + 1; j < balls.length; j++) {
          if (!balls[j].down) resolve(balls[i], balls[j]);
        }
      }
    } else {
      for (const { a, b } of orderedContacts(balls)) resolve(a, b);
    }
    let moving = false;
    for (const ball of balls) {
      if (ball.down) continue;
      const cueSpin = ball.id === 0 ? spin : null;
      if (cueSpin) clothSpin(ball, cueSpin, step, friction);
      ball.vx *= friction;
      ball.vy *= friction;
      const sliding = cueSpin?.vertical && Math.hypot(cueSpin.rollX - ball.vx, cueSpin.rollY - ball.vy) > REST_SPEED * 3.5;
      if (!sliding && ball.vx ** 2 + ball.vy ** 2 < REST_SPEED ** 2) ball.vx = ball.vy = 0;
      else moving = true;
    }
    if (record && (tick + 1) % stepsPerFrame === 0) frames.push(snapshot());
    if (!moving) break;
  }
  const result = snapshot();
  if (record) frames.push(result);
  return { balls: result, first, sunk, rail, frames, events };
}

// sinuca/table-themes.mjs
var TABLE_THEMES = {
  jacaranda: { name: "Jacarandá", felt: "#2d604b", rail: "#50271a", trim: "#bd8544" },
  mare: { name: "Maré", felt: "#256274", rail: "#172641", trim: "#9dbbc2" },
  vinho: { name: "Vinho", felt: "#663d52", rail: "#431e27", trim: "#c38f67" },
  onix: { name: "Ônix", felt: "#435365", rail: "#24272b", trim: "#b5774c" },
  "the-rock": { name: "The Rock", felt: "#494844", rail: "#252323", trim: "#ad8c63" }
};
var themeIds = Object.keys(TABLE_THEMES);
var DEFAULT_TABLE_THEME = themeIds[0];
function resolveTableTheme(choice, random) {
  if (choice === "random") return themeIds[Math.floor(random() * themeIds.length)];
  if (typeof choice === "string" && Object.hasOwn(TABLE_THEMES, choice)) return choice;
  throw new RangeError("Escolha uma das mesas da Sinuca.");
}

// sinuca/game.mjs
var THREE_GROUPS = [[1, 2, 3, 4], [5, 6, 7, 9], [10, 11, 12, 13]];
var RACK = [1, 9, 2, 10, 8, 3, 4, 11, 5, 12, 6, 13, 14, 7, 15];
var RACK_SPACING = 2 * RADIUS + 0.025;
function ballGroup(id, count) {
  if (id === 0 || id === 8) return null;
  if (count === 3) return THREE_GROUPS.findIndex((group) => group.includes(id));
  return id < 8 ? 0 : 1;
}
var teamFor = (seat, count) => count === 4 ? seat % 2 : seat;
function pocketedBalls(game) {
  if (game.pocketed) return game.pocketed;
  const latest = game.lastShot?.sunk ?? [];
  const down = game.balls.filter((ball) => ball.down && ball.id !== 0).map((ball) => ball.id);
  return [...down.filter((id) => !latest.includes(id)), ...latest.filter((id) => down.includes(id))];
}
function createGame(count, { tableChoice = "random", random = Math.random } = {}) {
  if (![2, 3, 4].includes(count)) throw new RangeError("Escolha de 2 a 4 jogadores.");
  const rack = count === 3 ? RACK.filter((id) => id < 14) : RACK;
  const balls = [{ id: 0, x: WIDTH / 4, y: HEIGHT / 2, down: false }];
  let index = 0;
  for (let row = 0; index < rack.length; row++) {
    for (let col = 0; col <= row && index < rack.length; col++) {
      balls.push({
        id: rack[index++],
        x: 620 + row * RACK_SPACING * Math.sqrt(3) / 2,
        y: HEIGHT / 2 + (col - row / 2) * RACK_SPACING,
        down: false
      });
    }
  }
  return {
    count,
    balls,
    pocketed: [],
    tableTheme: resolveTableTheme(tableChoice, random),
    turn: 0,
    phase: "aim",
    groups: count === 3 ? [0, 1, 2] : [null, null],
    nextSeats: count === 3 ? [0, 1, 2] : [0, 1],
    winner: null,
    shot: 0,
    lastShot: null
  };
}
function canHit(game, id) {
  if (id === null || id === 0) return false;
  const assigned = game.groups[teamFor(game.turn, game.count)];
  if (id === 8) return assigned !== null && !game.balls.some((ball) => !ball.down && ballGroup(ball.id, game.count) === assigned);
  return assigned === null || ballGroup(id, game.count) === assigned;
}
function placeCue(game, x, y) {
  if (game.phase !== "place" || !canPlace(game.balls, x, y)) return null;
  const balls = game.balls.slice();
  balls[0] = { id: 0, x, y, down: false };
  return { ...game, balls, phase: "aim" };
}
function shoot(game, angle, power, spinX = 0, spinY = 0) {
  if (game.phase !== "aim" || !Number.isFinite(angle) || Math.abs(angle) > Math.PI || !Number.isFinite(power) || power < 0.08 || power > 1 || !validSpin(spinX, spinY)) return null;
  const { count, turn } = game;
  const team = teamFor(turn, count);
  const speed = shotSpeed(power, game.shot === 0);
  const { balls, first, sunk, rail } = simulate(game.balls, angle, power, false, speed, spinX, spinY, FELT_DRAG);
  const scratch = sunk.includes(0);
  const foul = scratch ? "scratch" : !canHit(game, first) ? "contact" : !rail && !sunk.length ? "cushion" : null;
  const black = sunk.includes(8);
  const legalBlack = black && !foul && canHit(game, 8);
  const winner = legalBlack ? team : black && count !== 3 ? 1 - team : null;
  const foulReason = black && !legalBlack ? "eight" : foul;
  if (black && count === 3 && !legalBlack) {
    const spot = freePosition(balls, 620, HEIGHT / 2, 8);
    Object.assign(balls.find((ball) => ball.id === 8), spot, { down: false });
  }
  const groups = game.groups.slice();
  const scored = sunk.map((id) => ballGroup(id, count)).filter((group) => group !== null);
  if (groups[team] === null && !foulReason && scored.length) {
    groups[team] = scored[0];
    groups[1 - team] = 1 - scored[0];
  }
  const continues = !foulReason && scored.includes(groups[team]);
  const nextSeats = game.nextSeats.slice();
  if (count === 4) nextSeats[team] = (turn + 2) % 4;
  const nextTeam = continues ? team : (team + 1) % groups.length;
  if (winner === null && foulReason) balls[0].down = true;
  const pocketed = [...pocketedBalls(game), ...sunk.filter((id) => id !== 0 && (id !== 8 || count !== 3 || legalBlack))];
  return {
    ...game,
    balls,
    pocketed,
    groups,
    nextSeats,
    winner,
    shot: game.shot + 1,
    turn: winner === null ? nextSeats[nextTeam] : turn,
    phase: winner !== null ? "finished" : foulReason ? "place" : "aim",
    lastShot: { angle, power, speed, spinX, spinY, rollDrag: FELT_DRAG, from: game.balls, sunk, foul: foulReason, continues, seat: turn }
  };
}

// sinuca/cloud-game.mjs
var participants = (state) => state.players.filter((player) => !player.left);
var sinucaAdapter = {
  game: "sinuca",
  prefix: "sinuca",
  maxPlayers: 4,
  capacity: (state) => state.data.capacity,
  fields: { start: ["tableTheme"], rematch: [], place: ["x", "y"], shoot: ["angle", "power", "spinX", "spinY"] },
  create: (config) => ({
    capacity: [2, 3, 4].includes(config?.capacity) ? config.capacity : 4,
    match: null,
    matchId: null,
    outcome: null
  }),
  join() {
  },
  onLeave(state) {
    if (state.phase !== "game") return false;
    state.data.outcome = "abandoned";
    state.phase = participants(state).length ? "result" : "closed";
    return true;
  },
  command(state, seat, command) {
    const { data } = state;
    if (command.type === "start" || command.type === "rematch") {
      const players = participants(state);
      if (command.type === "start" && (state.phase !== "lobby" || state.players[seat].id !== state.leaderId))
        throw Error("Somente o líder pode começar a partida.");
      if (command.type === "rematch" && (state.phase !== "result" || command.round !== data.matchId))
        throw Error("Confira a rodada antes de começar a revanche.");
      if (players.length < 2 || players.some((player) => !player.online))
        throw Error("Reúna a turma e aguarde todos se conectarem.");
      const tableChoice = (command.type === "start" ? command.tableTheme : data.tableChoice) ?? "random";
      const match = createGame(players.length, { tableChoice });
      state.players = players;
      state.phase = "game";
      data.match = match;
      data.tableChoice = tableChoice;
      data.matchId = crypto.randomUUID();
      data.outcome = null;
      return;
    }
    if (state.phase !== "game" || command.round !== data.matchId) throw Error("Esta rodada não aceita tacadas.");
    if (state.players.some((player) => player.left || !player.online)) throw Error("Aguarde todos se reconectarem.");
    if (data.match.turn !== seat) throw Error("Aguarde sua vez.");
    const next = command.type === "place" ? placeCue(data.match, command.x, command.y) : command.type === "shoot" ? shoot(data.match, command.angle, command.power, command.spinX, command.spinY) : null;
    if (!next) throw Error("Ação inválida para a situação da mesa.");
    data.match = next;
    if (next.phase === "finished") {
      state.phase = "result";
      data.outcome = "win";
    }
  },
  over: (state) => state.phase === "result",
  round: (state) => state.data.matchId,
  rematchPlayers: participants,
  view: ({ data }) => ({ ...data, spinSupported: true })
};

// supabase/functions/sinuca/handler.mjs
var handleSinucaRequest = (request, env2) => handlePersistentRequest(request, env2, sinucaAdapter);

// sinuca-entry.mjs
var keys = JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") || "{}");
var env = { url: Deno.env.get("SUPABASE_URL"), serviceKey: keys.default || Object.values(keys).find((k) => typeof k === "string" && k.startsWith("sb_secret_")) || Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") };
Deno.serve((request) => handleSinucaRequest(request, env));
