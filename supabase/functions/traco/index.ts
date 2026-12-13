// @ts-nocheck
// Gerado por node scripts/build-traco-function.mjs.

// traco/words.mjs
var groups = [
  ["easy", "Animais", "GATO CACHORRO PEIXE PATO SAPO VACA PORCO LOBO LEÃO URSO COELHO CAVALO GALINHA COBRA ZEBRA GIRAFA MACACO TIGRE ABELHA FORMIGA"],
  ["easy", "Objetos", "BOLA MESA COPO FACA MALA VASO CAMA PIPA DADO LATA PENTE VELA CADEIRA CANETA CADERNO JANELA PORTA SAPATO CAMISA GARFO"],
  ["easy", "Comidas", "ARROZ FEIJÃO PÃO LEITE QUEIJO BOLO OVO MILHO SOPA UVA PERA MAÇÃ BANANA CENOURA BATATA TOMATE PIPOCA SORVETE MELANCIA LARANJA"],
  ["medium", "Animais", "TARTARUGA BORBOLETA ELEFANTE TUCANO CAPIVARA CAMELO PINGUIM JACARÉ GOLFINHO CORUJA BESOURO CANGURU POLVO CARANGUEJO ESCORPIÃO"],
  ["medium", "Objetos", "MOCHILA TELEFONE BICICLETA COMPUTADOR TESOURA ESPELHO VIOLÃO TRAVESSEIRO COBERTOR GELADEIRA VENTILADOR FOGÃO GUARDA-CHUVA ÓCULOS CHAVE"],
  ["medium", "Lugares", "ESCOLA CINEMA TEATRO MERCADO PARQUE CASTELO FAZENDA PRAIA FLORESTA DESERTO MONTANHA HOSPITAL BIBLIOTECA AEROPORTO RESTAURANTE"],
  ["medium", "Natureza", "CACHOEIRA OCEANO TROVÃO PLANETA GIRASSOL SEMENTE VULCÃO ARCO-ÍRIS NUVEM TEMPESTADE ESTRELA FOGUEIRA RIO ÁRVORE LUA"],
  ["hard", "Animais", "ORNITORRINCO TAMANDUÁ HIPOPÓTAMO RINOCERONTE CAMALEÃO SALAMANDRA LIBÉLULA PREGUIÇA CAVALO-MARINHO LOUVA-A-DEUS PICA-PAU ÁGUA-VIVA ARANHA TUBARÃO AVESTRUZ"],
  ["hard", "Objetos", "CALEIDOSCÓPIO ESTETOSCÓPIO TERMÔMETRO BÚSSOLA AMPULHETA DOBRADIÇA ROLDANA CHAFARIZ MICROSCÓPIO TELESCÓPIO SACA-ROLHAS QUEBRA-CABEÇA MÁQUINA-DE-ESCREVER EXTINTOR BINÓCULO"],
  ["hard", "Profissões", "ASTRONAUTA ARQUITETO CARPINTEIRO ELETRICISTA JORNALISTA ENFERMEIRO VETERINÁRIO COZINHEIRO BOMBEIRO CIENTISTA ESCULTOR MERGULHADOR MALABARISTA MÁGICO FOTÓGRAFO"]
];
var WORDS = Object.freeze(groups.flatMap(([difficulty, category, list]) => list.split(" ").map((word) => Object.freeze({ word, category, difficulty }))));
function pickChoices(difficulty = "medium", used = [], random = Math.random) {
  const excluded = new Set(used);
  let pool = WORDS.filter((w) => w.difficulty === difficulty && !excluded.has(w.word));
  if (pool.length < 3) pool = WORDS.filter((w) => w.difficulty === difficulty);
  const result = [];
  pool = [...pool];
  while (result.length < 3 && pool.length) {
    const value = Number(random());
    const index = Math.min(pool.length - 1, Math.max(0, Math.floor((Number.isFinite(value) ? value : 0) * pool.length)));
    result.push({ ...pool.splice(index, 1)[0] });
  }
  return result;
}

// traco/game.mjs
var DEFAULT_CONFIG = Object.freeze({ rounds: 3, turnSeconds: 90, difficulty: "medium" });
var MIN_PLAYERS = 2;
var MAX_PLAYERS = 8;
var phases = ["lobby", "choosing", "drawing", "result", "finished"];
var clone = (value) => structuredClone(value);
var uuid = () => crypto.randomUUID();
var validId = (value) => typeof value === "string" && /^[\w-]{1,128}$/.test(value);
var nameOf = (value) => typeof value === "string" && value.trim() ? value.trim().slice(0, 24) : "Jogador";
var normalizeWord = (value) => String(value ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toUpperCase().replace(/[^A-Z0-9]/g, "");
function configure(input = {}, old = DEFAULT_CONFIG) {
  const value = { ...old, ...input };
  if (!Number.isInteger(value.rounds) || value.rounds < 1 || value.rounds > 5 || !Number.isInteger(value.turnSeconds) || value.turnSeconds < 45 || value.turnSeconds > 180 || !["easy", "medium", "hard"].includes(value.difficulty)) throw Error("Configuração inválida.");
  return { rounds: value.rounds, turnSeconds: value.turnSeconds, difficulty: value.difficulty };
}
function createTrace({ leader, config, now = Date.now(), random = Math.random } = {}) {
  if (!validId(leader?.id)) throw Error("Líder inválido.");
  return build({ schema: 1, game: "traco", version: 0, matchId: uuid(), roundId: null, phase: "lobby", leaderId: leader.id, config: configure(config), players: [{ id: leader.id, name: nameOf(leader.name), online: true, left: false, score: 0 }], order: [], round: 0, turn: 0, totalTurns: 0, artistId: null, deadline: 0, startedAt: 0, choices: [], word: "", category: "", strokes: [], drawingRevision: 0, chat: [], guessedIds: [], usedWords: [], outcome: null }, random);
}
function restoreTrace(checkpoint, { random = Math.random } = {}) {
  if (checkpoint?.schema !== 1 || checkpoint.game !== "traco" || !phases.includes(checkpoint.phase) || !Array.isArray(checkpoint.players) || !checkpoint.players.length || checkpoint.players.length > MAX_PLAYERS || !checkpoint.players.every((p) => validId(p.id) && Number.isFinite(p.score)) || new Set(checkpoint.players.map((p) => p.id)).size !== checkpoint.players.length || !checkpoint.players.some((p) => p.id === checkpoint.leaderId) || !checkpoint.matchId) throw Error("Estado de recuperação inválido.");
  const state = clone(checkpoint);
  state.config = configure(state.config);
  state.drawingRevision = Number.isSafeInteger(state.drawingRevision) && state.drawingRevision >= 0 ? state.drawingRevision : 0;
  if (!Array.isArray(state.strokes) || !Array.isArray(state.choices) || !Array.isArray(state.order) || !Array.isArray(state.guessedIds) || typeof state.word !== "string") throw Error("Estado de recuperação inválido.");
  if (state.phase === "finished" && state.turn > state.totalTurns) state.turn = state.totalTurns;
  return build(state, random);
}
function build(state, random) {
  const player = (id) => state.players.find((p) => p.id === id);
  const available = () => state.players.filter((p) => p.online && !p.left);
  const guessers = () => available().filter((p) => p.id !== state.artistId);
  const change = () => {
    state.version++;
  };
  function chat(kind, actor, text) {
    state.chat.push({ id: uuid(), playerId: actor?.id ?? null, name: actor?.name ?? "", kind, text });
    state.chat = state.chat.slice(-60);
  }
  function elect(preferred) {
    const next = player(preferred)?.online && !player(preferred)?.left ? player(preferred) : available()[0];
    if (next) state.leaderId = next.id;
  }
  function finish(reason) {
    state.outcome = reason;
    state.deadline = 0;
    state.phase = state.turn >= state.totalTurns ? "finished" : "result";
    chat("system", null, reason === "all-guessed" ? "Todos acertaram!" : reason === "artist-left" ? "Quem desenhava saiu. O líder pode avançar." : "Tempo de desenho encerrado.");
  }
  function shuffleOrder() {
    for (let i = 0; i < state.order.length - 1; i++) {
      const value = Number(random()), unit = Number.isFinite(value) ? Math.max(0, Math.min(1 - Number.EPSILON, value)) : 0;
      const index = i + Math.floor(unit * (state.order.length - i));
      [state.order[i], state.order[index]] = [state.order[index], state.order[i]];
    }
  }
  function nextTurn(now) {
    let artist;
    do {
      if (state.turn >= state.totalTurns) {
        state.phase = "finished";
        state.deadline = 0;
        return;
      }
      state.turn++;
      const position = (state.turn - 1) % state.order.length;
      if (position === 0) shuffleOrder();
      artist = player(state.order[position]);
    } while (!artist?.online || artist.left);
    state.round = Math.floor((state.turn - 1) / state.order.length) + 1;
    state.roundId = uuid();
    state.artistId = artist.id;
    state.phase = "choosing";
    state.deadline = now + 2e4;
    state.startedAt = 0;
    state.choices = pickChoices(state.config.difficulty, state.usedWords, random);
    state.word = "";
    state.category = "";
    state.strokes = [];
    state.drawingRevision = 0;
    state.chat = [];
    state.guessedIds = [];
    state.outcome = null;
  }
  function choose(index, now) {
    const choice = state.choices[index];
    state.word = choice.word;
    state.category = choice.category;
    state.usedWords.push(choice.word);
    state.choices = [];
    state.phase = "drawing";
    state.startedAt = now;
    state.deadline = now + state.config.turnSeconds * 1e3;
  }
  function tick(now = Date.now()) {
    if (!Number.isFinite(now) || !state.deadline || now < state.deadline) return false;
    if (state.phase === "choosing") {
      choose(0, state.deadline);
      if (now >= state.deadline) finish("timeout");
    } else if (state.phase === "drawing") finish("timeout");
    else return false;
    change();
    return true;
  }
  const roundValid = (cmd) => cmd.matchId === state.matchId && cmd.roundId === state.roundId;
  function dispatch(actorId, cmd, now = Date.now()) {
    const bad = (error) => ({ ok: false, error, changed: false });
    if (!validId(actorId) || !cmd || typeof cmd !== "object") return bad("Ação inválida.");
    tick(now);
    let actor = player(actorId);
    if (cmd.type === "join") {
      if (actor) {
        if (actor.left && state.phase !== "lobby") return bad("Sua participação foi encerrada.");
        actor.online = true;
        actor.left = false;
        change();
        return { ok: true, changed: true };
      }
      if (state.phase !== "lobby") return bad("A partida já começou. Entre na próxima.");
      if (state.players.filter((p) => !p.left).length >= MAX_PLAYERS) return bad("A sala está cheia. São até oito pessoas.");
      state.players = state.players.filter((p) => !p.left);
      state.players.push({ id: actorId, name: nameOf(cmd.name), online: true, left: false, score: 0 });
      change();
      return { ok: true, changed: true };
    }
    if (!actor || actor.left) return bad("Você não participa desta partida.");
    if (cmd.type === "leave" || cmd.type === "presence") {
      actor.online = cmd.type === "presence" && cmd.online === true;
      if (cmd.type === "leave") actor.left = true;
      if (actorId === state.leaderId && !actor.online) elect();
      if (cmd.type === "leave" && actorId === state.artistId && ["choosing", "drawing"].includes(state.phase)) finish("artist-left");
      else if (state.phase === "drawing" && guessers().length && guessers().every((p) => state.guessedIds.includes(p.id))) finish("all-guessed");
      change();
      return { ok: true, changed: true };
    }
    if (!actor.online) return bad("Reconecte para continuar.");
    if (["configure", "start", "next", "rematch"].includes(cmd.type)) {
      if (actorId !== state.leaderId) return bad("Somente o líder pode fazer isso.");
      if (cmd.type === "configure") {
        if (state.phase !== "lobby") return bad("Configure antes de iniciar.");
        try {
          state.config = configure(cmd.config, state.config);
        } catch {
          return bad("Configuração inválida.");
        }
      } else if (cmd.type === "start") {
        if (state.phase !== "lobby") return bad("A partida já começou.");
        if (available().length < MIN_PLAYERS) return bad("Aguarde pelo menos duas pessoas conectadas.");
        state.order = available().map((p) => p.id);
        state.totalTurns = state.order.length * state.config.rounds;
        state.turn = 0;
        nextTurn(now);
      } else if (cmd.type === "next") {
        if (!roundValid(cmd)) return bad("A rodada mudou. Aguarde a atualização.");
        if (state.phase !== "result") return bad("Aguarde o fim do desenho.");
        nextTurn(now);
      } else {
        if (state.phase !== "finished") return bad("A partida ainda não terminou.");
        state.matchId = uuid();
        state.roundId = null;
        state.phase = "lobby";
        state.turn = state.round = state.totalTurns = 0;
        state.deadline = 0;
        state.artistId = null;
        state.word = state.category = "";
        state.choices = [];
        state.strokes = [];
        state.drawingRevision = 0;
        state.chat = [];
        state.order = [];
        state.usedWords = [];
        state.guessedIds = [];
        state.players = state.players.filter((p) => !p.left);
        for (const p of state.players) p.score = 0;
      }
      change();
      return { ok: true, changed: true };
    }
    if (!roundValid(cmd)) return bad("A rodada mudou. Aguarde a atualização.");
    if (cmd.type === "choose") {
      if (state.phase !== "choosing" || actorId !== state.artistId) return bad("Aguarde sua vez de desenhar.");
      if (!Number.isInteger(cmd.index) || !state.choices[cmd.index]) return bad("Escolha uma das três palavras.");
      choose(cmd.index, now);
    } else if (["draw", "clear", "undo"].includes(cmd.type)) {
      if (state.phase !== "drawing" || actorId !== state.artistId) return bad("Só quem desenha pode alterar o quadro.");
      if (cmd.type === "clear") {
        state.strokes = [];
        state.drawingRevision++;
      } else if (cmd.type === "undo") {
        const id = state.strokes.at(-1)?.id;
        if (id) state.strokes = state.strokes.filter((stroke) => stroke.id !== id);
        state.drawingRevision++;
      } else {
        if (!Array.isArray(cmd.strokes) || !cmd.strokes.length || cmd.strokes.length > 20) return bad("Traço inválido.");
        let points = 0;
        const validated = [];
        for (const stroke of cmd.strokes) {
          if (!stroke || !validId(stroke.id) || !/^#[a-f0-9]{6}$/i.test(stroke.color) || ![2, 5, 10, 18].includes(stroke.width) || !Array.isArray(stroke.points) || !stroke.points.length || stroke.points.length > 100) return bad("Traço inválido.");
          for (const point of stroke.points) if (!Array.isArray(point) || point.length !== 2 || !point.every((v) => Number.isFinite(v) && v >= 0 && v <= 1)) return bad("Traço fora do quadro.");
          points += stroke.points.length;
          validated.push({ id: stroke.id, color: stroke.color.toLowerCase(), width: stroke.width, points: stroke.points.map((p) => p.map((v) => Math.round(v * 1e4) / 1e4)) });
        }
        if (points > 600 || state.strokes.length + validated.length > 2e3 || state.strokes.reduce((n, s) => n + s.points.length, 0) + points > 2e4) return bad("O quadro atingiu o limite de traços. Limpe ou desfaça para continuar.");
        state.strokes.push(...validated);
      }
    } else if (cmd.type === "guess") {
      if (state.phase !== "drawing" || actorId === state.artistId) return bad("Agora você desenha. Aguarde o próximo desenho para adivinhar.");
      if (state.guessedIds.includes(actorId)) return bad("Você já acertou esta palavra.");
      if (typeof cmd.text !== "string" || !cmd.text.trim() || cmd.text.trim().length > 120) return bad("Escreva um palpite de até 120 caracteres.");
      const text = cmd.text.normalize("NFC").trim().replace(/\s+/g, " ");
      if (normalizeWord(text) === normalizeWord(state.word)) {
        const remaining = Math.max(0, Math.min(1, (state.deadline - now) / (state.config.turnSeconds * 1e3)));
        actor.score += 40 + Math.round(60 * remaining);
        const artist = player(state.artistId);
        if (artist) artist.score += 30;
        state.guessedIds.push(actorId);
        chat("correct", actor, "Acertou a palavra!");
        if (guessers().length && guessers().every((p) => state.guessedIds.includes(p.id))) finish("all-guessed");
      } else {
        if (normalizeWord(text).includes(normalizeWord(state.word))) return bad("Escreva apenas seu palpite, sem frases.");
        chat("guess", actor, text);
      }
    } else return bad("Ação desconhecida.");
    change();
    return { ok: true, changed: true };
  }
  function ranking() {
    let rank = 0, last;
    return [...state.players].sort((a, b) => b.score - a.score).map((p, i) => {
      if (p.score !== last) rank = i + 1;
      last = p.score;
      return { id: p.id, name: p.name, score: p.score, rank };
    });
  }
  function view(viewerId, now = Date.now()) {
    const reveal = ["result", "finished"].includes(state.phase), artist = viewerId === state.artistId;
    return clone({ schema: state.schema, version: state.version, matchId: state.matchId, roundId: state.roundId, phase: state.phase, config: state.config, players: state.players, leaderId: state.leaderId, artistId: state.artistId, round: state.round, turn: state.turn, totalTurns: state.totalTurns, deadline: state.deadline, category: state.category, maskedWord: [...state.word].map((letter) => /[A-Z]/.test(normalizeWord(letter)) && !reveal ? null : letter), word: artist || reveal ? state.word : "", choices: artist && state.phase === "choosing" ? state.choices : [], strokes: state.strokes, drawingRevision: state.drawingRevision, chat: state.chat, guessedIds: state.guessedIds, ranking: ranking(), outcome: state.outcome, now });
  }
  return { dispatch, tick, view, checkpoint: () => clone(state), migrateLeader(id) {
    if (!player(id)?.online || player(id)?.left) return false;
    state.leaderId = id;
    change();
    return true;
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

// supabase/functions/traco/handler.mjs
async function handleTraceRequest(request, env) {
  const { url, serviceKey, createTrace: createTrace2, restoreTrace: restoreTrace2, fetch: fetcher = globalThis.fetch, now = Date.now } = env;
  const origin = request.headers.get("origin") || "";
  const allowed = !origin || origin === "https://prisma-io.netlify.app" || /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin);
  const cors = { "Access-Control-Allow-Origin": allowed ? origin || "*" : "https://prisma-io.netlify.app", "Access-Control-Allow-Headers": "authorization,apikey,content-type,x-client-info", "Access-Control-Allow-Methods": "POST, GET, OPTIONS", "Vary": "Origin", "Cache-Control": "no-store" };
  const reply = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json; charset=utf-8" } });
  if (!allowed) return reply({ error: "Origem não autorizada." }, 403);
  if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
  if (request.method === "GET") return reply({ service: "traco", version: 1, configured: Boolean(url && serviceKey) });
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
  const validId2 = (value) => typeof value === "string" && /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(value);
  try {
    const user = await api("/auth/v1/user", { auth: true });
    if (!validId2(user?.id)) return reply({ error: "Identificação inválida." }, 401);
    const text = await request.text();
    if (text.length > 32e3) return reply({ error: "Ação muito grande." }, 413);
    let input;
    try {
      input = JSON.parse(text);
    } catch {
      return reply({ error: "Ação inválida." }, 400);
    }
    if (!["create", "join", "sync", "command", "leave", "away"].includes(input?.action) || !/^traco-[a-z0-9]{7}$/.test(input.code || "")) return reply({ error: "Confira o código da sala." }, 400);
    if (input.action !== "sync" && !validId2(input.requestId)) return reply({ error: "Identificador da ação inválido." }, 400);
    const code = input.code, actor = user.id, name = String(input.name || "Jogador").trim().slice(0, 20) || "Jogador";
    const roomRoute = "/rest/v1/prisma_rooms?code=eq." + code + "&select=*";
    const responseView = async () => {
      const rows = await api("/rest/v1/prisma_room_views?room_code=eq." + code + "&user_id=eq." + actor + "&select=version,view");
      if (!rows?.[0]) throw { status: 403, message: "Sua participação nesta sala não foi encontrada." };
      return reply({ code, ...rows[0] });
    };
    if (input.action === "sync") {
      const current = (await api(roomRoute))?.[0];
      const due = Number(current?.state?.deadline) > 0 && Number(current.state.deadline) <= now();
      if (!due) {
        const heartbeat = await handleRoomHeartbeat({ action: input.action, code, actor, game: "traco", api, reply, responseView });
        if (heartbeat) return heartbeat;
      }
    }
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
      if (row && row.game !== "traco") return reply({ error: "A sala pertence a outro jogo." }, 400);
      let engine = input.action === "create" ? createTrace2({ leader: { id: actor, name }, now: time }) : restoreTrace2(row.state);
      let state = engine.checkpoint(), self = state.players.find((p) => p.id === actor), seen = { ...row?.last_seen || {} };
      if (!["create", "join"].includes(input.action) && (!self || self.left)) return reply({ error: "Você não participa desta partida. Entre pelo convite novamente." }, 403);
      if (input.action === "away") return responseView();
      if (input.action === "join") {
        const result = engine.dispatch(actor, { type: "join", name }, time);
        if (!result.ok) return reply({ error: result.error }, 409);
      }
      state = engine.checkpoint();
      if (!["leave", "away"].includes(input.action)) {
        seen[actor] = time;
        const me = state.players.find((p) => p.id === actor);
        if (me) {
          me.online = true;
        }
      }
      for (const p of state.players) {
        if (p.id === actor) continue;
        const last = Number(seen[p.id]);
        if (Number.isFinite(last) && time - last > 45e3) {
          p.online = false;
        }
      }
      const owner = state.players.find((p) => p.id === state.leaderId);
      if (!owner?.online) {
        const next = state.players.find((p) => p.online);
        if (next) state.leaderId = next.id;
      }
      engine = restoreTrace2(state);
      engine.tick(time);
      if (input.action === "command") {
        const source = input.command;
        const fields = { configure: ["config"], start: [], choose: ["index"], draw: ["strokes"], clear: [], undo: [], guess: ["text"], next: [], rematch: [] };
        if (!source || !Object.hasOwn(fields, source.type)) return reply({ error: "Ação não permitida." }, 400);
        const command = { type: source.type };
        for (const key of ["matchId", "roundId", "round", ...fields[source.type]]) if (Object.hasOwn(source, key)) command[key] = source[key];
        if (source.type === "configure") command.config = { rounds: source.config?.rounds, turnSeconds: source.config?.turnSeconds, difficulty: source.config?.difficulty };
        if (!["configure", "start", "rematch"].includes(command.type)) {
          const current = engine.view(actor, time);
          if (command.matchId !== current.matchId || command.roundId !== current.roundId) return reply({ error: "A rodada mudou. Aguarde a atualização da sala." }, 409);
        }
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
      const previousPlayers = row?.state?.players || [];
      const removed = previousPlayers.filter((p) => !state.players.some((current) => current.id === p.id));
      const views = [...state.players, ...removed.map((p) => ({ ...p, left: true }))].map((p) => ({ user_id: p.id, view: p.left ? { removed: true, players: [], phase: state.phase, version: state.version, now: time } : engine.view(p.id, time) }));
      const outcome = await api("/rest/v1/rpc/prisma_commit_room", { method: "POST", body: { p_code: code, p_expected: row?.version ?? -1, p_game: "traco", p_actor: actor, p_state: state, p_seen: seen, p_views: views, p_request: input.action === "sync" ? null : input.requestId } });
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
Deno.serve((request) => handleTraceRequest(request, { url: Deno.env.get("SUPABASE_URL"), serviceKey: keys.default || Object.values(keys).find((v) => typeof v === "string" && v.startsWith("sb_secret_")) || Deno.env.get("SUPABASE_SERVICE_ROLE_KEY"), createTrace, restoreTrace }));
