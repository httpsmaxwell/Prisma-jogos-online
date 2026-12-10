// @ts-nocheck
// Gerado por node scripts/build-uno-function.mjs.

// uno/game.mjs
var copy = (v) => structuredClone(v);
var uid = () => crypto.randomUUID();
var COLORS = ["red", "yellow", "green", "blue"];
var clean = (v) => String(v || "Jogador").trim().slice(0, 20) || "Jogador";
function deck() {
  let out = [];
  for (const color of COLORS) {
    for (let n = 0; n <= 9; n++) for (let i = 0; i < (n ? 2 : 1); i++) out.push({ id: uid(), color, value: String(n) });
    for (const value of ["skip", "reverse", "draw2"]) for (let i = 0; i < 2; i++) out.push({ id: uid(), color, value });
  }
  for (const value of ["wild", "draw4"]) for (let i = 0; i < 4; i++) out.push({ id: uid(), color: "wild", value });
  return out;
}
function shuffle(list, random) {
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list;
}
function createUno({ leader, random = Math.random } = {}) {
  if (!leader?.id) throw Error("Jogador inválido.");
  return build({ schema: 1, game: "uno", version: 0, matchId: uid(), roundId: uid(), round: 1, phase: "lobby", leaderId: leader.id, config: { mode: "online" }, players: [{ id: leader.id, name: clean(leader.name), online: true }], hands: {}, deck: [], discard: [], color: "red", direction: 1, turnId: null, pending: 0, pendingType: null, drawn: null, unoId: null, winnerId: null, rematchVotes: [], message: "" }, random);
}
function restoreUno(saved, { leaderId, random = Math.random } = {}) {
  if (saved?.game !== "uno" || saved.schema !== 1 || !Array.isArray(saved.players) || !saved.players.length) throw Error("Sala inválida.");
  if (!["lobby", "playing", "finished"].includes(saved.phase) || !Number.isSafeInteger(saved.version) || !saved.matchId || !saved.roundId || saved.players.some((p) => typeof p.id !== "string" || !p.id || typeof p.name !== "string") || new Set(saved.players.map((p) => p.id)).size !== saved.players.length || !saved.players.some((p) => p.id === (leaderId || saved.leaderId))) throw Error("Estado de recuperação inválido.");
  if (!saved.redacted) {
    const cardOK = (c) => c && typeof c.id === "string" && (COLORS.includes(c.color) && /^(?:[0-9]|skip|reverse|draw2)$/.test(c.value) || c.color === "wild" && ["wild", "draw4"].includes(c.value));
    if (!saved.hands || !Array.isArray(saved.deck) || !Array.isArray(saved.discard) || Object.values(saved.hands).some((h) => !Array.isArray(h))) throw Error("Cartas de recuperação inválidas.");
    const cards = [...Object.values(saved.hands).flat(), ...saved.deck, ...saved.discard];
    if (cards.length > 108 || !cards.every(cardOK) || new Set(cards.map((c) => c.id)).size !== cards.length || saved.phase !== "lobby" && (!saved.discard.length || !COLORS.includes(saved.color))) throw Error("Cartas de recuperação inválidas.");
  }
  const s = copy(saved);
  if (s.redacted) {
    for (const p of s.players) p.ready = false;
    s.phase = "lobby";
    s.hands = {};
    s.deck = [];
    s.discard = [];
    s.turnId = null;
    s.pending = 0;
    s.pendingType = null;
    s.drawn = null;
    s.unoId = null;
    s.winnerId = null;
    s.rematchVotes = [];
    s.message = "O líder mudou. A turma pode iniciar uma nova partida.";
    s.roundId = uid();
    s.version++;
    delete s.redacted;
  }
  if (leaderId) s.leaderId = leaderId;
  return build(s, random);
}
function build(s, random) {
  for (const p of s.players) p.ready = p.ready === true && p.online === true && !p.left;
  let logAction = null;
  const player = (id) => s.players.find((p) => p.id === id), active = () => s.players.filter((p) => !p.left);
  function bump() {
    s.version++;
    if (!logAction || !["start", "play", "draw", "pass", "uno", "catch", "leave", "remove", "rematch"].includes(logAction.type) || logAction.type === "rematch" && s.phase !== "playing") return;
    if (s.historyMatch !== s.matchId) {
      s.history = [];
      s.historyMatch = s.matchId;
    }
    const { type: commandType, id, at } = logAction, type = commandType === "rematch" ? "start" : commandType, actor = player(id), top = s.discard.at(-1);
    let text = s.message;
    if (type === "play" && top) text = (actor?.name || "Jogador") + " jogou " + ({ skip: "bloquear", reverse: "inverter", draw2: "+2", draw4: "+4", wild: "coringa" }[top.value] || top.value) + " · " + ({ red: "vermelho", yellow: "amarelo", green: "verde", blue: "azul" }[s.color] || "") + (s.phase === "finished" ? " e venceu!" : "");
    if (type === "pass") text = (actor?.name || "Jogador") + " passou a vez.";
    const event = { seq: s.version, type, actorId: id, text, at };
    if (type === "catch") event.targetId = logAction.targetId;
    if (type === "play" && top) event.card = copy(top);
    (s.history ??= []).push(event);
  }
  function advance(steps = 1) {
    const list = active();
    let i = list.findIndex((p) => p.id === s.turnId);
    s.turnId = list[((i + steps * s.direction) % list.length + list.length) % list.length]?.id || null;
  }
  function take(id, n) {
    let count = 0;
    for (let i = 0; i < n; i++) {
      if (!s.deck.length) {
        const top = s.discard.pop();
        s.deck = shuffle(s.discard, random);
        s.discard = [top];
      }
      if (!s.deck.length) break;
      (s.hands[id] ??= []).push(s.deck.pop());
      count++;
    }
    return count;
  }
  function start() {
    s.matchId = uid();
    s.history = [];
    s.historyMatch = s.matchId;
    s.roundId = uid();
    s.phase = "playing";
    s.deck = shuffle(deck(), random);
    s.discard = [];
    s.hands = {};
    s.direction = 1;
    s.pending = 0;
    s.pendingType = null;
    s.drawn = null;
    s.unoId = null;
    s.winnerId = null;
    s.rematchVotes = [];
    for (const p of active()) take(p.id, 7);
    let i = s.deck.findIndex((c) => /^\d$/.test(c.value));
    s.discard = [s.deck.splice(i, 1)[0]];
    s.color = s.discard[0].color;
    const list = active(), previous = list.findIndex((p) => p.id === s.starterId);
    s.starterId = list[(previous + 1) % list.length].id;
    s.turnId = s.starterId;
    s.finishReason = null;
    s.emptyPasses = 0;
    s.message = "A partida começou.";
  }
  function playable(card) {
    if (s.pending) return card.value === "draw4" || s.pendingType === "draw2" && card.value === "draw2";
    const top = s.discard.at(-1);
    return card.color === "wild" || card.color === s.color || card.value === top?.value;
  }
  function dispatch(id, cmd, now = Date.now()) {
    logAction = cmd ? { id, type: cmd.type, at: now, targetId: cmd.type === "catch" ? s.unoId : null } : null;
    const bad = (error) => ({ ok: false, error, changed: false });
    if (!cmd || typeof cmd.type !== "string") return bad("Ação inválida.");
    let p = player(id);
    if (cmd.type === "join") {
      if (p) {
        if (p.left && s.phase !== "lobby") return bad("Você saiu desta partida. Aguarde uma nova sala.");
        p.online = true;
        p.offlineSince = null;
        p.left = false;
        if (s.phase === "lobby") p.ready = false;
        bump();
        return { ok: true, changed: true };
      }
      if (s.phase !== "lobby" || active().length >= 6) return bad("A sala está cheia ou a partida já começou.");
      s.players.push({ id, name: clean(cmd.name), online: true, ready: false });
      bump();
      return { ok: true, changed: true };
    }
    if (!p) return bad("Jogador não encontrado.");
    if (cmd.type === "ready") {
      if (s.phase !== "lobby" || s.config.mode !== "online" || !p.online || p.left || typeof cmd.ready !== "boolean") return bad("Confirme sua prontidão na sala antes de iniciar.");
      if (p.ready !== cmd.ready) {
        p.ready = cmd.ready;
        bump();
      }
      return { ok: true, changed: true };
    }
    if (cmd.type === "presence") {
      if (!cmd.online) p.ready = false;
      if (p.online !== !!cmd.online) {
        p.online = !!cmd.online;
        p.offlineSince = p.online ? null : now;
        bump();
      }
      return { ok: true, changed: true };
    }
    if (cmd.type === "leave" || cmd.type === "remove") {
      if (cmd.type === "remove") {
        if (id !== s.leaderId) return bad("Só o líder pode encerrar a participação de um ausente.");
        const target = player(cmd.playerId);
        if (!target || target.id === id || target.online || target.left) return bad("O jogador não está ausente.");
        if (s.phase !== "lobby" && (!Number.isFinite(target.offlineSince) || now - target.offlineSince < 3e4)) return bad("Aguarde 30 segundos para permitir a reconexão.");
        p = target;
      }
      if (s.phase === "playing" && s.turnId === p.id) {
        s.drawn = null;
        advance();
      }
      if (s.unoId === p.id) s.unoId = null;
      p.online = false;
      p.left = true;
      p.ready = false;
      if (s.hands[p.id]?.length) {
        s.deck.push(...s.hands[p.id]);
        s.hands[p.id] = [];
        shuffle(s.deck, random);
      }
      s.message = p.name + " saiu da partida.";
      if (s.phase === "playing" && active().length < 2) {
        s.phase = "finished";
        s.winnerId = active()[0]?.id || null;
        s.finishReason = "departure";
        s.message = "A partida terminou após a saída de um jogador.";
      }
      if (s.phase === "finished" && active().length >= 2 && active().every((p2) => p2.online && s.rematchVotes.includes(p2.id))) start();
      bump();
      return { ok: true, changed: true };
    }
    if (cmd.type === "configure") {
      if (id !== s.leaderId || s.phase !== "lobby") return bad("Só o líder configura a sala.");
      const config = { mode: cmd.config?.mode === "computer" ? "computer" : "online" };
      if (config.mode !== s.config.mode) for (const p2 of s.players) p2.ready = false;
      s.config = config;
      bump();
      return { ok: true, changed: true };
    }
    if (cmd.type === "start") {
      if (id !== s.leaderId || s.phase !== "lobby" || active().length < 2 || active().some((p2) => !p2.online)) return bad("Todos os participantes precisam estar conectados. Aguarde ou encerre a participação dos ausentes.");
      if (s.config.mode === "online" && active().some((p2) => !p2.ready)) return bad("Aguarde todos confirmarem Estou pronto.");
      start();
      bump();
      return { ok: true, changed: true };
    }
    if (cmd.type === "rematch") {
      if (s.phase !== "finished" || p.left || !p.online) return bad("A revanche não está disponível.");
      if (!s.rematchVotes.includes(id)) s.rematchVotes.push(id);
      if (active().length >= 2 && active().every((p2) => p2.online && s.rematchVotes.includes(p2.id))) start();
      bump();
      return { ok: true, changed: true };
    }
    if (s.phase !== "playing" || !p.online || p.left) return bad("A partida não está disponível.");
    if (cmd.matchId !== s.matchId || cmd.roundId !== s.roundId) return bad("A jogada pertence a outra partida.");
    if (cmd.type === "uno") {
      if (s.hands[id]?.length !== 1) return bad("Você precisa estar com uma carta.");
      if (s.unoId === id) s.unoId = null;
      s.message = p.name + " chamou UNO!";
      bump();
      return { ok: true, changed: true };
    }
    if (cmd.type === "catch") {
      if (!s.unoId || s.unoId === id) return bad("Não há outro jogador para denunciar.");
      take(s.unoId, 2);
      s.message = player(s.unoId).name + " esqueceu de chamar UNO e comprou duas cartas.";
      s.unoId = null;
      bump();
      return { ok: true, changed: true };
    }
    if (s.turnId !== id) return bad("Espere sua vez.");
    if (active().some((p2) => !p2.online)) return bad("Aguardando um jogador reconectar.");
    if (cmd.type === "draw") {
      if (s.drawn) return bad("Você já comprou. Jogue a carta comprada ou passe.");
      s.unoId = null;
      const n = s.pending || 1, bought = take(id, n);
      s.emptyPasses = bought ? 0 : (s.emptyPasses || 0) + 1;
      if (s.emptyPasses >= active().length) {
        s.phase = "finished";
        s.winnerId = null;
        s.finishReason = "empty-deck";
        s.message = "Empate: o monte acabou e ninguém pode jogar.";
        bump();
        return { ok: true, changed: true };
      }
      if (s.pending) {
        s.pending = 0;
        s.pendingType = null;
        advance();
        s.message = p.name + " comprou " + bought + " carta(s) e perdeu a vez.";
      } else {
        s.drawn = bought ? s.hands[id].at(-1)?.id : null;
        s.message = bought ? p.name + " comprou uma carta." : "O monte está vazio. A vez passou.";
        if (!s.drawn || !playable(s.hands[id].at(-1))) {
          s.drawn = null;
          advance();
        }
      }
      bump();
      return { ok: true, changed: true };
    }
    if (cmd.type === "pass") {
      if (!s.drawn) return bad("Compre antes de passar.");
      s.drawn = null;
      s.unoId = null;
      advance();
      bump();
      return { ok: true, changed: true };
    }
    if (cmd.type !== "play") return bad("Ação desconhecida.");
    const hand = s.hands[id], i = hand.findIndex((c) => c.id === cmd.cardId), card = hand[i];
    if (!card || !playable(card) || s.drawn && s.drawn !== card.id) return bad("Essa carta não pode ser jogada agora.");
    if (card.color === "wild" && !COLORS.includes(cmd.color)) return bad("Escolha a próxima cor.");
    s.unoId = null;
    s.emptyPasses = 0;
    hand.splice(i, 1);
    s.discard.push(card);
    s.color = card.color === "wild" ? cmd.color : card.color;
    s.drawn = null;
    if (card.value === "draw2" || card.value === "draw4") {
      s.pending += card.value === "draw2" ? 2 : 4;
      s.pendingType = card.value;
    }
    if (card.value === "reverse") s.direction *= -1;
    s.message = p.name + " jogou " + ({ skip: "bloquear", reverse: "inverter", draw2: "+2", draw4: "+4", wild: "coringa" }[card.value] || card.value) + ".";
    if (!hand.length) {
      s.phase = "finished";
      s.finishReason = "cards";
      s.winnerId = id;
      s.message = p.name + " venceu!";
    } else {
      if (hand.length === 1) {
        if (cmd.uno) s.message += " UNO!";
        else s.unoId = id;
      }
      advance(card.value === "skip" || card.value === "reverse" && active().length === 2 ? 2 : 1);
    }
    bump();
    return { ok: true, changed: true };
  }
  function view(id, now = Date.now()) {
    const hand = copy(s.hands[id] || []), v = { ...copy(s), now, hand, top: copy(s.discard.at(-1) || null), deckCount: s.deck.length, players: active().map((p) => ({ ...copy(p), count: s.hands[p.id]?.length || 0 })), playableIds: hand.filter((c) => playable(c) && (!s.drawn || s.drawn === c.id)).map((c) => c.id) };
    delete v.hands;
    delete v.deck;
    delete v.discard;
    return v;
  }
  return { dispatch, view, tick: () => false, checkpoint: () => copy(s), recoveryCheckpoint: () => {
    const out = copy(s);
    delete out.hands;
    delete out.deck;
    delete out.discard;
    out.redacted = true;
    return out;
  }, migrateLeader(id) {
    s.leaderId = id;
    bump();
  } };
}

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

// supabase/functions/uno/handler.mjs
async function handleUnoRequest(request, env) {
  const { url, serviceKey, createUno: createUno2, restoreUno: restoreUno2, fetch: fetcher = globalThis.fetch, now = Date.now } = env;
  const origin = request.headers.get("origin") || "";
  const allowed = !origin || origin === "https://prisma-io.netlify.app" || /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin);
  const cors = { "Access-Control-Allow-Origin": allowed ? origin || "*" : "https://prisma-io.netlify.app", "Access-Control-Allow-Headers": "authorization,apikey,content-type,x-client-info", "Access-Control-Allow-Methods": "POST, GET, OPTIONS", "Vary": "Origin", "Cache-Control": "no-store" };
  const reply = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json; charset=utf-8" } });
  if (!allowed) return reply({ error: "Origem não autorizada." }, 403);
  if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
  if (request.method === "GET") return reply({ service: "uno", version: 1, configured: Boolean(url && serviceKey) });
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
    if (!["create", "join", "sync", "command", "leave", "away"].includes(input?.action) || !/^uno-[a-z0-9]{7}$/.test(input.code || "")) return reply({ error: "Confira o código da sala." }, 400);
    if (input.action !== "sync" && !validId(input.requestId)) return reply({ error: "Identificador da ação inválido." }, 400);
    const code = input.code, actor = user.id, name = String(input.name || "Jogador").trim().slice(0, 20) || "Jogador";
    const roomRoute = "/rest/v1/prisma_rooms?code=eq." + code + "&select=*";
    const responseView = async () => {
      const rows = await api("/rest/v1/prisma_room_views?room_code=eq." + code + "&user_id=eq." + actor + "&select=version,view");
      if (!rows?.[0]) throw { status: 403, message: "Sua participação nesta sala não foi encontrada." };
      return reply({ code, ...rows[0] });
    };
    const heartbeat = input.resetReady === true ? null : await handleRoomHeartbeat({ action: input.action, code, actor, game: "uno", api, reply, responseView });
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
      let engine = input.action === "create" ? createUno2({ leader: { id: actor, name }, now: time }) : restoreUno2(row.state);
      let state = engine.checkpoint(), self = state.players.find((p) => p.id === actor), seen = { ...row?.last_seen || {} };
      if (!["create", "join"].includes(input.action) && (!self || self.left)) return reply({ error: "Você não participa desta partida. Entre pelo convite novamente." }, 403);
      if (input.action === "away" && state.phase !== "lobby") return responseView();
      if (input.action === "join") {
        const result = engine.dispatch(actor, { type: "join", name }, time);
        if (!result.ok) return reply({ error: result.error }, 409);
      }
      if (!["leave", "away"].includes(input.action)) {
        seen[actor] = time;
        engine.dispatch(actor, { type: "presence", online: true }, time);
      }
      for (const p of engine.checkpoint().players) {
        if (p.left || p.id === actor) continue;
        const last = Number(seen[p.id]);
        if (Number.isFinite(last) && time - last > 45e3) engine.dispatch(p.id, { type: "presence", online: false }, last + 45e3);
      }
      if (input.action === "away") engine.dispatch(actor, { type: "ready", ready: false }, time);
      if (input.action === "sync" && input.resetReady === true && engine.checkpoint().phase === "lobby") engine.dispatch(actor, { type: "ready", ready: false }, time);
      state = engine.checkpoint();
      const owner = state.players.find((p) => p.id === state.leaderId);
      if (!owner || owner.left || !owner.online) {
        const next = state.players.find((p) => p.online && !p.left);
        if (next) engine.migrateLeader(next.id, time);
      }
      if (input.action === "command") {
        const source = input.command;
        const fields = { ready: ["ready"], start: [], configure: ["config"], play: ["cardId", "color", "uno"], draw: [], pass: [], uno: [], catch: [], rematch: [], remove: ["playerId"] };
        if (!source || !Object.hasOwn(fields, source.type)) return reply({ error: "Ação não permitida." }, 400);
        const command = { type: source.type };
        for (const key of ["matchId", "roundId", "round", ...fields[source.type]]) if (Object.hasOwn(source, key)) command[key] = source[key];
        if (source.type === "configure") command.config = { mode: "online" };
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
      state = engine.checkpoint();
      const views = state.players.map((p) => ({ user_id: p.id, view: p.left ? { removed: true, players: [], phase: state.phase, version: state.version, now: time } : engine.view(p.id, time) }));
      const outcome = await api("/rest/v1/rpc/prisma_commit_room", { method: "POST", body: { p_code: code, p_expected: row?.version ?? -1, p_game: "uno", p_actor: actor, p_state: state, p_seen: seen, p_views: views, p_request: input.action === "sync" ? null : input.requestId } });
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

// <stdin>
var keys = JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") || "{}");
Deno.serve((request) => handleUnoRequest(request, { url: Deno.env.get("SUPABASE_URL"), serviceKey: keys.default || Object.values(keys).find((v) => typeof v === "string" && v.startsWith("sb_secret_")) || Deno.env.get("SUPABASE_SERVICE_ROLE_KEY"), createUno, restoreUno }));
