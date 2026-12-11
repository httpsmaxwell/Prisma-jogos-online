// @ts-nocheck
// Gerado por node scripts/build-group-functions.mjs.

// forca/words.mjs
var SOLO_DIFFICULTIES = Object.freeze({ easy: 1, medium: 10, hard: 20 });
var bands = [
  [1, "Animais", "GATO CÃO PATO SAPO RATO VACA PORCO LOBO LEÃO URSO FOCA BOI"],
  [2, "Objetos", "BOLA MESA COPO FACA MALA VASO CAMA PIPA DADO LATA PENTE VELA"],
  [3, "Comidas", "ARROZ FEIJÃO PÃO LEITE QUEIJO BOLO OVO MILHO SOPA UVA PERA MAÇÃ"],
  [4, "Natureza", "ÁGUA TERRA PEDRA FOLHA FLOR FRUTO CHUVA NUVEM VENTO NEVE PRAIA ILHA"],
  [5, "Animais", "COELHO CAVALO GALINHA PEIXE BALEIA COBRA ZEBRA GIRAFA MACACO TIGRE ABELHA FORMIGA"],
  [6, "Objetos", "CADEIRA CANETA CADERNO JANELA PORTA SAPATO CAMISA GARFO PRATO BALDE ESCOVA RELÓGIO"],
  [7, "Comidas", "BANANA CENOURA BATATA TOMATE ALFACE PIPOCA SORVETE BISCOITO MACARRÃO MANTEIGA MELANCIA LARANJA"],
  [8, "Lugares", "ESCOLA CINEMA TEATRO MERCADO PARQUE CASTELO FAZENDA CIDADE FLORESTA DESERTO MONTANHA HOSPITAL"],
  [9, "Animais", "TARTARUGA BORBOLETA ELEFANTE CACHORRO TUCANO CAPIVARA CAMELO PINGUIM JACARÉ GOLFINHO CORUJA BESOURO"],
  [10, "Objetos", "MOCHILA TELEFONE BICICLETA COMPUTADOR TESOURA ESPELHO VIOLÃO TRAVESSEIRO COBERTOR GELADEIRA VENTILADOR FOGÃO"],
  [11, "Comidas", "ABACAXI MORANGO LASANHA TAPIOCA BRIGADEIRO CHOCOLATE MANDIOCA BERINJELA BETERRABA ABÓBORA MEXERICA SALSICHA"],
  [12, "Natureza", "CACHOEIRA OCEANO PRIMAVERA TROVÃO PLANETA GIRASSOL SEMENTE VULCÃO NEBLINA HORIZONTE TEMPESTADE AURORA"],
  [13, "Esportes", "FUTEBOL NATAÇÃO VOLEIBOL BASQUETE CICLISMO GINÁSTICA HANDEBOL ATLETISMO ESGRIMA SURFE TÊNIS CAPOEIRA"],
  [14, "Lugares", "BIBLIOTECA AEROPORTO RESTAURANTE ESTÁDIO OBSERVATÓRIO LABORATÓRIO PLANETÁRIO AQUÁRIO RODOVIÁRIA CONFEITARIA MARCENARIA LAVANDERIA"],
  [15, "Profissões", "ARQUITETO CARPINTEIRO ELETRICISTA JORNALISTA ENFERMEIRO VETERINÁRIO ASTRONAUTA COZINHEIRO BOMBEIRO FARMACÊUTICO CIENTISTA ESCULTOR"],
  [16, "Instrumentos musicais", "CLARINETE SAXOFONE TROMPETE VIOLONCELO CONTRABAIXO ACORDEÃO PANDEIRO TRIÂNGULO TAMBORIM GAITA BANDOLIM OBOÉ"],
  [17, "Animais", "ORNITORRINCO TAMANDUÁ HIPOPÓTAMO RINOCERONTE CAMALEÃO SALAMANDRA LIBÉLULA ESCORPIÃO PREGUIÇA CANGURU HIENA LONTRA"],
  [18, "Natureza", "ARQUIPÉLAGO PENÍNSULA CORDILHEIRA ESTALACTITE ESTALAGMITE MANGUEZAL RESTINGA IGARAPÉ NASCENTE CATARATA GELEIRA CÂNION"],
  [19, "Ciências", "FOTOSSÍNTESE GRAVIDADE ELETRICIDADE MAGNETISMO EVAPORAÇÃO CONDENSAÇÃO PRECIPITAÇÃO RESPIRAÇÃO FERMENTAÇÃO ECOSSISTEMA BIODIVERSIDADE MICROSCÓPIO"],
  [20, "Objetos", "CALEIDOSCÓPIO ESTETOSCÓPIO TERMÔMETRO BÚSSOLA AMPULHETA DOBRADIÇA FUSÍVEL ROLDANA CHAFARIZ INCENSÁRIO CÁLICE ALMOFARIZ"],
  [21, "Plantas", "JABUTICABEIRA JEQUITIBÁ JACARANDÁ ARAUCÁRIA IPÊ QUARESMEIRA MANACÁ SUCUPIRA IMBUIA PAINEIRA UMBUZEIRO XAXIM"],
  [22, "Comidas", "QUIABADA ACARAJÉ VATAPÁ CARURU CUSCUZ QUINDIM AMBROSIA MACADÂMIA ALCACHOFRA ASPARGO PISTACHE GENGIBRE"],
  [23, "Animais", "AXOLOTE EQUIDNA QUATI GAVIAL MUSARANHO MANGUSTO LÊMURE GUEPARDO ÍBIS NARVAL ESTURJÃO CASSUAR"],
  [24, "Língua portuguesa", "HIPÉRBOLE EUFEMISMO METONÍMIA CATACRESE ANTÍTESE PARADOXO PLEONASMO ONOMATOPEIA ALITERAÇÃO ASSONÂNCIA SINESTESIA ANÁFORA"],
  [25, "Ciências", "MITOCÔNDRIA RIBOSSOMO LISOSSOMO CLOROPLASTO CITOESQUELETO CROMOSSOMO NUCLEOTÍDEO HEMOGLOBINA NEUROTRANSMISSOR QUIMIOSSÍNTESE OSMORREGULAÇÃO HOMEOSTASE"],
  [26, "Música e arte", "XILOFONE CRAVO ESPINETA CELESTA FAGOTE TÍMPANO ZABUMBA AGOGÔ REQUINTA LITOGRAFIA XILOGRAVURA ESCORÇO"],
  [27, "Natureza", "INTEMPERISMO LIXIVIAÇÃO LATERIZAÇÃO EUTROFIZAÇÃO ASSOREAMENTO VULCANISMO TECTONISMO SEDIMENTAÇÃO SALINIZAÇÃO SUBLIMAÇÃO EROSÃO AFLORAMENTO"],
  [28, "Ciências", "PIEZOELETRICIDADE ELETROFORESE ESPECTROSCOPIA CRISTALOGRAFIA ESTEQUIOMETRIA POLIMERIZAÇÃO ISOMERIA ENTALPIA ENTROPIA HIGROSCOPIA REFRAÇÃO DIFRAÇÃO"],
  [29, "Palavras desafiadoras", "IDIOSSINCRASIA INEXORÁVEL INEFÁVEL EFÊMERO INÓCUO PERSPICAZ VICISSITUDE ANACRONISMO PROCRASTINAÇÃO VEROSSIMILHANÇA INCOMENSURÁVEL PRERROGATIVA"],
  [30, "Palavras desafiadoras", "SESQUIPEDAL QUINTESSÊNCIA HERMENÊUTICA EPISTEMOLOGIA ONTOLÓGICO APODÍTICO AXIOMÁTICO PARCIMÔNIA CONSPÍCUO OBSEQUIOSO INCOGNOSCÍVEL INEXTRICÁVEL ANTICONSTITUCIONAL INCONSTITUCIONALIDADE OTORRINOLARINGOLOGIA ELETROENCEFALOGRAMA PSICOFARMACOLOGIA NEUROPSICOLOGIA PSICOPEDAGOGIA PALEOANTROPOLOGIA ANTROPOMORFISMO INTERDISCIPLINARIDADE TRANSDISCIPLINARIDADE IMPRESCINDIBILIDADE ININTELIGIBILIDADE IRREPREENSIBILIDADE INVEROSSIMILHANÇA EXEQUIBILIDADE EXEQUÍVEL AQUIESCÊNCIA CIRCUNSPECÇÃO COMISERAÇÃO CONTEMPORIZAÇÃO SOLIPSISMO SILOGISMO ENTELEQUIA PROPEDÊUTICA HETEROGENEIDADE"]
];
var WORDS = Object.freeze(bands.flatMap(([difficulty, category, list]) => list.split(" ").map((word) => Object.freeze({ word, category, difficulty }))));
var WORD_CATEGORIES = Object.freeze([...new Set(WORDS.map((item) => item.category))]);
var normalize = (word) => String(word).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toUpperCase();
function pickWord(random = Math.random, options = {}) {
  const { category = "", difficulty = 1, exclude = [] } = typeof options === "string" ? { category: options } : options;
  const catalogue = category ? WORDS.filter((item) => item.category === category) : WORDS;
  if (!catalogue.length) throw new Error("Categoria não encontrada.");
  const excluded = new Set([...exclude].map(normalize));
  const available = catalogue.filter((item) => !excluded.has(normalize(item.word)));
  const candidates = available.length ? available : catalogue;
  const requested = Number(difficulty);
  const target = Number.isFinite(requested) ? Math.min(30, Math.max(1, Math.floor(requested))) : 1;
  const above = candidates.filter((item) => item.difficulty >= target);
  const band = above.length ? Math.min(...above.map((item) => item.difficulty)) : Math.max(...candidates.map((item) => item.difficulty));
  const pool = candidates.filter((item) => item.difficulty === band);
  const value = Number(random());
  return { ...pool[Math.min(pool.length - 1, Math.max(0, Math.floor((Number.isFinite(value) ? value : 0) * pool.length)))] };
}

// forca/game.mjs
var DEFAULT_CONFIG = Object.freeze({ rounds: 3, mode: "online" });
var MAX_ERRORS = 6;
var SOLO_LEVELS = SOLO_DIFFICULTIES;
var clone = (value) => structuredClone(value);
var uuid = () => globalThis.crypto.randomUUID();
var idOK = (id) => typeof id === "string" && /^[\w-]{1,128}$/.test(id);
var nameOf = (value) => typeof value === "string" && value.trim() ? value.trim().slice(0, 24) : "Jogador";
var normalizeWord = (value) => typeof value === "string" ? value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toUpperCase() : "";
function wordOf(value) {
  if (typeof value !== "string") return null;
  const word = value.normalize("NFC").trim().replace(/\s+/g, " ").toUpperCase(), normal = normalizeWord(word);
  if (word.length > 24 || !/^[A-Z]+(?:[ -][A-Z]+)*$/.test(normal) || normal.replace(/[^A-Z]/g, "").length < 2) return null;
  return word;
}
function configuration(input = {}, old = DEFAULT_CONFIG) {
  const value = { ...old, ...input };
  if (!Number.isInteger(value.rounds) || value.rounds < 1 || value.rounds > 30 || !["online", "solo", "local"].includes(value.mode)) throw new Error("Configuração inválida.");
  if (value.mode === "solo") {
    const difficulty = value.difficulty ?? "medium";
    if (!Object.hasOwn(SOLO_LEVELS, difficulty)) throw new Error("Dificuldade inválida.");
    return { rounds: value.rounds, mode: value.mode, difficulty };
  }
  return { rounds: value.rounds, mode: value.mode };
}
function createHangman({ leader, config, now = Date.now(), random = Math.random } = {}) {
  if (!idOK(leader?.id)) throw new Error("Líder inválido.");
  const state = { schema: 1, game: "forca", version: 0, matchId: uuid(), phase: "lobby", leaderId: leader.id, config: configuration(config), players: [{ id: leader.id, name: nameOf(leader.name), online: true, score: 0 }], round: 0, roundId: null, authorId: null, turnId: null, word: "", category: "", guessedLetters: [], wrongLetters: [], outcome: null, roundBaseScores: {}, events: [] };
  state.events.push({ id: uuid(), type: "join", playerId: leader.id, name: nameOf(leader.name), at: now });
  return build(state, random);
}
function restoreHangman(checkpoint, { random = Math.random } = {}) {
  if (checkpoint?.schema !== 1 || checkpoint.game !== "forca" || !["lobby", "choosing", "guessing", "result", "finished"].includes(checkpoint.phase) || !Array.isArray(checkpoint.players) || !checkpoint.players.length || !checkpoint.players.every((p) => idOK(p.id) && Number.isFinite(p.score)) || new Set(checkpoint.players.map((p) => p.id)).size !== checkpoint.players.length || !checkpoint.players.some((p) => p.id === checkpoint.leaderId) || !checkpoint.matchId) throw new Error("Estado de recuperação inválido.");
  const state = clone(checkpoint);
  state.word ??= "";
  state.config = configuration(state.config);
  if (state.phase === "guessing" && !state.needsWordRecovery && !wordOf(state.word)) throw new Error("Palavra de recuperação inválida.");
  const game = build(state, random);
  if (state.needsWordRecovery) game.resetPrivateRound();
  delete state.needsWordRecovery;
  return game;
}
function build(state, random) {
  if (state.config.mode === "solo") {
    state.soloDifficulty = Number.isInteger(state.soloDifficulty) ? Math.max(1, Math.min(30, state.soloDifficulty)) : SOLO_LEVELS[state.config.difficulty];
    state.usedWords = Array.isArray(state.usedWords) ? state.usedWords.filter((word) => typeof word === "string") : [];
    if (state.word && !state.usedWords.includes(state.word)) state.usedWords.push(state.word);
  }
  for (const p of state.players) delete p.ready;
  const player = (id) => state.players.find((p) => p.id === id);
  const online = () => state.players.filter((p) => p.online);
  const guessers = () => online().filter((p) => p.id !== state.authorId);
  const change = () => {
    state.version++;
  };
  const event = (type, p, now) => {
    state.events.push({ id: uuid(), type, playerId: p?.id || null, name: p?.name || "", at: now });
    state.events = state.events.slice(-80);
  };
  function elect(preferred, now) {
    const next = player(preferred)?.online ? player(preferred) : online()[0] || state.players[0];
    if (next && next.id !== state.leaderId) {
      state.leaderId = next.id;
      event("leader", next, now);
      return true;
    }
    return false;
  }
  function nextTurn(after) {
    const eligible = guessers();
    if (!eligible.length) return null;
    const start = state.players.findIndex((p) => p.id === after);
    for (let offset = 1; offset <= state.players.length; offset++) {
      const next = state.players[(start + offset + state.players.length) % state.players.length];
      if (next.online && next.id !== state.authorId) return next.id;
    }
    return eligible[0].id;
  }
  function resetPrivateRound() {
    for (const p of state.players) if (Number.isFinite(state.roundBaseScores?.[p.id])) p.score = state.roundBaseScores[p.id];
    state.roundId = uuid();
    state.phase = "choosing";
    state.word = "";
    state.category = "";
    state.turnId = null;
    state.guessedLetters = [];
    state.wrongLetters = [];
    state.outcome = null;
    delete state.needsWordRecovery;
    change();
    if (state.config.mode === "solo") chooseSolo();
  }
  function chooseSolo() {
    const choice = pickWord(random, { difficulty: state.soloDifficulty, exclude: state.usedWords });
    state.usedWords.push(choice.word);
    state.wordDifficulty = choice.difficulty;
    state.authorId = null;
    state.word = choice.word;
    state.category = choice.category;
    state.turnId = online()[0]?.id || null;
    state.phase = "guessing";
  }
  function prepareRound() {
    if (state.config.mode === "solo" && state.outcome === "won") state.soloDifficulty = Math.min(30, state.soloDifficulty + 1);
    state.round++;
    state.roundId = uuid();
    state.phase = "choosing";
    state.word = "";
    state.category = "";
    state.guessedLetters = [];
    state.wrongLetters = [];
    state.outcome = null;
    state.turnId = null;
    state.roundBaseScores = Object.fromEntries(state.players.map((p) => [p.id, p.score]));
    const active = online();
    state.authorId = active.length ? active[(state.round - 1) % active.length].id : null;
    if (state.config.mode === "solo") chooseSolo();
  }
  function repairPresence(now) {
    if (!player(state.leaderId)?.online) elect(null, now);
    if (!["choosing", "guessing"].includes(state.phase)) return;
    if (state.config.mode === "solo") {
      state.turnId = online()[0]?.id || null;
      return;
    }
    if (state.authorId && !player(state.authorId)?.online) {
      const next = online()[0];
      if (next) {
        state.authorId = next.id;
        resetPrivateRound();
        event("word-reset", next, now);
      }
    }
    if (state.phase === "guessing" && !guessers().some((p) => p.id === state.turnId)) state.turnId = nextTurn(state.turnId);
  }
  const roundValid = (cmd) => cmd.matchId === state.matchId && cmd.roundId === state.roundId && cmd.round === state.round;
  function dispatch(actorId, cmd, now = Date.now()) {
    const bad = (error) => ({ ok: false, error, changed: false });
    if (!idOK(actorId) || !cmd || typeof cmd !== "object") return bad("Comando inválido.");
    let actor = player(actorId);
    if (cmd.type === "join") {
      if (actor) {
        actor.online = true;
        event("reconnect", actor, now);
        repairPresence(now);
        change();
        return { ok: true, changed: true };
      }
      if (state.phase !== "lobby") return bad("A partida já começou. Só participantes existentes podem voltar.");
      if (state.config.mode === "solo") return bad("Esta partida é individual.");
      actor = { id: actorId, name: nameOf(cmd.name), online: true, score: 0 };
      state.players.push(actor);
      event("join", actor, now);
      change();
      return { ok: true, changed: true };
    }
    if (!actor) return bad("Participante não encontrado.");
    if (cmd.type === "leave" || cmd.type === "presence") {
      const available = cmd.type === "presence" && cmd.online === true;
      if (actor.online !== available) event(available ? "reconnect" : "leave", actor, now);
      actor.online = available;
      if (cmd.type === "leave" && state.phase === "lobby" && state.players.length > 1) state.players = state.players.filter((p) => p.id !== actorId);
      repairPresence(now);
      change();
      return { ok: true, changed: true };
    }
    if (!actor.online) return bad("Reconecte para continuar.");
    if (cmd.type === "remove") {
      if (state.phase !== "lobby" || actorId !== state.leaderId || cmd.playerId === actorId) return bad("Só o líder pode remover um ausente da sala.");
      const target = state.players.find((p) => p.id === cmd.playerId);
      if (!target || target.online) return bad("O jogador não está ausente.");
      state.players = state.players.filter((p) => p.id !== cmd.playerId);
      change();
      return { ok: true, changed: true };
    }
    if (cmd.type === "ready") return { ok: true, changed: false };
    if (["configure", "start", "next", "rematch"].includes(cmd.type)) {
      if (actorId !== state.leaderId) return bad("Somente o líder pode fazer isso.");
      if (cmd.type === "configure") {
        if (state.phase !== "lobby") return bad("Configure antes de iniciar.");
        try {
          const config = configuration(cmd.config, state.config);
          if (config.mode === "solo" && state.players.length > 1) return bad("O modo solo aceita uma pessoa.");
          state.config = config;
        } catch {
          return bad("Configuração inválida.");
        }
      } else if (cmd.type === "start") {
        if (state.phase !== "lobby" || online().length < (state.config.mode === "solo" ? 1 : 2)) return bad("Aguarde pelo menos duas pessoas conectadas.");
        if (state.config.mode === "solo") {
          state.soloDifficulty = SOLO_LEVELS[state.config.difficulty];
          state.usedWords = [];
        }
        prepareRound();
      } else if (cmd.type === "next") {
        if (!roundValid(cmd)) return bad("Rodada desatualizada.");
        if (state.phase !== "result") return bad("Aguarde o fim da rodada.");
        prepareRound();
      } else {
        if (state.phase !== "finished") return bad("A partida ainda não terminou.");
        state.matchId = uuid();
        state.phase = "lobby";
        state.round = 0;
        state.roundId = null;
        state.authorId = state.turnId = null;
        state.word = state.category = "";
        state.guessedLetters = [];
        state.wrongLetters = [];
        state.outcome = null;
        state.roundBaseScores = {};
        if (state.config.mode === "solo") {
          state.soloDifficulty = SOLO_LEVELS[state.config.difficulty];
          state.usedWords = [];
          state.wordDifficulty = null;
        }
        for (const p of state.players) {
          p.score = 0;
        }
      }
      change();
      return { ok: true, changed: true };
    }
    if (!roundValid(cmd)) return bad("Rodada desatualizada.");
    if (cmd.type === "set-word") {
      if (state.phase !== "choosing" || actorId !== state.authorId) return bad("Só quem escolhe a palavra pode fazer isso agora.");
      const word = wordOf(cmd.word);
      if (!word) return bad("Use uma palavra de 2 a 24 letras, com espaços ou hífens entre palavras.");
      if (cmd.category !== void 0 && (typeof cmd.category !== "string" || cmd.category.trim().length > 32)) return bad("A categoria deve ter até 32 caracteres.");
      state.word = word;
      state.category = cmd.category?.trim() || "Sem categoria";
      state.phase = "guessing";
      state.turnId = nextTurn(state.authorId);
    } else if (cmd.type === "guess") {
      if (state.phase !== "guessing" || actorId === state.authorId || actorId !== state.turnId) return bad("Aguarde a sua vez de escolher uma letra.");
      if (typeof cmd.letter !== "string" || !/^[A-Z]$/.test(cmd.letter)) return bad("Escolha uma letra de A a Z.");
      if (state.guessedLetters.includes(cmd.letter)) return bad("Essa letra já foi escolhida.");
      state.guessedLetters.push(cmd.letter);
      const normal = normalizeWord(state.word), correct = normal.includes(cmd.letter);
      if (correct) actor.score++;
      else state.wrongLetters.push(cmd.letter);
      if ([...normal].every((letter) => !/[A-Z]/.test(letter) || state.guessedLetters.includes(letter))) {
        actor.score += 3;
        state.outcome = "won";
      } else if (state.wrongLetters.length >= MAX_ERRORS) {
        const author = player(state.authorId);
        if (author) author.score += 3;
        state.outcome = "lost";
      }
      if (state.outcome) {
        state.phase = state.round >= state.config.rounds ? "finished" : "result";
        state.turnId = null;
      } else state.turnId = nextTurn(actorId);
      event(correct ? "hit" : "miss", actor, now);
    } else return bad("Comando desconhecido.");
    change();
    return { ok: true, changed: true };
  }
  function ranking() {
    const ordered = state.players.map((p) => ({ id: p.id, name: p.name, score: p.score })).sort((a, b) => b.score - a.score);
    let rank = 0, last;
    return ordered.map((p, index) => {
      if (p.score !== last) rank = index + 1;
      last = p.score;
      return { ...p, rank };
    });
  }
  function view(viewerId, now = Date.now()) {
    const reveal = ["result", "finished"].includes(state.phase), allowed = reveal || viewerId === state.authorId;
    return clone({
      schema: state.schema,
      version: state.version,
      matchId: state.matchId,
      phase: state.phase,
      leaderId: state.leaderId,
      config: state.config,
      round: state.round,
      roundId: state.roundId,
      authorId: state.authorId,
      turnId: state.turnId,
      category: state.category,
      ...state.config.mode === "solo" ? { soloDifficulty: state.soloDifficulty, wordDifficulty: state.wordDifficulty } : {},
      maskedWord: [...state.word].map((letter) => !/[A-Z]/.test(normalizeWord(letter)) || state.guessedLetters.includes(normalizeWord(letter)) || reveal ? letter : null),
      guessedLetters: state.guessedLetters,
      wrongLetters: state.wrongLetters,
      maxErrors: MAX_ERRORS,
      outcome: state.outcome,
      word: allowed ? state.word : "",
      players: state.players,
      ranking: ranking(),
      events: state.events,
      now
    });
  }
  function recoveryCheckpoint() {
    const saved = clone(state);
    if (["choosing", "guessing"].includes(saved.phase)) {
      if (saved.phase === "guessing") saved.needsWordRecovery = true;
      delete saved.word;
    }
    return saved;
  }
  return { dispatch, tick: () => false, view, checkpoint: () => clone(state), recoveryCheckpoint, resetPrivateRound, migrateLeader(id, now = Date.now()) {
    if (!player(id)?.online) return false;
    const changed = elect(id, now);
    repairPresence(now);
    if (changed) change();
    return changed;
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

// supabase/functions/forca/handler.mjs
async function handleHangmanRequest(request, env) {
  const { url, serviceKey, createHangman: createHangman2, restoreHangman: restoreHangman2, fetch: fetcher = globalThis.fetch, now = Date.now } = env;
  const origin = request.headers.get("origin") || "";
  const allowed = !origin || origin === "https://prisma-io.netlify.app" || /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin);
  const cors = { "Access-Control-Allow-Origin": allowed ? origin || "*" : "https://prisma-io.netlify.app", "Access-Control-Allow-Headers": "authorization,apikey,content-type,x-client-info", "Access-Control-Allow-Methods": "POST, GET, OPTIONS", "Vary": "Origin", "Cache-Control": "no-store" };
  const reply = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json; charset=utf-8" } });
  if (!allowed) return reply({ error: "Origem não autorizada." }, 403);
  if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
  if (request.method === "GET") return reply({ service: "forca", version: 1, configured: Boolean(url && serviceKey) });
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
    if (!["create", "join", "sync", "command", "leave", "away"].includes(input?.action) || !/^forca-[a-z0-9]{7}$/.test(input.code || "")) return reply({ error: "Confira o código da sala." }, 400);
    if (input.action !== "sync" && !validId(input.requestId)) return reply({ error: "Identificador da ação inválido." }, 400);
    const code = input.code, actor = user.id, name = String(input.name || "Jogador").trim().slice(0, 20) || "Jogador";
    const roomRoute = "/rest/v1/prisma_rooms?code=eq." + code + "&select=*";
    const responseView = async () => {
      const rows = await api("/rest/v1/prisma_room_views?room_code=eq." + code + "&user_id=eq." + actor + "&select=version,view");
      if (!rows?.[0]) throw { status: 403, message: "Sua participação nesta sala não foi encontrada." };
      return reply({ code, ...rows[0] });
    };
    const heartbeat = await handleRoomHeartbeat({ action: input.action, code, actor, game: "forca", api, reply, responseView });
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
      let engine = input.action === "create" ? createHangman2({ leader: { id: actor, name }, now: time }) : restoreHangman2(row.state);
      let state = engine.checkpoint(), self = state.players.find((p) => p.id === actor), seen = { ...row?.last_seen || {} };
      if (!["create", "join"].includes(input.action) && (!self || self.left)) return reply({ error: "Você não participa desta partida. Entre pelo convite novamente." }, 403);
      if (input.action === "away") return responseView();
      if (row && row.game !== "forca") return reply({ error: "A sala pertence a outro jogo." }, 400);
      if (input.action === "join" && !self) {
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
      engine = restoreHangman2(state);
      engine.tick(time);
      if (input.action === "command") {
        const source = input.command;
        const fields = { ready: ["ready"], remove: ["playerId"], configure: ["config"], start: [], "set-word": ["word", "category"], guess: ["letter"], next: [], rematch: [] };
        if (!source || !Object.hasOwn(fields, source.type)) return reply({ error: "Ação não permitida." }, 400);
        const command = { type: source.type };
        for (const key of ["matchId", "roundId", "round", ...fields[source.type]]) if (Object.hasOwn(source, key)) command[key] = source[key];
        if (source.type === "configure") command.config = { ...source.config, mode: "online" };
        if (!["ready", "remove", "configure", "start", "rematch"].includes(command.type)) {
          const current = engine.view(actor, time);
          if (command.matchId !== current.matchId || command.roundId !== current.roundId) return reply({ error: "A rodada mudou. Aguarde a atualização da sala." }, 409);
        }
        const result = engine.dispatch(actor, command, time);
        if (!result.ok) return reply({ error: result.error }, 409);
        if (command.type === "remove") delete seen[command.playerId];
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
      const outcome = await api("/rest/v1/rpc/prisma_commit_room", { method: "POST", body: { p_code: code, p_expected: row?.version ?? -1, p_game: "forca", p_actor: actor, p_state: state, p_seen: seen, p_views: views, p_request: input.action === "sync" ? null : input.requestId } });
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
Deno.serve((request) => handleHangmanRequest(request, { url: Deno.env.get("SUPABASE_URL"), serviceKey: keys.default || Object.values(keys).find((v) => typeof v === "string" && v.startsWith("sb_secret_")) || Deno.env.get("SUPABASE_SERVICE_ROLE_KEY"), createHangman, restoreHangman }));
