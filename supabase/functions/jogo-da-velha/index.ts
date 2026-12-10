// @ts-nocheck
// Gerado por node scripts/build-classic-functions.mjs. Não editar diretamente.

// supabase/functions/_shared/heartbeat.mjs
async function handleRoomHeartbeat({ action, code, actor, game, api, reply, responseView }) {
  if (action !== "sync") return null;
  const result2 = await api("/rest/v1/rpc/prisma_heartbeat_room", { method: "POST", body: { p_code: code, p_actor: actor, p_game: game } });
  if (result2 === "touched") return responseView();
  if (result2 === "refresh") return null;
  if (result2 === "not-found") return reply({ error: "Sala não encontrada. Confira o código ou peça um novo convite." }, 404);
  if (result2 === "expired") return reply({ error: "Esta sala expirou após ficar inativa. Crie outra sala." }, 410);
  if (result2 === "forbidden") return reply({ error: "Você não participa desta partida. Entre pelo convite novamente." }, 403);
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
  } else if (action === "join" || action === "sync") metadata.away = metadata.away.filter((id2) => id2 !== actor);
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
    dispatch(id2, command, time = now) {
      if (command.type === "finish-wait") {
        const self = engine.checkpoint().players.find((player) => player.id === id2 && !player.left);
        if (!self || !metadata.active || metadata.missingIds.includes(id2) || time < metadata.since + DUEL_WAIT_MS)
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
      return engine.dispatch(id2, command, effectiveTime(time));
    },
    view(id2, time = now) {
      const view = engine.view(id2, effectiveTime(time));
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

// jogo-da-velha/game.mjs
var lines = [
  [0, 1, 2],
  [3, 4, 5],
  [6, 7, 8],
  [0, 3, 6],
  [1, 4, 7],
  [2, 5, 8],
  [0, 4, 8],
  [2, 4, 6]
];
var other = (symbol) => symbol === "X" ? "O" : "X";
var starterOf = (round) => round % 2 === 0 ? "O" : "X";
var emptyBoard = () => Array(9).fill(null);
function result(board) {
  const line = lines.find(([a, b, c]) => board[a] && board[a] === board[b] && board[a] === board[c]);
  return line ? { winner: board[line[0]], line } : board.includes(null) ? null : { winner: null, line: [] };
}
function replay(moves, first = "X") {
  if (!Array.isArray(moves) || moves.length > 9 || first !== "X" && first !== "O") return null;
  const board = emptyBoard();
  let turn = first;
  for (const index of moves) {
    if (!Number.isInteger(index) || board[index] !== null || result(board)) return null;
    board[index] = turn;
    turn = other(turn);
  }
  return { board, turn, outcome: result(board) };
}

// entre-pontos/cloud-engine.mjs
var clone = (value) => structuredClone(value);
var id = () => crypto.randomUUID();
function createDuel(game, { leader, config = {}, now = Date.now() } = {}) {
  const n = [4, 5, 7, 10].includes(Number(config.n)) ? Number(config.n) : 5;
  return restoreDuel({ game, leaderId: leader.id, players: [{ ...leader, online: true, left: false }], config: { n, turnLimit: config.turnLimit === 30 ? 30 : 0, hostSymbol: config.hostSymbol === "O" ? "O" : "X" }, phase: "lobby", round: 1, scores: [0, 0], draws: 0, ready: [], version: 1, createdAt: now, roundKey: id(), data: null, event: null });
}
function restoreDuel(saved) {
  const s = clone(saved);
  const pos = (actor) => s.players.findIndex((p) => p.id === actor);
  function reset(now) {
    s.phase = "playing";
    s.roundKey = id();
    s.ready = [];
    if (s.game === "connect-four") s.data = { roundKey: s.roundKey, b: Array.from({ length: 6 }, () => Array(7).fill(0)), cur: s.round % 2 ? 1 : 2, over: false, draw: false, winner: 0, win: null, last: null };
    else if (s.game === "jogo-da-velha") s.data = { moves: [] };
    else {
      const n = s.config.n;
      s.data = { h: Array.from({ length: n }, () => Array(n - 1).fill(0)), v: Array.from({ length: n - 1 }, () => Array(n).fill(0)), own: Array.from({ length: n - 1 }, () => Array(n - 1).fill(-1)), turn: (s.round - 1) % 2, score: [0, 0], over: false, last: null, lastBy: 0, streak: 0, best: [0, 0], moves: 0, deadline: s.config.turnLimit ? now + 3e4 : 0 };
    }
  }
  const symbol = (i) => i === 0 ? s.config.hostSymbol : s.config.hostSymbol === "X" ? "O" : "X";
  function validEdge(e) {
    const n = s.config.n;
    return e && ["h", "v"].includes(e.t) && Number.isInteger(e.r) && Number.isInteger(e.c) && e.r >= 0 && e.c >= 0 && (e.t === "h" ? e.r < n && e.c < n - 1 : e.r < n - 1 && e.c < n);
  }
  function edgeMove(e, now) {
    const d = s.data, n = s.config.n;
    if (!validEdge(e) || d[e.t][e.r][e.c]) return false;
    const who = d.turn;
    d[e.t][e.r][e.c] = who + 1;
    d.moves++;
    d.last = clone(e);
    d.lastBy = who;
    const adj = e.t === "h" ? [[e.r - 1, e.c], [e.r, e.c]] : [[e.r, e.c - 1], [e.r, e.c]];
    let got = 0;
    for (const [r, c] of adj) if (r >= 0 && r < n - 1 && c >= 0 && c < n - 1 && d.own[r][c] < 0 && d.h[r][c] && d.h[r + 1][c] && d.v[r][c] && d.v[r][c + 1]) {
      d.own[r][c] = who;
      d.score[who]++;
      got++;
    }
    if (got) {
      d.streak += got;
      d.best[who] = Math.max(d.best[who], d.streak);
    } else {
      d.streak = 0;
      d.turn = 1 - who;
    }
    d.over = d.score[0] + d.score[1] === (n - 1) ** 2;
    d.deadline = d.over || !s.config.turnLimit ? 0 : now + 3e4;
    if (d.over) {
      s.phase = "result";
      if (d.score[0] !== d.score[1]) s.scores[d.score[0] > d.score[1] ? 0 : 1]++;
      else s.draws++;
    }
    return true;
  }
  function tick(now) {
    if (s.game !== "entre-pontos" || s.phase !== "playing" || !s.data.deadline || s.data.deadline > now) return;
    const d = s.data;
    for (const t of ["h", "v"]) for (let r = 0; r < d[t].length; r++) for (let c = 0; c < d[t][r].length; c++) if (!d[t][r][c]) {
      edgeMove({ t, r, c }, now);
      s.version++;
      return;
    }
  }
  const api = {
    checkpoint: () => clone(s),
    migrateLeader(actor) {
      if (s.players.some((p) => p.id === actor && !p.left)) s.leaderId = actor;
    },
    dispatch(actor, c, now = Date.now()) {
      const ok = () => {
        s.version++;
        return { ok: true };
      }, bad = (error) => ({ ok: false, error });
      let i = pos(actor), p = s.players[i];
      if (c.type === "join") {
        if (p) {
          if (p.left) return bad("Você saiu desta sala. Peça um novo convite.");
          p.online = true;
          p.name = String(c.name || p.name).slice(0, 20);
          return ok();
        }
        if (s.players.length >= 2 || s.phase !== "lobby") return bad("Esta sala já está completa.");
        s.players.push({ id: actor, name: String(c.name || "Jogador 2").slice(0, 20), online: true, left: false });
        reset(now);
        return ok();
      }
      if (!p || p.left) return bad("Você não participa desta sala.");
      if (c.type === "presence") {
        p.online = Boolean(c.online);
        return ok();
      }
      if (c.type === "leave") {
        p.left = true;
        p.online = false;
        s.phase = "closed";
        return ok();
      }
      tick(now);
      if (c.type === "tick") return ok();
      if (c.type === "signal") {
        const packet = c.packet, allowed = packet?.type === "prisma-emoji" || /^prisma-party-(offer|accept|ack|start|go|cancel|busy|left)$/.test(packet?.type || "");
        if (!allowed || JSON.stringify(packet).length > 1800) return bad("Mensagem inválida.");
        if (packet.type === "prisma-emoji" && !["👏", "😂", "😮", "🔥", "😎", "🤔", "😅", "🤝"].includes(packet.emoji)) return bad("Reação inválida.");
        s.event = { id: id(), actor, at: now, packet: { ...clone(packet), from: p.name } };
        return ok();
      }
      if (c.type === "rematch") {
        if (s.phase !== "result" || c.roundKey !== s.roundKey) return bad("A rodada ainda não terminou.");
        if (!s.ready.includes(actor)) s.ready.push(actor);
        if (s.ready.length === 2) {
          s.round++;
          reset(now);
        }
        return ok();
      }
      if (c.type !== "move" || s.phase !== "playing" || c.roundKey !== s.roundKey) return bad("A rodada mudou. Aguarde a sincronização.");
      if (s.game === "jogo-da-velha") {
        const d2 = s.data, current = replay(d2.moves, starterOf(s.round));
        if (current.turn !== symbol(i) || current.outcome) return bad("Aguarde sua vez.");
        const next = replay([...d2.moves, c.index], starterOf(s.round));
        if (!next) return bad("Escolha uma casa livre.");
        d2.moves.push(c.index);
        if (next.outcome) {
          s.phase = "result";
          if (next.outcome.winner) s.scores[symbol(0) === next.outcome.winner ? 0 : 1]++;
          else s.draws++;
        }
        return ok();
      }
      if (s.game === "entre-pontos") {
        if (s.data.turn !== i) return bad("Aguarde sua vez.");
        return edgeMove(c.e, now) ? ok() : bad("Escolha uma linha livre.");
      }
      const d = s.data, col = c.c;
      if (d.cur !== i + 1) return bad("Aguarde sua vez.");
      if (!Number.isInteger(col) || col < 0 || col > 6) return bad("Coluna inválida.");
      let r = 5;
      while (r >= 0 && d.b[r][col]) r--;
      if (r < 0) return bad("Esta coluna está cheia.");
      d.b[r][col] = i + 1;
      d.last = [r, col];
      for (const [dr, dc] of [[0, 1], [1, 0], [1, 1], [1, -1]]) {
        const cells = [[r, col]];
        for (const sign of [-1, 1]) for (let k = 1; k < 7; k++) {
          const rr = r + dr * k * sign, cc = col + dc * k * sign;
          if (rr < 0 || rr > 5 || cc < 0 || cc > 6 || d.b[rr][cc] !== i + 1) break;
          cells.push([rr, cc]);
        }
        if (cells.length >= 4) {
          d.win = cells;
          d.winner = i + 1;
          d.over = true;
          break;
        }
      }
      if (d.over) {
        s.scores[i]++;
        s.phase = "result";
      } else if (d.b[0].every(Boolean)) {
        d.over = d.draw = true;
        s.draws++;
        s.phase = "result";
      } else d.cur = 2 - i;
      return ok();
    },
    view(actor, now = Date.now()) {
      const i = pos(actor), names = s.players.map((p) => p.name), v = { game: s.game, phase: s.phase, players: clone(s.players), leaderId: s.leaderId, slot: i, round: s.round, roundKey: s.roundKey, ready: clone(s.ready), scores: clone(s.scores), draws: s.draws, config: clone(s.config), data: clone(s.data), event: clone(s.event), now };
      if (s.game === "jogo-da-velha") v.series = { names: { [symbol(0)]: names[0], [symbol(1)]: names[1] || "Jogador 2" }, wins: { [symbol(0)]: s.scores[0], [symbol(1)]: s.scores[1] }, draws: s.draws, moves: s.data?.moves || [], round: s.round };
      return v;
    }
  };
  return api;
}

// supabase/functions/jogo-da-velha/handler.mjs
async function handleDuelRequest(request, env2) {
  const { url, serviceKey, fetch: fetcher = globalThis.fetch, now = Date.now } = env2;
  const createUno = (options) => createDuel("jogo-da-velha", options), restoreUno = restoreDuel;
  const origin = request.headers.get("origin") || "";
  const allowed = !origin || origin === "https://prisma-io.netlify.app" || /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin);
  const cors = { "Access-Control-Allow-Origin": allowed ? origin || "*" : "https://prisma-io.netlify.app", "Access-Control-Allow-Headers": "authorization,apikey,content-type,x-client-info", "Access-Control-Allow-Methods": "POST, GET, OPTIONS", "Vary": "Origin", "Cache-Control": "no-store" };
  const reply = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json; charset=utf-8" } });
  if (!allowed) return reply({ error: "Origem não autorizada." }, 403);
  if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
  if (request.method === "GET") return reply({ service: "jogo-da-velha", version: 1, configured: Boolean(url && serviceKey) });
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
    if (!["create", "join", "sync", "command", "leave", "away"].includes(input?.action) || !/^velha-[a-z0-9]{7}$/.test(input.code || "")) return reply({ error: "Confira o código da sala." }, 400);
    if (input.action !== "sync" && !validId(input.requestId)) return reply({ error: "Identificador da ação inválido." }, 400);
    const code = input.code, actor = user.id, name = String(input.name || "Jogador").trim().slice(0, 20) || "Jogador";
    const roomRoute = "/rest/v1/prisma_rooms?code=eq." + code + "&select=*";
    const responseView = async () => {
      const rows = await api("/rest/v1/prisma_room_views?room_code=eq." + code + "&user_id=eq." + actor + "&select=version,view");
      if (!rows?.[0]) throw { status: 403, message: "Sua participação nesta sala não foi encontrada." };
      return reply({ code, ...rows[0] });
    };
    const heartbeat = await handleRoomHeartbeat({ action: input.action, code, actor, game: "jogo-da-velha", api, reply, responseView });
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
      let engine = input.action === "create" ? createUno({ leader: { id: actor, name }, config: input.config, now: time }) : restoreUno(row.state);
      if (row && row.game !== "jogo-da-velha") return reply({ error: "A sala pertence a outro jogo." }, 400);
      engine = withDuelPause(engine, { restore: restoreUno, saved: row?.state?.duelPause, seen: row?.last_seen, actor, action: input.action, now: time });
      let state = engine.checkpoint(), self = state.players.find((p) => p.id === actor), seen = { ...row?.last_seen || {} };
      if (!["create", "join"].includes(input.action) && (!self || self.left)) return reply({ error: "Você não participa desta partida. Entre pelo convite novamente." }, 403);
      if (input.action === "join") {
        const result2 = engine.dispatch(actor, { type: "join", name }, time);
        if (!result2.ok) return reply({ error: result2.error }, 409);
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
      engine.dispatch(actor, { type: "tick" }, time);
      state = engine.checkpoint();
      const owner = state.players.find((p) => p.id === state.leaderId);
      if (!owner || owner.left || !owner.online) {
        const next = state.players.find((p) => p.online && !p.left);
        if (next) engine.migrateLeader(next.id, time);
      }
      if (input.action === "command") {
        const source = input.command;
        const fields = { "finish-wait": [], move: ["index", "c", "e", "roundKey"], rematch: ["roundKey"], signal: ["packet"] };
        if (!source || !Object.hasOwn(fields, source.type)) return reply({ error: "Ação não permitida." }, 400);
        const command = { type: source.type };
        for (const key of ["matchId", "roundId", "round", ...fields[source.type]]) if (Object.hasOwn(source, key)) command[key] = source[key];
        if (source.type === "configure") command.config = { mode: "online" };
        const result2 = engine.dispatch(actor, command, time);
        if (!result2.ok) return reply({ error: result2.error }, 409);
      } else if (input.action === "leave") {
        engine.dispatch(actor, { type: "leave" }, time);
        delete seen[actor];
        const old = engine.checkpoint(), leader = old.players.find((p) => p.id === old.leaderId);
        if (leader?.left) {
          const next = old.players.find((p) => p.online && !p.left);
          if (next) engine.migrateLeader(next.id, time);
        }
      }
      state = engine.checkpoint();
      const views = state.players.map((p) => ({ user_id: p.id, view: p.left ? { removed: true, players: [], phase: state.phase, version: state.version, now: time, pause: engine.view(p.id, time)?.pause } : engine.view(p.id, time) }));
      const outcome = await api("/rest/v1/rpc/prisma_commit_room", { method: "POST", body: { p_code: code, p_expected: row?.version ?? -1, p_game: "jogo-da-velha", p_actor: actor, p_state: state, p_seen: seen, p_views: views, p_request: input.action === "sync" ? null : input.requestId } });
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

// jogo-da-velha-entry.mjs
var keys = JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") || "{}");
var env = { url: Deno.env.get("SUPABASE_URL"), serviceKey: keys.default || Object.values(keys).find((k) => typeof k === "string" && k.startsWith("sb_secret_")) || Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") };
Deno.serve((request) => handleDuelRequest(request, env));
