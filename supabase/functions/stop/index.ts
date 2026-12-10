// @ts-nocheck
// Gerado por node scripts/build-group-functions.mjs.

// stop/categories.mjs
var groups = {
  "Clássicas": ["Nome masculino", "Nome feminino", "Sobrenome", "Animal", "Fruta", "Verdura ou legume", "Comida", "Bebida", "Cor", "Objeto"],
  "Geografia": ["Cidade", "Estado", "País", "Capital", "Bairro", "Rio", "Praia", "Lugar turístico", "Lugar que existe no Brasil", "Lugar que existe no mundo"],
  "Entretenimento": ["Filme", "Série", "Desenho animado", "Anime", "Personagem", "Super-herói", "Vilão", "Jogo", "Música", "Cantor ou cantora"],
  "Cotidiano": ["Profissão", "Marca", "Empresa", "Aplicativo", "Roupa", "Acessório", "Material escolar", "Móvel", "Meio de transporte", "Instrumento musical"],
  "Divertidas": ["Minha sogra é...", "Motivo para faltar à escola", "Desculpa para chegar atrasado", "Coisa que dá medo", "Coisa que dá vergonha", "Presente ruim", "Algo que irrita", "Algo que faz barulho", "Algo que fede", "Algo que dá azar"],
  "Variadas": ["Esporte", "Time de futebol", "Parte do corpo", "Flor ou planta", "Inseto", "Doce", "Tempero", "Palavra em inglês", "Algo encontrado na cozinha", "Algo encontrado no banheiro"]
};
var CATEGORIES = Object.freeze(Object.entries(groups).flatMap(([group, labels]) => labels.map((label) => Object.freeze({
  id: label.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/-$/, ""),
  label,
  group
}))));
var LETTERS = Object.freeze("ABCDEFGHIJKLMNOPQRSTUVWXYZ".split(""));

// stop/game.mjs
var DRAW_DURATION_MS = 4e3;
var DEFAULT_CONFIG = Object.freeze({ rounds: 3, roundMs: 12e4, stopLockMs: 3e4 });
var normalizeAnswer = (value) => typeof value === "string" ? value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim().replace(/\s+/g, " ").toUpperCase() : "";
var clone = (value) => structuredClone(value);
var idOK = (id) => typeof id === "string" && /^[\w-]{1,128}$/.test(id);
var nameOf = (name) => typeof name === "string" && name.trim() ? name.trim().slice(0, 24) : "Jogador";
var uuid = () => globalThis.crypto.randomUUID();
var clean = (value) => typeof value === "string" ? value.trim().slice(0, 120) : "";
var sanitize = (answers, categories) => Object.fromEntries(categories.map((c) => [c.id, clean(answers?.[c.id])]));
function sha256(text) {
  const k = [1116352408, 1899447441, 3049323471, 3921009573, 961987163, 1508970993, 2453635748, 2870763221, 3624381080, 310598401, 607225278, 1426881987, 1925078388, 2162078206, 2614888103, 3248222580, 3835390401, 4022224774, 264347078, 604807628, 770255983, 1249150122, 1555081692, 1996064986, 2554220882, 2821834349, 2952996808, 3210313671, 3336571891, 3584528711, 113926993, 338241895, 666307205, 773529912, 1294757372, 1396182291, 1695183700, 1986661051, 2177026350, 2456956037, 2730485921, 2820302411, 3259730800, 3345764771, 3516065817, 3600352804, 4094571909, 275423344, 430227734, 506948616, 659060556, 883997877, 958139571, 1322822218, 1537002063, 1747873779, 1955562222, 2024104815, 2227730452, 2361852424, 2428436474, 2756734187, 3204031479, 3329325298];
  const bytes = new TextEncoder().encode(text), length = Math.ceil((bytes.length + 9) / 64) * 64;
  const data = new Uint8Array(length);
  data.set(bytes);
  data[bytes.length] = 128;
  const dv = new DataView(data.buffer);
  dv.setUint32(length - 8, Math.floor(bytes.length * 8 / 2 ** 32));
  dv.setUint32(length - 4, bytes.length * 8);
  const h = [1779033703, 3144134277, 1013904242, 2773480762, 1359893119, 2600822924, 528734635, 1541459225];
  const r = (x, n) => x >>> n | x << 32 - n;
  for (let offset = 0; offset < length; offset += 64) {
    const w = new Uint32Array(64);
    for (let i = 0; i < 16; i++) w[i] = dv.getUint32(offset + i * 4);
    for (let i = 16; i < 64; i++) {
      const a2 = w[i - 15], b2 = w[i - 2];
      w[i] = w[i - 16] + (r(a2, 7) ^ r(a2, 18) ^ a2 >>> 3) + w[i - 7] + (r(b2, 17) ^ r(b2, 19) ^ b2 >>> 10) >>> 0;
    }
    let [a, b, c, d, e, f, g, z] = h;
    for (let i = 0; i < 64; i++) {
      const t1 = z + (r(e, 6) ^ r(e, 11) ^ r(e, 25)) + (e & f ^ ~e & g) + k[i] + w[i] >>> 0, t2 = (r(a, 2) ^ r(a, 13) ^ r(a, 22)) + (a & b ^ a & c ^ b & c) >>> 0;
      z = g;
      g = f;
      f = e;
      e = d + t1 >>> 0;
      d = c;
      c = b;
      b = a;
      a = t1 + t2 >>> 0;
    }
    [a, b, c, d, e, f, g, z].forEach((v, i) => {
      h[i] = h[i] + v >>> 0;
    });
  }
  return h.map((n) => n.toString(16).padStart(8, "0")).join("");
}
var draftDigest = (answers, categories, salt) => sha256(JSON.stringify([salt, sanitize(answers, categories)]));
var saltOK = (salt) => typeof salt === "string" && salt.length >= 16 && salt.length <= 128;
function configuration(input = {}, old = DEFAULT_CONFIG) {
  const cfg = { ...old, ...input };
  if (!Number.isInteger(cfg.rounds) || cfg.rounds < 1 || cfg.rounds > LETTERS.length || !Number.isSafeInteger(cfg.roundMs) || cfg.roundMs < 1e3 || cfg.roundMs > 36e5 || !Number.isSafeInteger(cfg.stopLockMs) || cfg.stopLockMs < 0 || cfg.stopLockMs > cfg.roundMs) throw new Error("Configuração inválida.");
  return Object.fromEntries(Object.keys(DEFAULT_CONFIG).map((key) => [key, cfg[key]]));
}
function createStop({ leader, config, now = Date.now(), random = Math.random } = {}) {
  if (!idOK(leader?.id)) throw new Error("Líder inválido.");
  const state = { schema: 1, matchId: uuid(), version: 0, phase: "lobby", leaderId: leader.id, config: configuration(config), players: [], round: 0, roundId: null, draw: null, letter: "", categories: [], usedLetters: [], startedAt: 0, deadline: 0, stopUnlockAt: 0, endedAt: 0, reviewDeadline: 0, stoppedBy: null, reason: "", drafts: {}, outings: {}, disputes: {}, votes: {}, roundResults: [], commitments: {}, events: [] };
  const player = { id: leader.id, name: nameOf(leader.name), online: true, score: 0, penalties: 0 };
  state.players.push(player);
  state.events.push({ id: uuid(), type: "join", playerId: player.id, name: player.name, at: now });
  return build(state, random);
}
function restoreStop(checkpoint, { random = Math.random } = {}) {
  if (checkpoint?.schema !== 1 || !Array.isArray(checkpoint.players) || !checkpoint.players.length || !checkpoint.players.every((p) => idOK(p.id)) || !checkpoint.matchId || !["lobby", "drawing", "writing", "review", "results", "finished"].includes(checkpoint.phase)) throw new Error("Estado de recuperação inválido.");
  const state = clone(checkpoint);
  state.config = configuration(state.config);
  state.reviewDeadline = 0;
  if (!state.players.some((p) => p.id === state.leaderId) || new Set(state.players.map((p) => p.id)).size !== state.players.length) throw new Error("Participantes inválidos.");
  return build(state, random);
}
function build(state, random) {
  for (const p of state.players) p.ready = p.ready === true && p.online === true;
  const getPlayer = (id) => state.players.find((p) => p.id === id);
  const change = () => {
    state.version++;
  };
  const event = (type, p, now) => {
    state.events.push({ id: uuid(), type, playerId: p.id, name: p.name, at: now });
    state.events = state.events.slice(-100);
  };
  function elect(preferred, now) {
    const player = getPlayer(preferred);
    const next = player?.online ? player : state.players.find((p) => p.online) || state.players[0];
    if (next && next.id !== state.leaderId) {
      state.leaderId = next.id;
      event("leader", next, now);
      return true;
    }
    return false;
  }
  function shuffled(values) {
    const array = values.slice();
    for (let i = array.length - 1; i > 0; i--) {
      const n = Math.min(i, Math.max(0, Math.floor(random() * (i + 1))));
      [array[i], array[n]] = [array[n], array[i]];
    }
    return array;
  }
  function spin(now) {
    const letters = LETTERS.filter((l) => !state.usedLetters.includes(l));
    const choices = letters.length > 1 ? letters.filter((l) => l !== state.draw?.letter) : letters;
    state.letter = shuffled(choices)[0];
    state.draw = { id: uuid(), startedAt: now, endsAt: now + DRAW_DURATION_MS, letter: state.letter, letters, attempt: (state.draw?.attempt || 0) + 1 };
  }
  function prepareRound(now) {
    state.round++;
    state.roundId = uuid();
    state.phase = "drawing";
    state.draw = null;
    state.startedAt = state.deadline = state.stopUnlockAt = state.endedAt = state.reviewDeadline = 0;
    state.stoppedBy = null;
    state.reason = "";
    state.drafts = {};
    state.outings = {};
    state.disputes = {};
    state.votes = {};
    state.roundResults = [];
    state.commitments = {};
    spin(now);
  }
  function startRound(now) {
    state.phase = "writing";
    state.usedLetters.push(state.letter);
    const previousCategories = new Set(state.categories.map((c) => c.id));
    state.categories = shuffled(CATEGORIES).slice(0, 12);
    if (previousCategories.size === 12 && state.categories.every((c) => previousCategories.has(c.id))) {
      state.categories[11] = CATEGORIES.find((c) => !previousCategories.has(c.id));
    }
    state.startedAt = now;
    state.deadline = now + state.config.roundMs;
    state.stopUnlockAt = now + state.config.stopLockMs;
    state.endedAt = 0;
    state.reviewDeadline = 0;
    state.stoppedBy = null;
    state.reason = "";
    state.drafts = {};
    state.outings = {};
    state.disputes = {};
    state.votes = {};
    state.roundResults = [];
    state.commitments = {};
    for (const p of state.players) {
      state.drafts[p.id] = { revision: 0, salt: uuid(), answers: sanitize({}, state.categories) };
      state.outings[p.id] = [];
    }
  }
  const basic = (text) => Boolean(normalizeAnswer(text)) && normalizeAnswer(text).startsWith(state.letter);
  const answerKey = (playerId, categoryId) => playerId + ":" + categoryId;
  function answerRows(viewerId) {
    const rows = [];
    for (const p of state.players) for (const cat of state.categories) {
      const key = answerKey(p.id, cat.id), text = state.drafts[p.id]?.answers[cat.id] || "", votes = state.votes[key] || {};
      const yes = Object.values(votes).filter((v) => v === true).length, no = Object.values(votes).filter((v) => v === false).length;
      const basicValid = basic(text), disputed = Boolean(state.disputes[key]), valid = basicValid && (!disputed || no <= yes);
      rows.push({ playerId: p.id, categoryId: cat.id, text, basicValid, valid, disputed, votes: { valid: yes, invalid: no }, myVote: votes[viewerId] ?? null, points: 0, repeated: false });
    }
    const counts = /* @__PURE__ */ new Map();
    for (const row of rows) if (row.valid) {
      const k = row.categoryId + ":" + normalizeAnswer(row.text);
      counts.set(k, (counts.get(k) || 0) + 1);
    }
    for (const row of rows) if (row.valid) {
      row.repeated = counts.get(row.categoryId + ":" + normalizeAnswer(row.text)) > 1;
      row.points = row.repeated ? 5 : 10;
    }
    return rows;
  }
  function endWriting(at, reason, actorId = null) {
    state.phase = "review";
    state.endedAt = at;
    state.reviewDeadline = 0;
    state.reason = reason;
    state.stoppedBy = actorId;
  }
  function scoreRound() {
    const rows = answerRows();
    const totals = /* @__PURE__ */ new Map();
    for (const row of rows) totals.set(row.playerId, (totals.get(row.playerId) || 0) + row.points);
    state.roundResults = state.players.map((p) => {
      const points = totals.get(p.id) || 0, penalty = (state.outings[p.id] || []).length * 2, total = points - penalty;
      p.score += total;
      p.penalties += penalty;
      return { playerId: p.id, points, penalty, total };
    });
    state.phase = state.round >= state.config.rounds ? "finished" : "results";
  }
  function tick(now = Date.now()) {
    let changed = false;
    if (state.phase === "writing" && now >= state.deadline) {
      endWriting(state.deadline, "timeout");
      changed = true;
    }
    if (changed) change();
    return changed;
  }
  function dispatch(actorId, cmd, now = Date.now()) {
    tick(now);
    const bad = (error) => ({ ok: false, error, changed: false });
    if (!idOK(actorId) || !cmd || typeof cmd !== "object") return bad("Comando inválido.");
    let player = getPlayer(actorId);
    if (cmd.type === "join") {
      if (player) {
        player.online = true;
        if (state.phase === "lobby") player.ready = false;
        event("reconnect", player, now);
        if (!getPlayer(state.leaderId)?.online) elect(actorId, now);
        change();
        return { ok: true, changed: true };
      }
      if (state.phase !== "lobby") return bad("A partida já começou. Só participantes existentes podem voltar.");
      player = { id: actorId, name: nameOf(cmd.name), online: true, ready: false, score: 0, penalties: 0 };
      state.players.push(player);
      event("join", player, now);
      change();
      return { ok: true, changed: true };
    }
    if (!player) return bad("Participante não encontrado.");
    if (cmd.type === "leave" || cmd.type === "presence") {
      const online = cmd.type === "presence" && cmd.online === true;
      if (player.online !== online) event(online ? "reconnect" : "leave", player, now);
      player.online = online;
      if (!online) player.ready = false;
      if (cmd.type === "leave" && state.phase === "lobby" && state.players.length > 1) state.players = state.players.filter((p) => p.id !== actorId);
      if (!getPlayer(state.leaderId)?.online) elect(online ? actorId : null, now);
      change();
      return { ok: true, changed: true };
    }
    if (!player.online) return bad("Reconecte para continuar.");
    if (cmd.type === "remove") {
      if (state.phase !== "lobby" || actorId !== state.leaderId || cmd.playerId === actorId) return bad("Só o líder pode remover um ausente da sala.");
      const target = state.players.find((p) => p.id === cmd.playerId);
      if (!target || target.online) return bad("O jogador não está ausente.");
      state.players = state.players.filter((p) => p.id !== cmd.playerId);
      change();
      return { ok: true, changed: true };
    }
    if (cmd.type === "ready") {
      if (state.phase !== "lobby" || typeof cmd.ready !== "boolean") return bad("Confirme sua prontidão na sala antes de iniciar.");
      if (player.ready !== cmd.ready) {
        player.ready = cmd.ready;
        change();
      }
      return { ok: true, changed: true };
    }
    if (["configure", "start", "next", "rematch", "spin", "begin", "finish-review"].includes(cmd.type)) {
      if (actorId !== state.leaderId) return bad("Somente o líder pode fazer isso.");
      if (cmd.type === "finish-review") {
        if (state.phase !== "review") return bad("A revisão não está aberta.");
        if (cmd.round !== state.round || cmd.matchId !== state.matchId || cmd.roundId !== state.roundId) return bad("Rodada desatualizada.");
        scoreRound();
      } else if (["spin", "begin"].includes(cmd.type)) {
        if (state.phase !== "drawing" || !state.draw || now < state.draw.endsAt) return bad("Aguarde o sorteio terminar.");
        if (cmd.matchId !== state.matchId || cmd.roundId !== state.roundId || cmd.drawId !== state.draw.id) return bad("Sorteio desatualizado.");
        if (cmd.type === "spin") spin(now);
        else {
          if (state.players.filter((p) => p.online).length < 2) return bad("Aguarde pelo menos dois jogadores conectados.");
          startRound(now);
        }
      } else if (cmd.type === "configure") {
        if (state.phase !== "lobby") return bad("Configure antes de iniciar.");
        try {
          const config = configuration(cmd.config, state.config);
          if (JSON.stringify(config) !== JSON.stringify(state.config)) for (const p of state.players) p.ready = false;
          state.config = config;
        } catch {
          return bad("Configuração inválida.");
        }
      } else if (cmd.type === "start") {
        if (state.phase !== "lobby" || state.players.filter((p) => p.online).length < 2) return bad("Aguarde pelo menos dois jogadores conectados.");
        if (state.players.some((p) => !p.online || !p.ready)) return bad("Aguarde todos confirmarem Estou pronto.");
        prepareRound(now);
      } else if (cmd.type === "next") {
        if (state.phase !== "results") return bad("Aguarde o fim da revisão.");
        if (state.round >= state.config.rounds) state.phase = "finished";
        else prepareRound(now);
      } else {
        if (state.phase !== "finished") return bad("A partida ainda não terminou.");
        state.phase = "lobby";
        state.matchId = uuid();
        state.round = 0;
        state.roundId = null;
        state.draw = null;
        state.startedAt = state.deadline = state.stopUnlockAt = state.endedAt = state.reviewDeadline = 0;
        state.stoppedBy = null;
        state.reason = "";
        state.usedLetters = [];
        state.letter = "";
        state.categories = [];
        state.drafts = {};
        state.outings = {};
        state.commitments = {};
        state.disputes = {};
        state.votes = {};
        state.roundResults = [];
        for (const p of state.players) {
          p.score = 0;
          p.penalties = 0;
          p.ready = false;
        }
      }
      change();
      return { ok: true, changed: true };
    }
    if (cmd.round !== state.round || cmd.matchId && cmd.matchId !== state.matchId || cmd.roundId && cmd.roundId !== state.roundId) return bad("Rodada desatualizada.");
    if (cmd.type === "draft") {
      if (state.phase !== "writing") return bad("As respostas estão bloqueadas.");
      if (!Number.isSafeInteger(cmd.revision) || cmd.revision <= state.drafts[actorId]?.revision) return bad("Revisão de resposta desatualizada.");
      if (cmd.salt !== void 0 && !saltOK(cmd.salt)) return bad("Identificador privado do rascunho inválido.");
      state.drafts[actorId] = { revision: cmd.revision, salt: cmd.salt || state.drafts[actorId]?.salt || uuid(), answers: sanitize(cmd.answers, state.categories) };
      delete state.commitments[actorId];
    } else if (cmd.type === "stop") {
      if (state.phase !== "writing" || now < state.stopUnlockAt) return bad("STOP ainda não foi liberado.");
      endWriting(now, "stop", actorId);
    } else if (cmd.type === "outing") {
      const at = cmd.at ?? now;
      if (!["writing", "review"].includes(state.phase) || !Number.isFinite(at) || at < state.startedAt || at > now || at >= (state.endedAt || state.deadline)) return bad("Saída fora do preenchimento ou prazo encerrado.");
      if (typeof cmd.eventId !== "string" || !cmd.eventId || cmd.eventId.length > 128) return bad("Evento de saída inválido.");
      const outings = state.outings[actorId] ||= [];
      if (outings.includes(cmd.eventId)) return { ok: true, changed: false };
      outings.push(cmd.eventId);
    } else if (cmd.type === "dispute" || cmd.type === "vote") {
      if (state.phase !== "review") return bad("A revisão já foi encerrada.");
      if (!getPlayer(cmd.playerId) || !state.categories.some((cat) => cat.id === cmd.categoryId)) return bad("Resposta não encontrada.");
      const key = answerKey(cmd.playerId, cmd.categoryId);
      if (cmd.type === "dispute") {
        if (actorId === cmd.playerId) return bad("Você não pode contestar a própria resposta.");
        state.disputes[key] = true;
      } else {
        if (actorId === cmd.playerId) return bad("Você não pode votar na própria resposta.");
        if (!state.disputes[key] || typeof cmd.valid !== "boolean") return bad("Conteste a resposta antes de votar.");
        (state.votes[key] ||= {})[actorId] = cmd.valid;
      }
    } else return bad("Comando desconhecido.");
    change();
    return { ok: true, changed: true };
  }
  function ranking() {
    const players = state.players.map((p) => ({ id: p.id, name: p.name, score: p.score })).sort((a, b) => b.score - a.score);
    let rank = 0, previous;
    return players.map((p, i) => {
      if (p.score !== previous) rank = i + 1;
      previous = p.score;
      return { ...p, rank };
    });
  }
  function view(viewerId, now = Date.now()) {
    const publicAnswers = ["review", "results", "finished"].includes(state.phase);
    const draft = state.drafts[viewerId];
    return clone({
      version: state.version,
      matchId: state.matchId,
      phase: state.phase,
      leaderId: state.leaderId,
      config: state.config,
      round: state.round,
      roundId: state.roundId,
      draw: state.draw || null,
      letter: state.letter,
      categories: state.categories,
      usedLetters: state.usedLetters,
      startedAt: state.startedAt,
      deadline: state.deadline,
      stopUnlockAt: state.stopUnlockAt,
      endedAt: state.endedAt,
      reviewDeadline: state.reviewDeadline,
      stoppedBy: state.stoppedBy,
      reason: state.reason,
      now,
      players: state.players.map((p) => ({ ...p, roundPenalty: (state.outings[p.id] || []).length * 2, filled: state.commitments[p.id]?.filled ?? Object.values(state.drafts[p.id]?.answers || {}).filter((v) => v.trim()).length })),
      ownAnswers: draft?.answers || {},
      ownSalt: draft?.salt || "",
      ownRecoveryPending: Boolean(state.commitments[viewerId]),
      ownRevision: draft?.revision || 0,
      ownOutingIds: state.outings[viewerId] || [],
      answers: publicAnswers ? answerRows(viewerId) : [],
      roundResults: state.roundResults,
      ranking: ranking(),
      events: state.events
    });
  }
  function recoveryCheckpoint() {
    const saved = clone(state);
    if (state.phase === "writing") {
      for (const p of state.players) {
        const d = state.drafts[p.id];
        saved.commitments[p.id] = state.commitments[p.id] || { revision: d.revision, hash: draftDigest(d.answers, state.categories, d.salt), filled: Object.values(d.answers).filter(Boolean).length };
        saved.drafts[p.id] = { revision: saved.commitments[p.id].revision, answers: {} };
      }
    }
    for (const draft of Object.values(saved.drafts)) delete draft.salt;
    return saved;
  }
  function recoverDraft(actorId, cmd, now = Date.now()) {
    const commitment = state.commitments[actorId];
    if (!getPlayer(actorId) || !commitment || !saltOK(cmd.salt) || cmd.round !== state.round || cmd.matchId && cmd.matchId !== state.matchId || cmd.roundId && cmd.roundId !== state.roundId || cmd.revision !== commitment.revision || !["writing", "review"].includes(state.phase) || draftDigest(cmd.answers, state.categories, cmd.salt) !== commitment.hash) return { ok: false, error: "Rascunho não corresponde à última versão confirmada." };
    state.drafts[actorId] = { revision: cmd.revision, salt: cmd.salt, answers: sanitize(cmd.answers, state.categories) };
    delete state.commitments[actorId];
    change();
    tick(now);
    return { ok: true, changed: true };
  }
  return { dispatch, tick, view, checkpoint: () => clone(state), recoveryCheckpoint, recoverDraft, migrateLeader(id, now = Date.now()) {
    if (!getPlayer(id)?.online) return false;
    const changed = elect(id, now);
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

// supabase/functions/stop/handler.mjs
async function handleStopRequest(request, env) {
  const { url, serviceKey, createStop: createStop2, restoreStop: restoreStop2, fetch: fetcher = globalThis.fetch, now = Date.now } = env;
  const origin = request.headers.get("origin") || "";
  const allowed = !origin || origin === "https://prisma-io.netlify.app" || /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin);
  const cors = { "Access-Control-Allow-Origin": allowed ? origin || "*" : "https://prisma-io.netlify.app", "Access-Control-Allow-Headers": "authorization,apikey,content-type,x-client-info", "Access-Control-Allow-Methods": "POST, GET, OPTIONS", "Vary": "Origin", "Cache-Control": "no-store" };
  const reply = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json; charset=utf-8" } });
  if (!allowed) return reply({ error: "Origem não autorizada." }, 403);
  if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
  if (request.method === "GET") return reply({ service: "stop", version: 1, configured: Boolean(url && serviceKey) });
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
    if (!["create", "join", "sync", "command", "leave", "away"].includes(input?.action) || !/^stop-[a-z0-9]{7}$/.test(input.code || "")) return reply({ error: "Confira o código da sala." }, 400);
    if (input.action !== "sync" && !validId(input.requestId)) return reply({ error: "Identificador da ação inválido." }, 400);
    const code = input.code, actor = user.id, name = String(input.name || "Jogador").trim().slice(0, 20) || "Jogador";
    const roomRoute = "/rest/v1/prisma_rooms?code=eq." + code + "&select=*";
    const responseView = async () => {
      const rows = await api("/rest/v1/prisma_room_views?room_code=eq." + code + "&user_id=eq." + actor + "&select=version,view");
      if (!rows?.[0]) throw { status: 403, message: "Sua participação nesta sala não foi encontrada." };
      return reply({ code, ...rows[0] });
    };
    const heartbeat = input.resetReady === true ? null : await handleRoomHeartbeat({ action: input.action, code, actor, game: "stop", api, reply, responseView });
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
      let engine = input.action === "create" ? createStop2({ leader: { id: actor, name }, now: time }) : restoreStop2(row.state);
      let state = engine.checkpoint(), self = state.players.find((p) => p.id === actor), seen = { ...row?.last_seen || {} };
      if (!["create", "join"].includes(input.action) && (!self || self.left)) return reply({ error: "Você não participa desta partida. Entre pelo convite novamente." }, 403);
      if (input.action === "away" && state.phase !== "lobby") return responseView();
      if (row && row.game !== "stop") return reply({ error: "A sala pertence a outro jogo." }, 400);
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
          if (state.phase === "lobby" && (input.action === "join" || input.resetReady === true)) me.ready = false;
        }
      }
      if (input.action === "away") {
        const me = state.players.find((p) => p.id === actor);
        me.ready = false;
      }
      for (const p of state.players) {
        if (p.id === actor) continue;
        const last = Number(seen[p.id]);
        if (Number.isFinite(last) && time - last > 45e3) {
          p.online = false;
          p.ready = false;
        }
      }
      const owner = state.players.find((p) => p.id === state.leaderId);
      if (!owner?.online) {
        const next = state.players.find((p) => p.online);
        if (next) state.leaderId = next.id;
      }
      engine = restoreStop2(state);
      engine.tick(time);
      if (input.action === "command") {
        const source = input.command;
        const fields = { ready: ["ready"], remove: ["playerId"], configure: ["config"], start: [], spin: ["drawId"], begin: ["drawId"], draft: ["revision", "answers", "salt"], stop: [], outing: ["eventId", "at"], dispute: ["playerId", "categoryId"], vote: ["playerId", "categoryId", "valid"], "finish-review": [], next: [], rematch: [] };
        if (!source || !Object.hasOwn(fields, source.type)) return reply({ error: "Ação não permitida." }, 400);
        const command = { type: source.type };
        for (const key of ["matchId", "roundId", "round", ...fields[source.type]]) if (Object.hasOwn(source, key)) command[key] = source[key];
        if (!["ready", "remove", "configure", "start", "rematch"].includes(command.type)) {
          const current = engine.view(actor, time);
          if (command.matchId !== current.matchId || command.roundId !== current.roundId) return reply({ error: "A rodada mudou. Aguarde a atualização da sala." }, 409);
        }
        if (command.type === "draft" && (!command.answers || typeof command.answers !== "object" || Array.isArray(command.answers) || Object.keys(command.answers).length > 60 || Object.values(command.answers).some((v) => typeof v !== "string" || v.length > 300))) return reply({ error: "Respostas inválidas." }, 400);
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
      const outcome = await api("/rest/v1/rpc/prisma_commit_room", { method: "POST", body: { p_code: code, p_expected: row?.version ?? -1, p_game: "stop", p_actor: actor, p_state: state, p_seen: seen, p_views: views, p_request: input.action === "sync" ? null : input.requestId } });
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
Deno.serve((request) => handleStopRequest(request, { url: Deno.env.get("SUPABASE_URL"), serviceKey: keys.default || Object.values(keys).find((v) => typeof v === "string" && v.startsWith("sb_secret_")) || Deno.env.get("SUPABASE_SERVICE_ROLE_KEY"), createStop, restoreStop }));
