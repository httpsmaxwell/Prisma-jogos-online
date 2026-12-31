// @ts-nocheck
// Gerado por node scripts/build-turma-function.mjs.

// turma/catalog.mjs
var PARTY_GAMES = Object.freeze([
  ["uno", "Uno", "uno", "uno", 6, "prisma_uno_cloud_"],
  ["stop", "Stop (Adedonha)", "stop", "stop", 8, "prisma_stop_cloud_"],
  ["traco", "Traço (Gartic)", "traco", "traco", 8, "prisma_traco_cloud_"],
  ["forca", "Forca", "forca", "forca", 8, "prisma_forca_cloud_"],
  ["jogo-da-velha", "Jogo da Velha", "jogo-da-velha", "velha", 2, "prisma_jogo-da-velha_cloud_"],
  ["jogo-da-memoria", "Jogo da Memória", "jogo-da-memoria", "memoria", 2, "prisma_cloud_memoria_"],
  ["damas", "Damas", "damas", "damas", 2, "prisma_damas_cloud_"],
  ["batalha-naval", "Batalha Naval", "batalha-naval", "naval", 2, "prisma_cloud_naval_"],
  ["connect-four", "Connect Four", "connect-four", "connect", 2, "prisma_connect-four_cloud_"],
  ["xadrez", "Xadrez", "xadrez", "xadrez", 2, "prisma_xadrez_cloud_"],
  ["ludo", "Ludo", "ludo", "ludo", 4, "prisma_cloud_ludo_"],
  ["sinuca", "Sinuca", "sinuca", "sinuca", 4, "prisma_cloud_sinuca_"],
  ["sinal-duplo", "Sinal Duplo", "sinal-duplo", "sinal", 4, "prisma_cloud_sinal_"],
  ["entre-pontos", "Entre Pontos", "entre-pontos", "pontinhos", 2, "prisma_entre-pontos_cloud_"],
  ["the-mind", "The Mind", "the-mind", "mind", 4, "prisma_cloud_mind_"],
  ["blackjack", "Blackjack (21)", "blackjack", "blackjack", 2, "prisma_cloud_blackjack_"]
].map(([id2, name, path, prefix, max, storageKeyPrefix]) => Object.freeze({ id: id2, name, path: path + "/index.html", prefix, min: 2, max, storageKeyPrefix })));
var getPartyGame = (id2) => PARTY_GAMES.find((game) => game.id === id2) || null;

// turma/game.mjs
var copy = (value) => structuredClone(value);
var validId = (value) => typeof value === "string" && /^[a-f0-9-]{36}$/i.test(value);
var clean = (value) => String(value || "Jogador").trim().slice(0, 20) || "Jogador";
function createParty({ leader, now = Date.now() } = {}) {
  if (!validId(leader?.id)) throw Error("Identificação inválida.");
  return restoreParty({ schema: 1, game: "turma", version: 0, phase: "lobby", leaderId: leader.id, players: [{ id: leader.id, name: clean(leader.name), online: true, left: false }], current: null, createdAt: now });
}
function restoreParty(saved) {
  if (saved?.schema !== 1 || saved.game !== "turma" || !["lobby", "playing", "closed"].includes(saved.phase) || !Array.isArray(saved.players) || !saved.players.length || saved.players.length > 8 || saved.players.some((p) => !validId(p.id)) || new Set(saved.players.map((p) => p.id)).size !== saved.players.length || !saved.players.some((p) => p.id === saved.leaderId)) throw Error("Sala da turma inválida.");
  const state = copy(saved), available = () => state.players.filter((p) => !p.left && p.online);
  function elect() {
    if (!state.players.some((p) => p.id === state.leaderId && p.online && !p.left)) {
      const next = available()[0];
      if (next) state.leaderId = next.id;
    }
  }
  return {
    checkpoint: () => copy(state),
    view(id2, now = Date.now()) {
      const self = state.players.find((p) => p.id === id2);
      if (!self || self.left) return { game: "turma", removed: true, phase: state.phase, players: [], leaderId: state.leaderId, version: state.version, now };
      return copy({ ...state, now });
    },
    dispatch(actor, command, now = Date.now()) {
      const bad = (error) => ({ ok: false, error }), ok = () => {
        state.version++;
        return { ok: true };
      };
      if (!validId(actor) || !command || typeof command.type !== "string") return bad("Ação inválida.");
      let self = state.players.find((p) => p.id === actor);
      if (command.type === "join") {
        if (state.phase === "closed") return bad("Esta sala foi encerrada.");
        if (self) {
          self.left = false;
          self.online = true;
          self.name = clean(command.name || self.name);
          elect();
          return ok();
        }
        if (state.players.filter((p) => !p.left).length >= 8) return bad("A sala está cheia. São até oito pessoas.");
        state.players = state.players.filter((p) => !p.left);
        state.players.push({ id: actor, name: clean(command.name), online: true, left: false });
        elect();
        return ok();
      }
      if (!self || self.left) return bad("Você não participa desta sala.");
      if (command.type === "presence") {
        self.online = command.online === true;
        elect();
        return ok();
      }
      if (command.type === "leave") {
        self.left = true;
        self.online = false;
        elect();
        if (state.current?.participants?.includes(actor) || state.current?.players?.includes(actor)) {
          state.current = null;
          state.phase = "lobby";
        }
        if (state.players.every((p) => p.left)) {
          state.phase = "closed";
          state.current = null;
        }
        return ok();
      }
      if (!self.online) return bad("Reconecte para continuar.");
      if (actor !== state.leaderId) return bad("Somente o líder pode escolher o jogo.");
      if (command.type === "remove") {
        const target2 = state.players.find((p) => p.id === command.playerId && !p.left);
        if (state.phase !== "lobby" || !target2 || target2.id === actor || target2.online) return bad("Só é possível remover uma pessoa ausente antes da partida.");
        target2.left = true;
        target2.online = false;
        return ok();
      }
      if (command.type === "return") {
        state.current = null;
        state.phase = "lobby";
        return ok();
      }
      if (command.type === "launch") {
        if (state.current) return bad("Volte à sala da turma antes de escolher outro jogo.");
        const game = getPartyGame(command.game), players = state.players.filter((p) => !p.left);
        if (!game) return bad("Escolha um jogo disponível.");
        if (players.length < game.min) return bad("Convide mais uma pessoa para jogar.");
        if (players.length > game.max) return bad(game.max === 2 ? "Este jogo é para duas pessoas. Escolha um jogo para a turma." : "Este jogo aceita até " + game.max + " pessoas.");
        if (players.some((p) => !p.online)) return bad("Aguarde a turma reconectar antes de escolher o jogo.");
        const mode = game.id === "ludo" ? command.config?.mode ?? "classic" : null;
        if (game.id === "ludo" && mode !== "classic" && mode !== "quick") return bad("Escolha Clássico ou Rápido para jogar Ludo.");
        const code = game.prefix + "-" + crypto.randomUUID().replaceAll("-", "").slice(0, 7);
        state.current = { game: game.id, code, leaderId: state.leaderId, players: players.map((p) => p.id), participants: players.map((p) => p.id), revision: crypto.randomUUID(), createdAt: now };
        if (mode) state.current.mode = mode;
        state.phase = "playing";
        return ok();
      }
      return bad("Ação não permitida.");
    }
  };
}

// uno/game.mjs
var copy2 = (v) => structuredClone(v);
var uid = () => crypto.randomUUID();
var COLORS = ["red", "yellow", "green", "blue"];
var clean2 = (v) => String(v || "Jogador").trim().slice(0, 20) || "Jogador";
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
  return build({ schema: 1, game: "uno", version: 0, matchId: uid(), roundId: uid(), round: 1, phase: "lobby", leaderId: leader.id, config: { mode: "online" }, players: [{ id: leader.id, name: clean2(leader.name), online: true }], hands: {}, deck: [], discard: [], color: "red", direction: 1, turnId: null, pending: 0, pendingType: null, drawn: null, unoId: null, winnerId: null, rematchVotes: [], message: "" }, random);
}
function build(s, random) {
  for (const p of s.players) delete p.ready;
  let logAction = null;
  const player = (id2) => s.players.find((p) => p.id === id2), active = () => s.players.filter((p) => !p.left);
  function bump() {
    s.version++;
    if (!logAction || !["start", "play", "draw", "pass", "uno", "catch", "leave", "remove", "rematch"].includes(logAction.type) || logAction.type === "rematch" && s.phase !== "playing") return;
    if (s.historyMatch !== s.matchId) {
      s.history = [];
      s.historyMatch = s.matchId;
    }
    const { type: commandType, id: id2, at } = logAction, type = commandType === "rematch" ? "start" : commandType, actor = player(id2), top = s.discard.at(-1);
    let text = s.message;
    if (type === "play" && top) text = (actor?.name || "Jogador") + " jogou " + ({ skip: "bloquear", reverse: "inverter", draw2: "+2", draw4: "+4", wild: "coringa" }[top.value] || top.value) + " · " + ({ red: "vermelho", yellow: "amarelo", green: "verde", blue: "azul" }[s.color] || "") + (s.phase === "finished" ? " e venceu!" : "");
    if (type === "pass") text = (actor?.name || "Jogador") + " passou a vez.";
    const event = { seq: s.version, type, actorId: id2, text, at };
    if (type === "catch") event.targetId = logAction.targetId;
    if (type === "play" && top) event.card = copy2(top);
    (s.history ??= []).push(event);
  }
  function advance(steps2 = 1) {
    const list = active();
    let i = list.findIndex((p) => p.id === s.turnId);
    s.turnId = list[((i + steps2 * s.direction) % list.length + list.length) % list.length]?.id || null;
  }
  function take(id2, n) {
    let count = 0;
    for (let i = 0; i < n; i++) {
      if (!s.deck.length) {
        const top = s.discard.pop();
        s.deck = shuffle(s.discard, random);
        s.discard = [top];
      }
      if (!s.deck.length) break;
      (s.hands[id2] ??= []).push(s.deck.pop());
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
  function dispatch(id2, cmd, now = Date.now()) {
    logAction = cmd ? { id: id2, type: cmd.type, at: now, targetId: cmd.type === "catch" ? s.unoId : null } : null;
    const bad = (error) => ({ ok: false, error, changed: false });
    if (!cmd || typeof cmd.type !== "string") return bad("Ação inválida.");
    let p = player(id2);
    if (cmd.type === "join") {
      if (p) {
        if (p.left && s.phase !== "lobby") return bad("Você saiu desta partida. Aguarde uma nova sala.");
        p.online = true;
        p.offlineSince = null;
        p.left = false;
        bump();
        return { ok: true, changed: true };
      }
      if (s.phase !== "lobby" || active().length >= 6) return bad("A sala está cheia ou a partida já começou.");
      s.players.push({ id: id2, name: clean2(cmd.name), online: true });
      bump();
      return { ok: true, changed: true };
    }
    if (!p) return bad("Jogador não encontrado.");
    if (cmd.type === "ready") return { ok: true, changed: false };
    if (cmd.type === "presence") {
      if (p.online !== !!cmd.online) {
        p.online = !!cmd.online;
        p.offlineSince = p.online ? null : now;
        bump();
      }
      return { ok: true, changed: true };
    }
    if (cmd.type === "leave" || cmd.type === "remove") {
      if (cmd.type === "remove") {
        if (id2 !== s.leaderId) return bad("Só o líder pode encerrar a participação de um ausente.");
        const target2 = player(cmd.playerId);
        if (!target2 || target2.id === id2 || target2.online || target2.left) return bad("O jogador não está ausente.");
        if (s.phase !== "lobby" && (!Number.isFinite(target2.offlineSince) || now - target2.offlineSince < 3e4)) return bad("Aguarde 30 segundos para permitir a reconexão.");
        p = target2;
      }
      if (s.phase === "playing" && s.turnId === p.id) {
        s.drawn = null;
        advance();
      }
      if (s.unoId === p.id) s.unoId = null;
      p.online = false;
      p.left = true;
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
      if (id2 !== s.leaderId || s.phase !== "lobby") return bad("Só o líder configura a sala.");
      const config = { mode: cmd.config?.mode === "computer" ? "computer" : "online" };
      s.config = config;
      bump();
      return { ok: true, changed: true };
    }
    if (cmd.type === "start") {
      if (id2 !== s.leaderId || s.phase !== "lobby" || active().length < 2 || active().some((p2) => !p2.online)) return bad("Todos os participantes precisam estar conectados. Aguarde ou encerre a participação dos ausentes.");
      start();
      bump();
      return { ok: true, changed: true };
    }
    if (cmd.type === "rematch") {
      if (s.phase !== "finished" || p.left || !p.online) return bad("A revanche não está disponível.");
      if (!s.rematchVotes.includes(id2)) s.rematchVotes.push(id2);
      if (active().length >= 2 && active().every((p2) => p2.online && s.rematchVotes.includes(p2.id))) start();
      bump();
      return { ok: true, changed: true };
    }
    if (s.phase !== "playing" || !p.online || p.left) return bad("A partida não está disponível.");
    if (cmd.matchId !== s.matchId || cmd.roundId !== s.roundId) return bad("A jogada pertence a outra partida.");
    if (cmd.type === "uno") {
      if (s.hands[id2]?.length !== 1) return bad("Você precisa estar com uma carta.");
      if (s.unoId === id2) s.unoId = null;
      s.message = p.name + " chamou UNO!";
      bump();
      return { ok: true, changed: true };
    }
    if (cmd.type === "catch") {
      if (!s.unoId || s.unoId === id2) return bad("Não há outro jogador para denunciar.");
      take(s.unoId, 2);
      s.message = player(s.unoId).name + " esqueceu de chamar UNO e comprou duas cartas.";
      s.unoId = null;
      bump();
      return { ok: true, changed: true };
    }
    if (s.turnId !== id2) return bad("Espere sua vez.");
    if (active().some((p2) => !p2.online)) return bad("Aguardando um jogador reconectar.");
    if (cmd.type === "draw") {
      if (s.drawn) return bad("Você já comprou. Jogue a carta comprada ou passe.");
      s.unoId = null;
      const n = s.pending || 1, bought = take(id2, n);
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
        s.drawn = bought ? s.hands[id2].at(-1)?.id : null;
        s.message = bought ? p.name + " comprou uma carta." : "O monte está vazio. A vez passou.";
        if (!s.drawn || !playable(s.hands[id2].at(-1))) {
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
    const hand = s.hands[id2], i = hand.findIndex((c) => c.id === cmd.cardId), card = hand[i];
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
      s.winnerId = id2;
      s.message = p.name + " venceu!";
    } else {
      if (hand.length === 1) {
        if (cmd.uno) s.message += " UNO!";
        else s.unoId = id2;
      }
      advance(card.value === "skip" || card.value === "reverse" && active().length === 2 ? 2 : 1);
    }
    bump();
    return { ok: true, changed: true };
  }
  function view(id2, now = Date.now()) {
    const hand = copy2(s.hands[id2] || []), v = { ...copy2(s), now, hand, top: copy2(s.discard.at(-1) || null), deckCount: s.deck.length, players: active().map((p) => ({ ...copy2(p), count: s.hands[p.id]?.length || 0 })), playableIds: hand.filter((c) => playable(c) && (!s.drawn || s.drawn === c.id)).map((c) => c.id) };
    delete v.hands;
    delete v.deck;
    delete v.discard;
    return v;
  }
  return { dispatch, view, tick: () => false, checkpoint: () => copy2(s), recoveryCheckpoint: () => {
    const out = copy2(s);
    delete out.hands;
    delete out.deck;
    delete out.discard;
    out.redacted = true;
    return out;
  }, migrateLeader(id2) {
    s.leaderId = id2;
    bump();
  } };
}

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
var ROUND_CATEGORY_COUNT = 8;
var LETTERS = Object.freeze("ABCDEFGHIJKLMNOPQRSTUVWXYZ".split(""));

// stop/game.mjs
var DRAW_DURATION_MS = 4e3;
var DEFAULT_CONFIG = Object.freeze({ rounds: 3, roundMs: 12e4, stopLockMs: 3e4, categoryMode: "random", categoryIds: [] });
var normalizeAnswer = (value) => typeof value === "string" ? value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim().replace(/\s+/g, " ").toUpperCase() : "";
var clone = (value) => structuredClone(value);
var idOK = (id2) => typeof id2 === "string" && /^[\w-]{1,128}$/.test(id2);
var nameOf = (name) => typeof name === "string" && name.trim() ? name.trim().slice(0, 24) : "Jogador";
var uuid = () => globalThis.crypto.randomUUID();
var clean3 = (value) => typeof value === "string" ? value.trim().slice(0, 120) : "";
var sanitize = (answers, categories) => Object.fromEntries(categories.map((c) => [c.id, clean3(answers?.[c.id])]));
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
  const categoryMode = cfg.categoryMode ?? "random";
  const categoryIds = cfg.categoryIds ?? [];
  const validCategoryIds = Array.isArray(categoryIds) && categoryIds.length <= ROUND_CATEGORY_COUNT && categoryIds.every((id2) => typeof id2 === "string" && CATEGORIES.some((category) => category.id === id2)) && new Set(categoryIds).size === categoryIds.length;
  if (!["random", "custom"].includes(categoryMode) || !validCategoryIds || categoryMode === "custom" && categoryIds.length !== ROUND_CATEGORY_COUNT) throw new Error("Configuração inválida.");
  return { rounds: cfg.rounds, roundMs: cfg.roundMs, stopLockMs: cfg.stopLockMs, categoryMode, categoryIds: categoryMode === "custom" ? [...categoryIds] : [] };
}
function createStop({ leader, config, now = Date.now(), random = Math.random } = {}) {
  if (!idOK(leader?.id)) throw new Error("Líder inválido.");
  const state = { schema: 1, matchId: uuid(), version: 0, phase: "lobby", leaderId: leader.id, config: configuration(config), players: [], round: 0, roundId: null, draw: null, letter: "", categories: [], usedLetters: [], startedAt: 0, deadline: 0, stopUnlockAt: 0, endedAt: 0, reviewDeadline: 0, stoppedBy: null, reason: "", drafts: {}, outings: {}, disputes: {}, votes: {}, roundResults: [], commitments: {}, events: [] };
  const player = { id: leader.id, name: nameOf(leader.name), online: true, score: 0, penalties: 0 };
  state.players.push(player);
  state.events.push({ id: uuid(), type: "join", playerId: player.id, name: player.name, at: now });
  return build2(state, random);
}
function build2(state, random) {
  for (const p of state.players) delete p.ready;
  const getPlayer = (id2) => state.players.find((p) => p.id === id2);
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
  function shuffled2(values) {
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
    state.letter = shuffled2(choices)[0];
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
    if (state.config.categoryMode === "custom") {
      const selected = new Set(state.config.categoryIds);
      state.categories = CATEGORIES.filter((category) => selected.has(category.id));
    } else {
      state.categories = shuffled2(CATEGORIES).slice(0, ROUND_CATEGORY_COUNT);
      if (previousCategories.size === ROUND_CATEGORY_COUNT && state.categories.every((c) => previousCategories.has(c.id))) {
        state.categories[ROUND_CATEGORY_COUNT - 1] = CATEGORIES.find((c) => !previousCategories.has(c.id));
      }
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
        event("reconnect", player, now);
        if (!getPlayer(state.leaderId)?.online) elect(actorId, now);
        change();
        return { ok: true, changed: true };
      }
      if (state.phase !== "lobby") return bad("A partida já começou. Só participantes existentes podem voltar.");
      player = { id: actorId, name: nameOf(cmd.name), online: true, score: 0, penalties: 0 };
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
      if (cmd.type === "leave" && state.phase === "lobby" && state.players.length > 1) state.players = state.players.filter((p) => p.id !== actorId);
      if (!getPlayer(state.leaderId)?.online) elect(online ? actorId : null, now);
      change();
      return { ok: true, changed: true };
    }
    if (!player.online) return bad("Reconecte para continuar.");
    if (cmd.type === "remove") {
      if (state.phase !== "lobby" || actorId !== state.leaderId || cmd.playerId === actorId) return bad("Só o líder pode remover um ausente da sala.");
      const target2 = state.players.find((p) => p.id === cmd.playerId);
      if (!target2 || target2.online) return bad("O jogador não está ausente.");
      state.players = state.players.filter((p) => p.id !== cmd.playerId);
      change();
      return { ok: true, changed: true };
    }
    if (cmd.type === "ready") return { ok: true, changed: false };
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
          state.config = config;
        } catch {
          return bad("Configuração inválida.");
        }
      } else if (cmd.type === "start") {
        if (state.phase !== "lobby" || state.players.filter((p) => p.online).length < 2) return bad("Aguarde pelo menos dois jogadores conectados.");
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
    let rank2 = 0, previous;
    return players.map((p, i) => {
      if (p.score !== previous) rank2 = i + 1;
      previous = p.score;
      return { ...p, rank: rank2 };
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
  return { dispatch, tick, view, checkpoint: () => clone(state), recoveryCheckpoint, recoverDraft, migrateLeader(id2, now = Date.now()) {
    if (!getPlayer(id2)?.online) return false;
    const changed = elect(id2, now);
    if (changed) change();
    return changed;
  } };
}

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
  const target2 = Number.isFinite(requested) ? Math.min(30, Math.max(1, Math.floor(requested))) : 1;
  const above = candidates.filter((item) => item.difficulty >= target2);
  const band = above.length ? Math.min(...above.map((item) => item.difficulty)) : Math.max(...candidates.map((item) => item.difficulty));
  const pool = candidates.filter((item) => item.difficulty === band);
  const value = Number(random());
  return { ...pool[Math.min(pool.length - 1, Math.max(0, Math.floor((Number.isFinite(value) ? value : 0) * pool.length)))] };
}

// forca/game.mjs
var DEFAULT_CONFIG2 = Object.freeze({ rounds: 3, mode: "online" });
var MAX_ERRORS = 6;
var SOLO_LEVELS = SOLO_DIFFICULTIES;
var clone2 = (value) => structuredClone(value);
var uuid2 = () => globalThis.crypto.randomUUID();
var idOK2 = (id2) => typeof id2 === "string" && /^[\w-]{1,128}$/.test(id2);
var nameOf2 = (value) => typeof value === "string" && value.trim() ? value.trim().slice(0, 24) : "Jogador";
var normalizeWord = (value) => typeof value === "string" ? value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toUpperCase() : "";
function wordOf(value) {
  if (typeof value !== "string") return null;
  const word = value.normalize("NFC").trim().replace(/\s+/g, " ").toUpperCase(), normal = normalizeWord(word);
  if (word.length > 24 || !/^[A-Z]+(?:[ -][A-Z]+)*$/.test(normal) || normal.replace(/[^A-Z]/g, "").length < 2) return null;
  return word;
}
function configuration2(input = {}, old = DEFAULT_CONFIG2) {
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
  if (!idOK2(leader?.id)) throw new Error("Líder inválido.");
  const state = { schema: 1, game: "forca", version: 0, matchId: uuid2(), phase: "lobby", leaderId: leader.id, config: configuration2(config), players: [{ id: leader.id, name: nameOf2(leader.name), online: true, score: 0 }], round: 0, roundId: null, authorId: null, turnId: null, word: "", category: "", guessedLetters: [], wrongLetters: [], outcome: null, roundBaseScores: {}, events: [] };
  state.events.push({ id: uuid2(), type: "join", playerId: leader.id, name: nameOf2(leader.name), at: now });
  return build3(state, random);
}
function build3(state, random) {
  if (state.config.mode === "solo") {
    state.soloDifficulty = Number.isInteger(state.soloDifficulty) ? Math.max(1, Math.min(30, state.soloDifficulty)) : SOLO_LEVELS[state.config.difficulty];
    state.usedWords = Array.isArray(state.usedWords) ? state.usedWords.filter((word) => typeof word === "string") : [];
    if (state.word && !state.usedWords.includes(state.word)) state.usedWords.push(state.word);
  }
  for (const p of state.players) delete p.ready;
  const player = (id2) => state.players.find((p) => p.id === id2);
  const online = () => state.players.filter((p) => p.online);
  const guessers = () => online().filter((p) => p.id !== state.authorId);
  const change = () => {
    state.version++;
  };
  const event = (type, p, now) => {
    state.events.push({ id: uuid2(), type, playerId: p?.id || null, name: p?.name || "", at: now });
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
  function nextOnline(after, excluded = null) {
    const start = state.players.findIndex((p) => p.id === after);
    for (let offset = 1; offset <= state.players.length; offset++) {
      const next = state.players[(start + offset + state.players.length) % state.players.length];
      if (next.online && next.id !== excluded) return next.id;
    }
    return null;
  }
  const nextTurn2 = (after) => nextOnline(after, state.authorId);
  function resetPrivateRound() {
    for (const p of state.players) if (Number.isFinite(state.roundBaseScores?.[p.id])) p.score = state.roundBaseScores[p.id];
    state.roundId = uuid2();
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
    state.roundId = uuid2();
    state.phase = "choosing";
    state.word = "";
    state.category = "";
    state.guessedLetters = [];
    state.wrongLetters = [];
    state.outcome = null;
    state.turnId = null;
    state.roundBaseScores = Object.fromEntries(state.players.map((p) => [p.id, p.score]));
    state.authorId = nextOnline(state.authorId);
    if (state.config.mode === "solo") chooseSolo();
  }
  function repairPresence(now) {
    if (!player(state.leaderId)?.online) elect(null, now);
    if (!["choosing", "guessing"].includes(state.phase)) return;
    if (state.config.mode === "solo") {
      state.turnId = online()[0]?.id || null;
      return;
    }
    if (!player(state.authorId)?.online) {
      const next = player(nextOnline(state.authorId));
      if (next) {
        state.authorId = next.id;
        resetPrivateRound();
        event("word-reset", next, now);
      }
    }
    if (state.phase === "guessing" && !guessers().some((p) => p.id === state.turnId)) state.turnId = nextTurn2(state.turnId);
  }
  const roundValid = (cmd) => cmd.matchId === state.matchId && cmd.roundId === state.roundId && cmd.round === state.round;
  function dispatch(actorId, cmd, now = Date.now()) {
    const bad = (error) => ({ ok: false, error, changed: false });
    if (!idOK2(actorId) || !cmd || typeof cmd !== "object") return bad("Comando inválido.");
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
      actor = { id: actorId, name: nameOf2(cmd.name), online: true, score: 0 };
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
      const target2 = state.players.find((p) => p.id === cmd.playerId);
      if (!target2 || target2.online) return bad("O jogador não está ausente.");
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
          const config = configuration2(cmd.config, state.config);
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
        state.matchId = uuid2();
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
      state.turnId = nextTurn2(state.authorId);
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
      } else state.turnId = nextTurn2(actorId);
      event(correct ? "hit" : "miss", actor, now);
    } else return bad("Comando desconhecido.");
    change();
    return { ok: true, changed: true };
  }
  function ranking() {
    const ordered = state.players.map((p) => ({ id: p.id, name: p.name, score: p.score })).sort((a, b) => b.score - a.score);
    let rank2 = 0, last;
    return ordered.map((p, index2) => {
      if (p.score !== last) rank2 = index2 + 1;
      last = p.score;
      return { ...p, rank: rank2 };
    });
  }
  function view(viewerId, now = Date.now()) {
    const reveal = ["result", "finished"].includes(state.phase), allowed = reveal || viewerId === state.authorId;
    return clone2({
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
    const saved = clone2(state);
    if (["choosing", "guessing"].includes(saved.phase)) {
      if (saved.phase === "guessing") saved.needsWordRecovery = true;
      delete saved.word;
    }
    return saved;
  }
  return { dispatch, tick: () => false, view, checkpoint: () => clone2(state), recoveryCheckpoint, resetPrivateRound, migrateLeader(id2, now = Date.now()) {
    if (!player(id2)?.online) return false;
    const changed = elect(id2, now);
    repairPresence(now);
    if (changed) change();
    return changed;
  } };
}

// traco/words.mjs
var groups2 = [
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
var WORDS2 = Object.freeze(groups2.flatMap(([difficulty, category, list]) => list.split(" ").map((word) => Object.freeze({ word, category, difficulty }))));
function pickChoices(difficulty = "medium", used = [], random = Math.random) {
  const excluded = new Set(used);
  let pool = WORDS2.filter((w) => w.difficulty === difficulty && !excluded.has(w.word));
  if (pool.length < 3) pool = WORDS2.filter((w) => w.difficulty === difficulty);
  const result2 = [];
  pool = [...pool];
  while (result2.length < 3 && pool.length) {
    const value = Number(random());
    const index2 = Math.min(pool.length - 1, Math.max(0, Math.floor((Number.isFinite(value) ? value : 0) * pool.length)));
    result2.push({ ...pool.splice(index2, 1)[0] });
  }
  return result2;
}

// traco/game.mjs
var DEFAULT_CONFIG3 = Object.freeze({ rounds: 3, turnSeconds: 90, difficulty: "medium" });
var MIN_PLAYERS = 2;
var MAX_PLAYERS = 8;
var clone3 = (value) => structuredClone(value);
var uuid3 = () => crypto.randomUUID();
var validId2 = (value) => typeof value === "string" && /^[\w-]{1,128}$/.test(value);
var nameOf3 = (value) => typeof value === "string" && value.trim() ? value.trim().slice(0, 24) : "Jogador";
var normalizeWord2 = (value) => String(value ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toUpperCase().replace(/[^A-Z0-9]/g, "");
function configure(input = {}, old = DEFAULT_CONFIG3) {
  const value = { ...old, ...input };
  if (!Number.isInteger(value.rounds) || value.rounds < 1 || value.rounds > 5 || !Number.isInteger(value.turnSeconds) || value.turnSeconds < 45 || value.turnSeconds > 180 || !["easy", "medium", "hard"].includes(value.difficulty)) throw Error("Configuração inválida.");
  return { rounds: value.rounds, turnSeconds: value.turnSeconds, difficulty: value.difficulty };
}
function createTrace({ leader, config, now = Date.now(), random = Math.random } = {}) {
  if (!validId2(leader?.id)) throw Error("Líder inválido.");
  return build4({ schema: 1, game: "traco", version: 0, matchId: uuid3(), roundId: null, phase: "lobby", leaderId: leader.id, config: configure(config), players: [{ id: leader.id, name: nameOf3(leader.name), online: true, left: false, score: 0 }], order: [], round: 0, turn: 0, totalTurns: 0, artistId: null, deadline: 0, startedAt: 0, choices: [], word: "", category: "", strokes: [], drawingRevision: 0, chat: [], guessedIds: [], usedWords: [], outcome: null }, random);
}
function build4(state, random) {
  const player = (id2) => state.players.find((p) => p.id === id2);
  const available = () => state.players.filter((p) => p.online && !p.left);
  const guessers = () => available().filter((p) => p.id !== state.artistId);
  const change = () => {
    state.version++;
  };
  function chat(kind, actor, text) {
    state.chat.push({ id: uuid3(), playerId: actor?.id ?? null, name: actor?.name ?? "", kind, text });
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
      const index2 = i + Math.floor(unit * (state.order.length - i));
      [state.order[i], state.order[index2]] = [state.order[index2], state.order[i]];
    }
  }
  function nextTurn2(now) {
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
    state.roundId = uuid3();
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
  function choose(index2, now) {
    const choice = state.choices[index2];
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
    if (!validId2(actorId) || !cmd || typeof cmd !== "object") return bad("Ação inválida.");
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
      state.players.push({ id: actorId, name: nameOf3(cmd.name), online: true, left: false, score: 0 });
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
        nextTurn2(now);
      } else if (cmd.type === "next") {
        if (!roundValid(cmd)) return bad("A rodada mudou. Aguarde a atualização.");
        if (state.phase !== "result") return bad("Aguarde o fim do desenho.");
        nextTurn2(now);
      } else {
        if (state.phase !== "finished") return bad("A partida ainda não terminou.");
        state.matchId = uuid3();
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
        const id2 = state.strokes.at(-1)?.id;
        if (id2) state.strokes = state.strokes.filter((stroke) => stroke.id !== id2);
        state.drawingRevision++;
      } else {
        if (!Array.isArray(cmd.strokes) || !cmd.strokes.length || cmd.strokes.length > 20) return bad("Traço inválido.");
        let points = 0;
        const validated = [];
        for (const stroke of cmd.strokes) {
          if (!stroke || !validId2(stroke.id) || !/^#[a-f0-9]{6}$/i.test(stroke.color) || ![2, 5, 10, 18].includes(stroke.width) || !Array.isArray(stroke.points) || !stroke.points.length || stroke.points.length > 100) return bad("Traço inválido.");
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
      if (normalizeWord2(text) === normalizeWord2(state.word)) {
        const remaining = Math.max(0, Math.min(1, (state.deadline - now) / (state.config.turnSeconds * 1e3)));
        actor.score += 40 + Math.round(60 * remaining);
        const artist = player(state.artistId);
        if (artist) artist.score += 30;
        state.guessedIds.push(actorId);
        chat("correct", actor, "Acertou a palavra!");
        if (guessers().length && guessers().every((p) => state.guessedIds.includes(p.id))) finish("all-guessed");
      } else {
        if (normalizeWord2(text).includes(normalizeWord2(state.word))) return bad("Escreva apenas seu palpite, sem frases.");
        chat("guess", actor, text);
      }
    } else return bad("Ação desconhecida.");
    change();
    return { ok: true, changed: true };
  }
  function ranking() {
    let rank2 = 0, last;
    return [...state.players].sort((a, b) => b.score - a.score).map((p, i) => {
      if (p.score !== last) rank2 = i + 1;
      last = p.score;
      return { id: p.id, name: p.name, score: p.score, rank: rank2 };
    });
  }
  function view(viewerId, now = Date.now()) {
    const reveal = ["result", "finished"].includes(state.phase), artist = viewerId === state.artistId;
    return clone3({ schema: state.schema, version: state.version, matchId: state.matchId, roundId: state.roundId, phase: state.phase, config: state.config, players: state.players, leaderId: state.leaderId, artistId: state.artistId, round: state.round, turn: state.turn, totalTurns: state.totalTurns, deadline: state.deadline, category: state.category, maskedWord: [...state.word].map((letter) => /[A-Z]/.test(normalizeWord2(letter)) && !reveal ? null : letter), word: artist || reveal ? state.word : "", choices: artist && state.phase === "choosing" ? state.choices : [], strokes: state.strokes, drawingRevision: state.drawingRevision, chat: state.chat, guessedIds: state.guessedIds, ranking: ranking(), outcome: state.outcome, now });
  }
  return { dispatch, tick, view, checkpoint: () => clone3(state), migrateLeader(id2) {
    if (!player(id2)?.online || player(id2)?.left) return false;
    state.leaderId = id2;
    change();
    return true;
  } };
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
  for (const index2 of moves) {
    if (!Number.isInteger(index2) || board[index2] !== null || result(board)) return null;
    board[index2] = turn;
    turn = other(turn);
  }
  return { board, turn, outcome: result(board) };
}

// entre-pontos/cloud-engine.mjs
var clone4 = (value) => structuredClone(value);
var id = () => crypto.randomUUID();
function createDuel(game, { leader, config = {}, now = Date.now() } = {}) {
  const n = [4, 5, 7, 10].includes(Number(config.n)) ? Number(config.n) : 5;
  return restoreDuel({ game, leaderId: leader.id, players: [{ ...leader, online: true, left: false }], config: { n, turnLimit: config.turnLimit === 30 ? 30 : 0, hostSymbol: config.hostSymbol === "O" ? "O" : "X" }, phase: "lobby", round: 1, scores: [0, 0], draws: 0, ready: [], version: 1, createdAt: now, roundKey: id(), data: null, event: null });
}
function restoreDuel(saved) {
  const s = clone4(saved);
  const pos = (actor) => s.players.findIndex((p) => p.id === actor);
  function reset2(now) {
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
    d.last = clone4(e);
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
    checkpoint: () => clone4(s),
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
        reset2(now);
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
        s.event = { id: id(), actor, at: now, packet: { ...clone4(packet), from: p.name } };
        return ok();
      }
      if (c.type === "rematch") {
        if (s.phase !== "result" || c.roundKey !== s.roundKey) return bad("A rodada ainda não terminou.");
        if (!s.ready.includes(actor)) s.ready.push(actor);
        if (s.ready.length === 2) {
          s.round++;
          reset2(now);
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
      const i = pos(actor), names = s.players.map((p) => p.name), v = { game: s.game, phase: s.phase, players: clone4(s.players), leaderId: s.leaderId, slot: i, round: s.round, roundKey: s.roundKey, ready: clone4(s.ready), scores: clone4(s.scores), draws: s.draws, config: clone4(s.config), data: clone4(s.data), event: clone4(s.event), now };
      if (s.game === "jogo-da-velha") v.series = { names: { [symbol(0)]: names[0], [symbol(1)]: names[1] || "Jogador 2" }, wins: { [symbol(0)]: s.scores[0], [symbol(1)]: s.scores[1] }, draws: s.draws, moves: s.data?.moves || [], round: s.round };
      return v;
    }
  };
  return api;
}

// tabuleiro/damas.mjs
var diagonals = [[1, 1], [1, -1], [-1, 1], [-1, -1]];
var inside = (r, c) => r >= 0 && r < 8 && c >= 0 && c < 8;
function steps(board, from, side, capture) {
  const r = from >> 3, c = from % 8, king = Math.abs(board[from]) === 2;
  const result2 = [];
  for (const [dr, dc] of diagonals) {
    if (!king && !capture && dr !== -side) continue;
    let victim = -1;
    for (let n = 1; inside(r + n * dr, c + n * dc); n++) {
      const to = (r + n * dr) * 8 + c + n * dc, piece = board[to];
      if (piece) {
        if (!capture || piece * side > 0 || victim !== -1) break;
        victim = to;
      } else if (!capture || victim !== -1) {
        result2.push({ to, victim });
      }
      if (!king && n >= (capture ? 2 : 1)) break;
      if (!king && capture && n === 1 && victim === -1) break;
    }
  }
  return result2;
}
function chains(board, from, side) {
  return steps(board, from, side, true).flatMap(({ to, victim }) => {
    const next = board.slice();
    next[to] = next[from];
    next[from] = 0;
    next[victim] = side * 3;
    const tails = chains(next, to, side);
    return tails.length ? tails.map((t) => ({ path: [to, ...t.path], victims: [victim, ...t.victims] })) : [{ path: [to], victims: [victim] }];
  });
}
function createDamas() {
  let side = 1, quiet = 0, previous = null;
  const board = Array.from({ length: 64 }, (_, i) => ((i >> 3) + i % 8) % 2 ? i < 24 ? -1 : i >= 40 ? 1 : 0 : 0);
  const seen = /* @__PURE__ */ new Map();
  const key = () => side + ":" + board.join(",");
  seen.set(key(), 1);
  function moves() {
    const captures = [], simple = [];
    board.forEach((piece, from) => {
      if (piece * side <= 0) return;
      for (const chain of chains(board, from, side)) captures.push({ from, ...chain });
      for (const { to } of steps(board, from, side, false)) simple.push({ from, path: [to], victims: [] });
    });
    const max = Math.max(0, ...captures.map((m) => m.victims.length));
    return max ? captures.filter((m) => m.victims.length === max) : simple;
  }
  return {
    board: () => board.map((n) => n ? { side: Math.sign(n), kind: Math.abs(n) === 2 ? "dama" : "peça" } : null),
    turn: () => side,
    moves,
    play({ from, path, victims }) {
      const to = path.at(-1), piece = board[from];
      board[from] = 0;
      for (const victim of victims) board[victim] = 0;
      board[to] = to >> 3 === (side === 1 ? 0 : 7) ? side * 2 : piece;
      previous = key();
      quiet = victims.length || Math.abs(piece) === 1 ? 0 : quiet + 1;
      side = -side;
      const position = key();
      seen.set(position, (seen.get(position) || 0) + 1);
    },
    result() {
      if (!moves().length) return -side;
      if (quiet >= 40 || seen.get(key()) >= 3) return 0;
      return null;
    }
  };
}

// xadrez/vendor/chess.mjs
function rootNode(comment) {
  return comment !== null ? { comment, variations: [] } : { variations: [] };
}
function node(move2, suffix, nag, comment, variations) {
  const node2 = { move: move2, variations };
  if (suffix) {
    node2.suffix = suffix;
  }
  if (nag) {
    node2.nag = nag;
  }
  if (comment !== null) {
    node2.comment = comment;
  }
  return node2;
}
function lineToTree(...nodes) {
  const [root, ...rest] = nodes;
  let parent = root;
  for (const child of rest) {
    if (child !== null) {
      parent.variations = [child, ...child.variations];
      child.variations = [];
      parent = child;
    }
  }
  return root;
}
function pgn(headers, game) {
  if (game.marker && game.marker.comment) {
    let node2 = game.root;
    while (true) {
      const next = node2.variations[0];
      if (!next) {
        node2.comment = game.marker.comment;
        break;
      }
      node2 = next;
    }
  }
  return {
    headers,
    root: game.root,
    result: (game.marker && game.marker.result) ?? void 0
  };
}
function peg$subclass(child, parent) {
  function C() {
    this.constructor = child;
  }
  C.prototype = parent.prototype;
  child.prototype = new C();
}
function peg$SyntaxError(message, expected, found, location) {
  var self = Error.call(this, message);
  if (Object.setPrototypeOf) {
    Object.setPrototypeOf(self, peg$SyntaxError.prototype);
  }
  self.expected = expected;
  self.found = found;
  self.location = location;
  self.name = "SyntaxError";
  return self;
}
peg$subclass(peg$SyntaxError, Error);
function peg$padEnd(str, targetLength, padString) {
  padString = padString || " ";
  if (str.length > targetLength) {
    return str;
  }
  targetLength -= str.length;
  padString += padString.repeat(targetLength);
  return str + padString.slice(0, targetLength);
}
peg$SyntaxError.prototype.format = function(sources) {
  var str = "Error: " + this.message;
  if (this.location) {
    var src = null;
    var k;
    for (k = 0; k < sources.length; k++) {
      if (sources[k].source === this.location.source) {
        src = sources[k].text.split(/\r\n|\n|\r/g);
        break;
      }
    }
    var s = this.location.start;
    var offset_s = this.location.source && typeof this.location.source.offset === "function" ? this.location.source.offset(s) : s;
    var loc = this.location.source + ":" + offset_s.line + ":" + offset_s.column;
    if (src) {
      var e = this.location.end;
      var filler = peg$padEnd("", offset_s.line.toString().length, " ");
      var line = src[s.line - 1];
      var last = s.line === e.line ? e.column : line.length + 1;
      var hatLen = last - s.column || 1;
      str += "\n --> " + loc + "\n" + filler + " |\n" + offset_s.line + " | " + line + "\n" + filler + " | " + peg$padEnd("", s.column - 1, " ") + peg$padEnd("", hatLen, "^");
    } else {
      str += "\n at " + loc;
    }
  }
  return str;
};
peg$SyntaxError.buildMessage = function(expected, found) {
  var DESCRIBE_EXPECTATION_FNS = {
    literal: function(expectation) {
      return '"' + literalEscape(expectation.text) + '"';
    },
    class: function(expectation) {
      var escapedParts = expectation.parts.map(function(part) {
        return Array.isArray(part) ? classEscape(part[0]) + "-" + classEscape(part[1]) : classEscape(part);
      });
      return "[" + (expectation.inverted ? "^" : "") + escapedParts.join("") + "]";
    },
    any: function() {
      return "any character";
    },
    end: function() {
      return "end of input";
    },
    other: function(expectation) {
      return expectation.description;
    }
  };
  function hex(ch) {
    return ch.charCodeAt(0).toString(16).toUpperCase();
  }
  function literalEscape(s) {
    return s.replace(/\\/g, "\\\\").replace(/"/g, '\\"').replace(/\0/g, "\\0").replace(/\t/g, "\\t").replace(/\n/g, "\\n").replace(/\r/g, "\\r").replace(/[\x00-\x0F]/g, function(ch) {
      return "\\x0" + hex(ch);
    }).replace(/[\x10-\x1F\x7F-\x9F]/g, function(ch) {
      return "\\x" + hex(ch);
    });
  }
  function classEscape(s) {
    return s.replace(/\\/g, "\\\\").replace(/\]/g, "\\]").replace(/\^/g, "\\^").replace(/-/g, "\\-").replace(/\0/g, "\\0").replace(/\t/g, "\\t").replace(/\n/g, "\\n").replace(/\r/g, "\\r").replace(/[\x00-\x0F]/g, function(ch) {
      return "\\x0" + hex(ch);
    }).replace(/[\x10-\x1F\x7F-\x9F]/g, function(ch) {
      return "\\x" + hex(ch);
    });
  }
  function describeExpectation(expectation) {
    return DESCRIBE_EXPECTATION_FNS[expectation.type](expectation);
  }
  function describeExpected(expected2) {
    var descriptions = expected2.map(describeExpectation);
    var i, j;
    descriptions.sort();
    if (descriptions.length > 0) {
      for (i = 1, j = 1; i < descriptions.length; i++) {
        if (descriptions[i - 1] !== descriptions[i]) {
          descriptions[j] = descriptions[i];
          j++;
        }
      }
      descriptions.length = j;
    }
    switch (descriptions.length) {
      case 1:
        return descriptions[0];
      case 2:
        return descriptions[0] + " or " + descriptions[1];
      default:
        return descriptions.slice(0, -1).join(", ") + ", or " + descriptions[descriptions.length - 1];
    }
  }
  function describeFound(found2) {
    return found2 ? '"' + literalEscape(found2) + '"' : "end of input";
  }
  return "Expected " + describeExpected(expected) + " but " + describeFound(found) + " found.";
};
function peg$parse(input, options) {
  options = options !== void 0 ? options : {};
  var peg$FAILED = {};
  var peg$source = options.grammarSource;
  var peg$startRuleFunctions = { pgn: peg$parsepgn };
  var peg$startRuleFunction = peg$parsepgn;
  var peg$c0 = "[";
  var peg$c1 = '"';
  var peg$c2 = "]";
  var peg$c3 = ".";
  var peg$c4 = "O-O-O";
  var peg$c5 = "O-O";
  var peg$c6 = "0-0-0";
  var peg$c7 = "0-0";
  var peg$c8 = "$";
  var peg$c9 = "{";
  var peg$c10 = "}";
  var peg$c11 = ";";
  var peg$c12 = "(";
  var peg$c13 = ")";
  var peg$c14 = "1-0";
  var peg$c15 = "0-1";
  var peg$c16 = "1/2-1/2";
  var peg$c17 = "*";
  var peg$r0 = /^[a-zA-Z]/;
  var peg$r1 = /^[^"]/;
  var peg$r2 = /^[0-9]/;
  var peg$r3 = /^[.]/;
  var peg$r4 = /^[a-zA-Z1-8\-=]/;
  var peg$r5 = /^[+#]/;
  var peg$r6 = /^[!?]/;
  var peg$r7 = /^[^}]/;
  var peg$r8 = /^[^\r\n]/;
  var peg$r9 = /^[ \t\r\n]/;
  var peg$e0 = peg$otherExpectation("tag pair");
  var peg$e1 = peg$literalExpectation("[", false);
  var peg$e2 = peg$literalExpectation('"', false);
  var peg$e3 = peg$literalExpectation("]", false);
  var peg$e4 = peg$otherExpectation("tag name");
  var peg$e5 = peg$classExpectation([["a", "z"], ["A", "Z"]], false, false);
  var peg$e6 = peg$otherExpectation("tag value");
  var peg$e7 = peg$classExpectation(['"'], true, false);
  var peg$e8 = peg$otherExpectation("move number");
  var peg$e9 = peg$classExpectation([["0", "9"]], false, false);
  var peg$e10 = peg$literalExpectation(".", false);
  var peg$e11 = peg$classExpectation(["."], false, false);
  var peg$e12 = peg$otherExpectation("standard algebraic notation");
  var peg$e13 = peg$literalExpectation("O-O-O", false);
  var peg$e14 = peg$literalExpectation("O-O", false);
  var peg$e15 = peg$literalExpectation("0-0-0", false);
  var peg$e16 = peg$literalExpectation("0-0", false);
  var peg$e17 = peg$classExpectation([["a", "z"], ["A", "Z"], ["1", "8"], "-", "="], false, false);
  var peg$e18 = peg$classExpectation(["+", "#"], false, false);
  var peg$e19 = peg$otherExpectation("suffix annotation");
  var peg$e20 = peg$classExpectation(["!", "?"], false, false);
  var peg$e21 = peg$otherExpectation("NAG");
  var peg$e22 = peg$literalExpectation("$", false);
  var peg$e23 = peg$otherExpectation("brace comment");
  var peg$e24 = peg$literalExpectation("{", false);
  var peg$e25 = peg$classExpectation(["}"], true, false);
  var peg$e26 = peg$literalExpectation("}", false);
  var peg$e27 = peg$otherExpectation("rest of line comment");
  var peg$e28 = peg$literalExpectation(";", false);
  var peg$e29 = peg$classExpectation(["\r", "\n"], true, false);
  var peg$e30 = peg$otherExpectation("variation");
  var peg$e31 = peg$literalExpectation("(", false);
  var peg$e32 = peg$literalExpectation(")", false);
  var peg$e33 = peg$otherExpectation("game termination marker");
  var peg$e34 = peg$literalExpectation("1-0", false);
  var peg$e35 = peg$literalExpectation("0-1", false);
  var peg$e36 = peg$literalExpectation("1/2-1/2", false);
  var peg$e37 = peg$literalExpectation("*", false);
  var peg$e38 = peg$otherExpectation("whitespace");
  var peg$e39 = peg$classExpectation([" ", "	", "\r", "\n"], false, false);
  var peg$f0 = function(headers, game) {
    return pgn(headers, game);
  };
  var peg$f1 = function(tagPairs) {
    return Object.fromEntries(tagPairs);
  };
  var peg$f2 = function(tagName, tagValue) {
    return [tagName, tagValue];
  };
  var peg$f3 = function(root, marker) {
    return { root, marker };
  };
  var peg$f4 = function(comment, moves) {
    return lineToTree(rootNode(comment), ...moves.flat());
  };
  var peg$f5 = function(san, suffix, nag, comment, variations) {
    return node(san, suffix, nag, comment, variations);
  };
  var peg$f6 = function(nag) {
    return nag;
  };
  var peg$f7 = function(comment) {
    return comment.replace(/[\r\n]+/g, " ");
  };
  var peg$f8 = function(comment) {
    return comment.trim();
  };
  var peg$f9 = function(line) {
    return line;
  };
  var peg$f10 = function(result2, comment) {
    return { result: result2, comment };
  };
  var peg$currPos = options.peg$currPos | 0;
  var peg$posDetailsCache = [{ line: 1, column: 1 }];
  var peg$maxFailPos = peg$currPos;
  var peg$maxFailExpected = options.peg$maxFailExpected || [];
  var peg$silentFails = options.peg$silentFails | 0;
  var peg$result;
  if (options.startRule) {
    if (!(options.startRule in peg$startRuleFunctions)) {
      throw new Error(`Can't start parsing from rule "` + options.startRule + '".');
    }
    peg$startRuleFunction = peg$startRuleFunctions[options.startRule];
  }
  function peg$literalExpectation(text, ignoreCase) {
    return { type: "literal", text, ignoreCase };
  }
  function peg$classExpectation(parts, inverted, ignoreCase) {
    return { type: "class", parts, inverted, ignoreCase };
  }
  function peg$endExpectation() {
    return { type: "end" };
  }
  function peg$otherExpectation(description) {
    return { type: "other", description };
  }
  function peg$computePosDetails(pos) {
    var details = peg$posDetailsCache[pos];
    var p;
    if (details) {
      return details;
    } else {
      if (pos >= peg$posDetailsCache.length) {
        p = peg$posDetailsCache.length - 1;
      } else {
        p = pos;
        while (!peg$posDetailsCache[--p]) {
        }
      }
      details = peg$posDetailsCache[p];
      details = {
        line: details.line,
        column: details.column
      };
      while (p < pos) {
        if (input.charCodeAt(p) === 10) {
          details.line++;
          details.column = 1;
        } else {
          details.column++;
        }
        p++;
      }
      peg$posDetailsCache[pos] = details;
      return details;
    }
  }
  function peg$computeLocation(startPos, endPos, offset) {
    var startPosDetails = peg$computePosDetails(startPos);
    var endPosDetails = peg$computePosDetails(endPos);
    var res = {
      source: peg$source,
      start: {
        offset: startPos,
        line: startPosDetails.line,
        column: startPosDetails.column
      },
      end: {
        offset: endPos,
        line: endPosDetails.line,
        column: endPosDetails.column
      }
    };
    return res;
  }
  function peg$fail(expected) {
    if (peg$currPos < peg$maxFailPos) {
      return;
    }
    if (peg$currPos > peg$maxFailPos) {
      peg$maxFailPos = peg$currPos;
      peg$maxFailExpected = [];
    }
    peg$maxFailExpected.push(expected);
  }
  function peg$buildStructuredError(expected, found, location) {
    return new peg$SyntaxError(
      peg$SyntaxError.buildMessage(expected, found),
      expected,
      found,
      location
    );
  }
  function peg$parsepgn() {
    var s0, s1, s2;
    s0 = peg$currPos;
    s1 = peg$parsetagPairSection();
    s2 = peg$parsemoveTextSection();
    s0 = peg$f0(s1, s2);
    return s0;
  }
  function peg$parsetagPairSection() {
    var s0, s1, s2;
    s0 = peg$currPos;
    s1 = [];
    s2 = peg$parsetagPair();
    while (s2 !== peg$FAILED) {
      s1.push(s2);
      s2 = peg$parsetagPair();
    }
    s2 = peg$parse_();
    s0 = peg$f1(s1);
    return s0;
  }
  function peg$parsetagPair() {
    var s0, s2, s4, s6, s7, s8, s10;
    peg$silentFails++;
    s0 = peg$currPos;
    peg$parse_();
    if (input.charCodeAt(peg$currPos) === 91) {
      s2 = peg$c0;
      peg$currPos++;
    } else {
      s2 = peg$FAILED;
      if (peg$silentFails === 0) {
        peg$fail(peg$e1);
      }
    }
    if (s2 !== peg$FAILED) {
      peg$parse_();
      s4 = peg$parsetagName();
      if (s4 !== peg$FAILED) {
        peg$parse_();
        if (input.charCodeAt(peg$currPos) === 34) {
          s6 = peg$c1;
          peg$currPos++;
        } else {
          s6 = peg$FAILED;
          if (peg$silentFails === 0) {
            peg$fail(peg$e2);
          }
        }
        if (s6 !== peg$FAILED) {
          s7 = peg$parsetagValue();
          if (input.charCodeAt(peg$currPos) === 34) {
            s8 = peg$c1;
            peg$currPos++;
          } else {
            s8 = peg$FAILED;
            if (peg$silentFails === 0) {
              peg$fail(peg$e2);
            }
          }
          if (s8 !== peg$FAILED) {
            peg$parse_();
            if (input.charCodeAt(peg$currPos) === 93) {
              s10 = peg$c2;
              peg$currPos++;
            } else {
              s10 = peg$FAILED;
              if (peg$silentFails === 0) {
                peg$fail(peg$e3);
              }
            }
            if (s10 !== peg$FAILED) {
              s0 = peg$f2(s4, s7);
            } else {
              peg$currPos = s0;
              s0 = peg$FAILED;
            }
          } else {
            peg$currPos = s0;
            s0 = peg$FAILED;
          }
        } else {
          peg$currPos = s0;
          s0 = peg$FAILED;
        }
      } else {
        peg$currPos = s0;
        s0 = peg$FAILED;
      }
    } else {
      peg$currPos = s0;
      s0 = peg$FAILED;
    }
    peg$silentFails--;
    if (s0 === peg$FAILED) {
      if (peg$silentFails === 0) {
        peg$fail(peg$e0);
      }
    }
    return s0;
  }
  function peg$parsetagName() {
    var s0, s1, s2;
    peg$silentFails++;
    s0 = peg$currPos;
    s1 = [];
    s2 = input.charAt(peg$currPos);
    if (peg$r0.test(s2)) {
      peg$currPos++;
    } else {
      s2 = peg$FAILED;
      if (peg$silentFails === 0) {
        peg$fail(peg$e5);
      }
    }
    if (s2 !== peg$FAILED) {
      while (s2 !== peg$FAILED) {
        s1.push(s2);
        s2 = input.charAt(peg$currPos);
        if (peg$r0.test(s2)) {
          peg$currPos++;
        } else {
          s2 = peg$FAILED;
          if (peg$silentFails === 0) {
            peg$fail(peg$e5);
          }
        }
      }
    } else {
      s1 = peg$FAILED;
    }
    if (s1 !== peg$FAILED) {
      s0 = input.substring(s0, peg$currPos);
    } else {
      s0 = s1;
    }
    peg$silentFails--;
    if (s0 === peg$FAILED) {
      s1 = peg$FAILED;
      if (peg$silentFails === 0) {
        peg$fail(peg$e4);
      }
    }
    return s0;
  }
  function peg$parsetagValue() {
    var s0, s1, s2;
    peg$silentFails++;
    s0 = peg$currPos;
    s1 = [];
    s2 = input.charAt(peg$currPos);
    if (peg$r1.test(s2)) {
      peg$currPos++;
    } else {
      s2 = peg$FAILED;
      if (peg$silentFails === 0) {
        peg$fail(peg$e7);
      }
    }
    while (s2 !== peg$FAILED) {
      s1.push(s2);
      s2 = input.charAt(peg$currPos);
      if (peg$r1.test(s2)) {
        peg$currPos++;
      } else {
        s2 = peg$FAILED;
        if (peg$silentFails === 0) {
          peg$fail(peg$e7);
        }
      }
    }
    s0 = input.substring(s0, peg$currPos);
    peg$silentFails--;
    s1 = peg$FAILED;
    if (peg$silentFails === 0) {
      peg$fail(peg$e6);
    }
    return s0;
  }
  function peg$parsemoveTextSection() {
    var s0, s1, s3;
    s0 = peg$currPos;
    s1 = peg$parseline();
    peg$parse_();
    s3 = peg$parsegameTerminationMarker();
    if (s3 === peg$FAILED) {
      s3 = null;
    }
    peg$parse_();
    s0 = peg$f3(s1, s3);
    return s0;
  }
  function peg$parseline() {
    var s0, s1, s2, s3;
    s0 = peg$currPos;
    s1 = peg$parsecomment();
    if (s1 === peg$FAILED) {
      s1 = null;
    }
    s2 = [];
    s3 = peg$parsemove();
    while (s3 !== peg$FAILED) {
      s2.push(s3);
      s3 = peg$parsemove();
    }
    s0 = peg$f4(s1, s2);
    return s0;
  }
  function peg$parsemove() {
    var s0, s4, s5, s6, s7, s8, s9, s10;
    s0 = peg$currPos;
    peg$parse_();
    peg$parsemoveNumber();
    peg$parse_();
    s4 = peg$parsesan();
    if (s4 !== peg$FAILED) {
      s5 = peg$parsesuffixAnnotation();
      if (s5 === peg$FAILED) {
        s5 = null;
      }
      s6 = [];
      s7 = peg$parsenag();
      while (s7 !== peg$FAILED) {
        s6.push(s7);
        s7 = peg$parsenag();
      }
      s7 = peg$parse_();
      s8 = peg$parsecomment();
      if (s8 === peg$FAILED) {
        s8 = null;
      }
      s9 = [];
      s10 = peg$parsevariation();
      while (s10 !== peg$FAILED) {
        s9.push(s10);
        s10 = peg$parsevariation();
      }
      s0 = peg$f5(s4, s5, s6, s8, s9);
    } else {
      peg$currPos = s0;
      s0 = peg$FAILED;
    }
    return s0;
  }
  function peg$parsemoveNumber() {
    var s0, s1, s2, s3, s4, s5;
    peg$silentFails++;
    s0 = peg$currPos;
    s1 = [];
    s2 = input.charAt(peg$currPos);
    if (peg$r2.test(s2)) {
      peg$currPos++;
    } else {
      s2 = peg$FAILED;
      if (peg$silentFails === 0) {
        peg$fail(peg$e9);
      }
    }
    while (s2 !== peg$FAILED) {
      s1.push(s2);
      s2 = input.charAt(peg$currPos);
      if (peg$r2.test(s2)) {
        peg$currPos++;
      } else {
        s2 = peg$FAILED;
        if (peg$silentFails === 0) {
          peg$fail(peg$e9);
        }
      }
    }
    if (input.charCodeAt(peg$currPos) === 46) {
      s2 = peg$c3;
      peg$currPos++;
    } else {
      s2 = peg$FAILED;
      if (peg$silentFails === 0) {
        peg$fail(peg$e10);
      }
    }
    if (s2 !== peg$FAILED) {
      s3 = peg$parse_();
      s4 = [];
      s5 = input.charAt(peg$currPos);
      if (peg$r3.test(s5)) {
        peg$currPos++;
      } else {
        s5 = peg$FAILED;
        if (peg$silentFails === 0) {
          peg$fail(peg$e11);
        }
      }
      while (s5 !== peg$FAILED) {
        s4.push(s5);
        s5 = input.charAt(peg$currPos);
        if (peg$r3.test(s5)) {
          peg$currPos++;
        } else {
          s5 = peg$FAILED;
          if (peg$silentFails === 0) {
            peg$fail(peg$e11);
          }
        }
      }
      s1 = [s1, s2, s3, s4];
      s0 = s1;
    } else {
      peg$currPos = s0;
      s0 = peg$FAILED;
    }
    peg$silentFails--;
    if (s0 === peg$FAILED) {
      s1 = peg$FAILED;
      if (peg$silentFails === 0) {
        peg$fail(peg$e8);
      }
    }
    return s0;
  }
  function peg$parsesan() {
    var s0, s1, s2, s3, s4, s5;
    peg$silentFails++;
    s0 = peg$currPos;
    s1 = peg$currPos;
    if (input.substr(peg$currPos, 5) === peg$c4) {
      s2 = peg$c4;
      peg$currPos += 5;
    } else {
      s2 = peg$FAILED;
      if (peg$silentFails === 0) {
        peg$fail(peg$e13);
      }
    }
    if (s2 === peg$FAILED) {
      if (input.substr(peg$currPos, 3) === peg$c5) {
        s2 = peg$c5;
        peg$currPos += 3;
      } else {
        s2 = peg$FAILED;
        if (peg$silentFails === 0) {
          peg$fail(peg$e14);
        }
      }
      if (s2 === peg$FAILED) {
        if (input.substr(peg$currPos, 5) === peg$c6) {
          s2 = peg$c6;
          peg$currPos += 5;
        } else {
          s2 = peg$FAILED;
          if (peg$silentFails === 0) {
            peg$fail(peg$e15);
          }
        }
        if (s2 === peg$FAILED) {
          if (input.substr(peg$currPos, 3) === peg$c7) {
            s2 = peg$c7;
            peg$currPos += 3;
          } else {
            s2 = peg$FAILED;
            if (peg$silentFails === 0) {
              peg$fail(peg$e16);
            }
          }
          if (s2 === peg$FAILED) {
            s2 = peg$currPos;
            s3 = input.charAt(peg$currPos);
            if (peg$r0.test(s3)) {
              peg$currPos++;
            } else {
              s3 = peg$FAILED;
              if (peg$silentFails === 0) {
                peg$fail(peg$e5);
              }
            }
            if (s3 !== peg$FAILED) {
              s4 = [];
              s5 = input.charAt(peg$currPos);
              if (peg$r4.test(s5)) {
                peg$currPos++;
              } else {
                s5 = peg$FAILED;
                if (peg$silentFails === 0) {
                  peg$fail(peg$e17);
                }
              }
              if (s5 !== peg$FAILED) {
                while (s5 !== peg$FAILED) {
                  s4.push(s5);
                  s5 = input.charAt(peg$currPos);
                  if (peg$r4.test(s5)) {
                    peg$currPos++;
                  } else {
                    s5 = peg$FAILED;
                    if (peg$silentFails === 0) {
                      peg$fail(peg$e17);
                    }
                  }
                }
              } else {
                s4 = peg$FAILED;
              }
              if (s4 !== peg$FAILED) {
                s3 = [s3, s4];
                s2 = s3;
              } else {
                peg$currPos = s2;
                s2 = peg$FAILED;
              }
            } else {
              peg$currPos = s2;
              s2 = peg$FAILED;
            }
          }
        }
      }
    }
    if (s2 !== peg$FAILED) {
      s3 = input.charAt(peg$currPos);
      if (peg$r5.test(s3)) {
        peg$currPos++;
      } else {
        s3 = peg$FAILED;
        if (peg$silentFails === 0) {
          peg$fail(peg$e18);
        }
      }
      if (s3 === peg$FAILED) {
        s3 = null;
      }
      s2 = [s2, s3];
      s1 = s2;
    } else {
      peg$currPos = s1;
      s1 = peg$FAILED;
    }
    if (s1 !== peg$FAILED) {
      s0 = input.substring(s0, peg$currPos);
    } else {
      s0 = s1;
    }
    peg$silentFails--;
    if (s0 === peg$FAILED) {
      s1 = peg$FAILED;
      if (peg$silentFails === 0) {
        peg$fail(peg$e12);
      }
    }
    return s0;
  }
  function peg$parsesuffixAnnotation() {
    var s0, s1, s2;
    peg$silentFails++;
    s0 = peg$currPos;
    s1 = [];
    s2 = input.charAt(peg$currPos);
    if (peg$r6.test(s2)) {
      peg$currPos++;
    } else {
      s2 = peg$FAILED;
      if (peg$silentFails === 0) {
        peg$fail(peg$e20);
      }
    }
    while (s2 !== peg$FAILED) {
      s1.push(s2);
      if (s1.length >= 2) {
        s2 = peg$FAILED;
      } else {
        s2 = input.charAt(peg$currPos);
        if (peg$r6.test(s2)) {
          peg$currPos++;
        } else {
          s2 = peg$FAILED;
          if (peg$silentFails === 0) {
            peg$fail(peg$e20);
          }
        }
      }
    }
    if (s1.length < 1) {
      peg$currPos = s0;
      s0 = peg$FAILED;
    } else {
      s0 = s1;
    }
    peg$silentFails--;
    if (s0 === peg$FAILED) {
      s1 = peg$FAILED;
      if (peg$silentFails === 0) {
        peg$fail(peg$e19);
      }
    }
    return s0;
  }
  function peg$parsenag() {
    var s0, s2, s3, s4, s5;
    peg$silentFails++;
    s0 = peg$currPos;
    peg$parse_();
    if (input.charCodeAt(peg$currPos) === 36) {
      s2 = peg$c8;
      peg$currPos++;
    } else {
      s2 = peg$FAILED;
      if (peg$silentFails === 0) {
        peg$fail(peg$e22);
      }
    }
    if (s2 !== peg$FAILED) {
      s3 = peg$currPos;
      s4 = [];
      s5 = input.charAt(peg$currPos);
      if (peg$r2.test(s5)) {
        peg$currPos++;
      } else {
        s5 = peg$FAILED;
        if (peg$silentFails === 0) {
          peg$fail(peg$e9);
        }
      }
      if (s5 !== peg$FAILED) {
        while (s5 !== peg$FAILED) {
          s4.push(s5);
          s5 = input.charAt(peg$currPos);
          if (peg$r2.test(s5)) {
            peg$currPos++;
          } else {
            s5 = peg$FAILED;
            if (peg$silentFails === 0) {
              peg$fail(peg$e9);
            }
          }
        }
      } else {
        s4 = peg$FAILED;
      }
      if (s4 !== peg$FAILED) {
        s3 = input.substring(s3, peg$currPos);
      } else {
        s3 = s4;
      }
      if (s3 !== peg$FAILED) {
        s0 = peg$f6(s3);
      } else {
        peg$currPos = s0;
        s0 = peg$FAILED;
      }
    } else {
      peg$currPos = s0;
      s0 = peg$FAILED;
    }
    peg$silentFails--;
    if (s0 === peg$FAILED) {
      if (peg$silentFails === 0) {
        peg$fail(peg$e21);
      }
    }
    return s0;
  }
  function peg$parsecomment() {
    var s0;
    s0 = peg$parsebraceComment();
    if (s0 === peg$FAILED) {
      s0 = peg$parserestOfLineComment();
    }
    return s0;
  }
  function peg$parsebraceComment() {
    var s0, s1, s2, s3, s4;
    peg$silentFails++;
    s0 = peg$currPos;
    if (input.charCodeAt(peg$currPos) === 123) {
      s1 = peg$c9;
      peg$currPos++;
    } else {
      s1 = peg$FAILED;
      if (peg$silentFails === 0) {
        peg$fail(peg$e24);
      }
    }
    if (s1 !== peg$FAILED) {
      s2 = peg$currPos;
      s3 = [];
      s4 = input.charAt(peg$currPos);
      if (peg$r7.test(s4)) {
        peg$currPos++;
      } else {
        s4 = peg$FAILED;
        if (peg$silentFails === 0) {
          peg$fail(peg$e25);
        }
      }
      while (s4 !== peg$FAILED) {
        s3.push(s4);
        s4 = input.charAt(peg$currPos);
        if (peg$r7.test(s4)) {
          peg$currPos++;
        } else {
          s4 = peg$FAILED;
          if (peg$silentFails === 0) {
            peg$fail(peg$e25);
          }
        }
      }
      s2 = input.substring(s2, peg$currPos);
      if (input.charCodeAt(peg$currPos) === 125) {
        s3 = peg$c10;
        peg$currPos++;
      } else {
        s3 = peg$FAILED;
        if (peg$silentFails === 0) {
          peg$fail(peg$e26);
        }
      }
      if (s3 !== peg$FAILED) {
        s0 = peg$f7(s2);
      } else {
        peg$currPos = s0;
        s0 = peg$FAILED;
      }
    } else {
      peg$currPos = s0;
      s0 = peg$FAILED;
    }
    peg$silentFails--;
    if (s0 === peg$FAILED) {
      s1 = peg$FAILED;
      if (peg$silentFails === 0) {
        peg$fail(peg$e23);
      }
    }
    return s0;
  }
  function peg$parserestOfLineComment() {
    var s0, s1, s2, s3, s4;
    peg$silentFails++;
    s0 = peg$currPos;
    if (input.charCodeAt(peg$currPos) === 59) {
      s1 = peg$c11;
      peg$currPos++;
    } else {
      s1 = peg$FAILED;
      if (peg$silentFails === 0) {
        peg$fail(peg$e28);
      }
    }
    if (s1 !== peg$FAILED) {
      s2 = peg$currPos;
      s3 = [];
      s4 = input.charAt(peg$currPos);
      if (peg$r8.test(s4)) {
        peg$currPos++;
      } else {
        s4 = peg$FAILED;
        if (peg$silentFails === 0) {
          peg$fail(peg$e29);
        }
      }
      while (s4 !== peg$FAILED) {
        s3.push(s4);
        s4 = input.charAt(peg$currPos);
        if (peg$r8.test(s4)) {
          peg$currPos++;
        } else {
          s4 = peg$FAILED;
          if (peg$silentFails === 0) {
            peg$fail(peg$e29);
          }
        }
      }
      s2 = input.substring(s2, peg$currPos);
      s0 = peg$f8(s2);
    } else {
      peg$currPos = s0;
      s0 = peg$FAILED;
    }
    peg$silentFails--;
    if (s0 === peg$FAILED) {
      s1 = peg$FAILED;
      if (peg$silentFails === 0) {
        peg$fail(peg$e27);
      }
    }
    return s0;
  }
  function peg$parsevariation() {
    var s0, s2, s3, s5;
    peg$silentFails++;
    s0 = peg$currPos;
    peg$parse_();
    if (input.charCodeAt(peg$currPos) === 40) {
      s2 = peg$c12;
      peg$currPos++;
    } else {
      s2 = peg$FAILED;
      if (peg$silentFails === 0) {
        peg$fail(peg$e31);
      }
    }
    if (s2 !== peg$FAILED) {
      s3 = peg$parseline();
      if (s3 !== peg$FAILED) {
        peg$parse_();
        if (input.charCodeAt(peg$currPos) === 41) {
          s5 = peg$c13;
          peg$currPos++;
        } else {
          s5 = peg$FAILED;
          if (peg$silentFails === 0) {
            peg$fail(peg$e32);
          }
        }
        if (s5 !== peg$FAILED) {
          s0 = peg$f9(s3);
        } else {
          peg$currPos = s0;
          s0 = peg$FAILED;
        }
      } else {
        peg$currPos = s0;
        s0 = peg$FAILED;
      }
    } else {
      peg$currPos = s0;
      s0 = peg$FAILED;
    }
    peg$silentFails--;
    if (s0 === peg$FAILED) {
      if (peg$silentFails === 0) {
        peg$fail(peg$e30);
      }
    }
    return s0;
  }
  function peg$parsegameTerminationMarker() {
    var s0, s1, s3;
    peg$silentFails++;
    s0 = peg$currPos;
    if (input.substr(peg$currPos, 3) === peg$c14) {
      s1 = peg$c14;
      peg$currPos += 3;
    } else {
      s1 = peg$FAILED;
      if (peg$silentFails === 0) {
        peg$fail(peg$e34);
      }
    }
    if (s1 === peg$FAILED) {
      if (input.substr(peg$currPos, 3) === peg$c15) {
        s1 = peg$c15;
        peg$currPos += 3;
      } else {
        s1 = peg$FAILED;
        if (peg$silentFails === 0) {
          peg$fail(peg$e35);
        }
      }
      if (s1 === peg$FAILED) {
        if (input.substr(peg$currPos, 7) === peg$c16) {
          s1 = peg$c16;
          peg$currPos += 7;
        } else {
          s1 = peg$FAILED;
          if (peg$silentFails === 0) {
            peg$fail(peg$e36);
          }
        }
        if (s1 === peg$FAILED) {
          if (input.charCodeAt(peg$currPos) === 42) {
            s1 = peg$c17;
            peg$currPos++;
          } else {
            s1 = peg$FAILED;
            if (peg$silentFails === 0) {
              peg$fail(peg$e37);
            }
          }
        }
      }
    }
    if (s1 !== peg$FAILED) {
      peg$parse_();
      s3 = peg$parsecomment();
      if (s3 === peg$FAILED) {
        s3 = null;
      }
      s0 = peg$f10(s1, s3);
    } else {
      peg$currPos = s0;
      s0 = peg$FAILED;
    }
    peg$silentFails--;
    if (s0 === peg$FAILED) {
      s1 = peg$FAILED;
      if (peg$silentFails === 0) {
        peg$fail(peg$e33);
      }
    }
    return s0;
  }
  function peg$parse_() {
    var s0, s1;
    peg$silentFails++;
    s0 = [];
    s1 = input.charAt(peg$currPos);
    if (peg$r9.test(s1)) {
      peg$currPos++;
    } else {
      s1 = peg$FAILED;
      if (peg$silentFails === 0) {
        peg$fail(peg$e39);
      }
    }
    while (s1 !== peg$FAILED) {
      s0.push(s1);
      s1 = input.charAt(peg$currPos);
      if (peg$r9.test(s1)) {
        peg$currPos++;
      } else {
        s1 = peg$FAILED;
        if (peg$silentFails === 0) {
          peg$fail(peg$e39);
        }
      }
    }
    peg$silentFails--;
    s1 = peg$FAILED;
    if (peg$silentFails === 0) {
      peg$fail(peg$e38);
    }
    return s0;
  }
  peg$result = peg$startRuleFunction();
  if (options.peg$library) {
    return (
      /** @type {any} */
      {
        peg$result,
        peg$currPos,
        peg$FAILED,
        peg$maxFailExpected,
        peg$maxFailPos
      }
    );
  }
  if (peg$result !== peg$FAILED && peg$currPos === input.length) {
    return peg$result;
  } else {
    if (peg$result !== peg$FAILED && peg$currPos < input.length) {
      peg$fail(peg$endExpectation());
    }
    throw peg$buildStructuredError(
      peg$maxFailExpected,
      peg$maxFailPos < input.length ? input.charAt(peg$maxFailPos) : null,
      peg$maxFailPos < input.length ? peg$computeLocation(peg$maxFailPos, peg$maxFailPos + 1) : peg$computeLocation(peg$maxFailPos, peg$maxFailPos)
    );
  }
}
/**
 * @license
 * Copyright (c) 2025, Jeff Hlywa (jhlywa@gmail.com)
 * All rights reserved.
 *
 * Redistribution and use in source and binary forms, with or without
 * modification, are permitted provided that the following conditions are met:
 *
 * 1. Redistributions of source code must retain the above copyright notice,
 *    this list of conditions and the following disclaimer.
 * 2. Redistributions in binary form must reproduce the above copyright notice,
 *    this list of conditions and the following disclaimer in the documentation
 *    and/or other materials provided with the distribution.
 *
 * THIS SOFTWARE IS PROVIDED BY THE COPYRIGHT HOLDERS AND CONTRIBUTORS "AS IS"
 * AND ANY EXPRESS OR IMPLIED WARRANTIES, INCLUDING, BUT NOT LIMITED TO, THE
 * IMPLIED WARRANTIES OF MERCHANTABILITY AND FITNESS FOR A PARTICULAR PURPOSE
 * ARE DISCLAIMED. IN NO EVENT SHALL THE COPYRIGHT OWNER OR CONTRIBUTORS BE
 * LIABLE FOR ANY DIRECT, INDIRECT, INCIDENTAL, SPECIAL, EXEMPLARY, OR
 * CONSEQUENTIAL DAMAGES (INCLUDING, BUT NOT LIMITED TO, PROCUREMENT OF
 * SUBSTITUTE GOODS OR SERVICES; LOSS OF USE, DATA, OR PROFITS; OR BUSINESS
 * INTERRUPTION) HOWEVER CAUSED AND ON ANY THEORY OF LIABILITY, WHETHER IN
 * CONTRACT, STRICT LIABILITY, OR TORT (INCLUDING NEGLIGENCE OR OTHERWISE)
 * ARISING IN ANY WAY OUT OF THE USE OF THIS SOFTWARE, EVEN IF ADVISED OF THE
 * POSSIBILITY OF SUCH DAMAGE.
 */
var MASK64 = 0xffffffffffffffffn;
function rotl(x, k) {
  return (x << k | x >> 64n - k) & 0xffffffffffffffffn;
}
function wrappingMul(x, y) {
  return x * y & MASK64;
}
function xoroshiro128(state) {
  return function() {
    let s0 = BigInt(state & MASK64);
    let s1 = BigInt(state >> 64n & MASK64);
    const result2 = wrappingMul(rotl(wrappingMul(s0, 5n), 7n), 9n);
    s1 ^= s0;
    s0 = (rotl(s0, 24n) ^ s1 ^ s1 << 16n) & MASK64;
    s1 = rotl(s1, 37n);
    state = s1 << 64n | s0;
    return result2;
  };
}
var rand = xoroshiro128(0xa187eb39cdcaed8f31c4b365b102e01en);
var PIECE_KEYS = Array.from({ length: 2 }, () => Array.from({ length: 6 }, () => Array.from({ length: 128 }, () => rand())));
var EP_KEYS = Array.from({ length: 8 }, () => rand());
var CASTLING_KEYS = Array.from({ length: 16 }, () => rand());
var SIDE_KEY = rand();
var WHITE = "w";
var BLACK = "b";
var PAWN = "p";
var KNIGHT = "n";
var BISHOP = "b";
var ROOK = "r";
var QUEEN = "q";
var KING = "k";
var DEFAULT_POSITION = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";
var Move = class {
  color;
  from;
  to;
  piece;
  captured;
  promotion;
  /**
   * @deprecated This field is deprecated and will be removed in version 2.0.0.
   * Please use move descriptor functions instead: `isCapture`, `isPromotion`,
   * `isEnPassant`, `isKingsideCastle`, `isQueensideCastle`, `isCastle`, and
   * `isBigPawn`
   */
  flags;
  san;
  lan;
  before;
  after;
  constructor(chess, internal) {
    const { color, piece, from, to, flags, captured, promotion } = internal;
    const fromAlgebraic = algebraic(from);
    const toAlgebraic = algebraic(to);
    this.color = color;
    this.piece = piece;
    this.from = fromAlgebraic;
    this.to = toAlgebraic;
    this.san = chess["_moveToSan"](internal, chess["_moves"]({ legal: true }));
    this.lan = fromAlgebraic + toAlgebraic;
    this.before = chess.fen();
    chess["_makeMove"](internal);
    this.after = chess.fen();
    chess["_undoMove"]();
    this.flags = "";
    for (const flag in BITS) {
      if (BITS[flag] & flags) {
        this.flags += FLAGS[flag];
      }
    }
    if (captured) {
      this.captured = captured;
    }
    if (promotion) {
      this.promotion = promotion;
      this.lan += promotion;
    }
  }
  isCapture() {
    return this.flags.indexOf(FLAGS["CAPTURE"]) > -1;
  }
  isPromotion() {
    return this.flags.indexOf(FLAGS["PROMOTION"]) > -1;
  }
  isEnPassant() {
    return this.flags.indexOf(FLAGS["EP_CAPTURE"]) > -1;
  }
  isKingsideCastle() {
    return this.flags.indexOf(FLAGS["KSIDE_CASTLE"]) > -1;
  }
  isQueensideCastle() {
    return this.flags.indexOf(FLAGS["QSIDE_CASTLE"]) > -1;
  }
  isBigPawn() {
    return this.flags.indexOf(FLAGS["BIG_PAWN"]) > -1;
  }
};
var EMPTY = -1;
var FLAGS = {
  NORMAL: "n",
  CAPTURE: "c",
  BIG_PAWN: "b",
  EP_CAPTURE: "e",
  PROMOTION: "p",
  KSIDE_CASTLE: "k",
  QSIDE_CASTLE: "q",
  NULL_MOVE: "-"
};
var BITS = {
  NORMAL: 1,
  CAPTURE: 2,
  BIG_PAWN: 4,
  EP_CAPTURE: 8,
  PROMOTION: 16,
  KSIDE_CASTLE: 32,
  QSIDE_CASTLE: 64,
  NULL_MOVE: 128
};
var SEVEN_TAG_ROSTER = {
  Event: "?",
  Site: "?",
  Date: "????.??.??",
  Round: "?",
  White: "?",
  Black: "?",
  Result: "*"
};
var SUPLEMENTAL_TAGS = {
  WhiteTitle: null,
  BlackTitle: null,
  WhiteElo: null,
  BlackElo: null,
  WhiteUSCF: null,
  BlackUSCF: null,
  WhiteNA: null,
  BlackNA: null,
  WhiteType: null,
  BlackType: null,
  EventDate: null,
  EventSponsor: null,
  Section: null,
  Stage: null,
  Board: null,
  Opening: null,
  Variation: null,
  SubVariation: null,
  ECO: null,
  NIC: null,
  Time: null,
  UTCTime: null,
  UTCDate: null,
  TimeControl: null,
  SetUp: null,
  FEN: null,
  Termination: null,
  Annotator: null,
  Mode: null,
  PlyCount: null
};
var HEADER_TEMPLATE = {
  ...SEVEN_TAG_ROSTER,
  ...SUPLEMENTAL_TAGS
};
var Ox88 = {
  a8: 0,
  b8: 1,
  c8: 2,
  d8: 3,
  e8: 4,
  f8: 5,
  g8: 6,
  h8: 7,
  a7: 16,
  b7: 17,
  c7: 18,
  d7: 19,
  e7: 20,
  f7: 21,
  g7: 22,
  h7: 23,
  a6: 32,
  b6: 33,
  c6: 34,
  d6: 35,
  e6: 36,
  f6: 37,
  g6: 38,
  h6: 39,
  a5: 48,
  b5: 49,
  c5: 50,
  d5: 51,
  e5: 52,
  f5: 53,
  g5: 54,
  h5: 55,
  a4: 64,
  b4: 65,
  c4: 66,
  d4: 67,
  e4: 68,
  f4: 69,
  g4: 70,
  h4: 71,
  a3: 80,
  b3: 81,
  c3: 82,
  d3: 83,
  e3: 84,
  f3: 85,
  g3: 86,
  h3: 87,
  a2: 96,
  b2: 97,
  c2: 98,
  d2: 99,
  e2: 100,
  f2: 101,
  g2: 102,
  h2: 103,
  a1: 112,
  b1: 113,
  c1: 114,
  d1: 115,
  e1: 116,
  f1: 117,
  g1: 118,
  h1: 119
};
var PAWN_OFFSETS = {
  b: [16, 32, 17, 15],
  w: [-16, -32, -17, -15]
};
var PIECE_OFFSETS = {
  n: [-18, -33, -31, -14, 18, 33, 31, 14],
  b: [-17, -15, 17, 15],
  r: [-16, 1, 16, -1],
  q: [-17, -16, -15, 1, 17, 16, 15, -1],
  k: [-17, -16, -15, 1, 17, 16, 15, -1]
};
var ATTACKS = [
  20,
  0,
  0,
  0,
  0,
  0,
  0,
  24,
  0,
  0,
  0,
  0,
  0,
  0,
  20,
  0,
  0,
  20,
  0,
  0,
  0,
  0,
  0,
  24,
  0,
  0,
  0,
  0,
  0,
  20,
  0,
  0,
  0,
  0,
  20,
  0,
  0,
  0,
  0,
  24,
  0,
  0,
  0,
  0,
  20,
  0,
  0,
  0,
  0,
  0,
  0,
  20,
  0,
  0,
  0,
  24,
  0,
  0,
  0,
  20,
  0,
  0,
  0,
  0,
  0,
  0,
  0,
  0,
  20,
  0,
  0,
  24,
  0,
  0,
  20,
  0,
  0,
  0,
  0,
  0,
  0,
  0,
  0,
  0,
  0,
  20,
  2,
  24,
  2,
  20,
  0,
  0,
  0,
  0,
  0,
  0,
  0,
  0,
  0,
  0,
  0,
  2,
  53,
  56,
  53,
  2,
  0,
  0,
  0,
  0,
  0,
  0,
  24,
  24,
  24,
  24,
  24,
  24,
  56,
  0,
  56,
  24,
  24,
  24,
  24,
  24,
  24,
  0,
  0,
  0,
  0,
  0,
  0,
  2,
  53,
  56,
  53,
  2,
  0,
  0,
  0,
  0,
  0,
  0,
  0,
  0,
  0,
  0,
  0,
  20,
  2,
  24,
  2,
  20,
  0,
  0,
  0,
  0,
  0,
  0,
  0,
  0,
  0,
  0,
  20,
  0,
  0,
  24,
  0,
  0,
  20,
  0,
  0,
  0,
  0,
  0,
  0,
  0,
  0,
  20,
  0,
  0,
  0,
  24,
  0,
  0,
  0,
  20,
  0,
  0,
  0,
  0,
  0,
  0,
  20,
  0,
  0,
  0,
  0,
  24,
  0,
  0,
  0,
  0,
  20,
  0,
  0,
  0,
  0,
  20,
  0,
  0,
  0,
  0,
  0,
  24,
  0,
  0,
  0,
  0,
  0,
  20,
  0,
  0,
  20,
  0,
  0,
  0,
  0,
  0,
  0,
  24,
  0,
  0,
  0,
  0,
  0,
  0,
  20
];
var RAYS = [
  17,
  0,
  0,
  0,
  0,
  0,
  0,
  16,
  0,
  0,
  0,
  0,
  0,
  0,
  15,
  0,
  0,
  17,
  0,
  0,
  0,
  0,
  0,
  16,
  0,
  0,
  0,
  0,
  0,
  15,
  0,
  0,
  0,
  0,
  17,
  0,
  0,
  0,
  0,
  16,
  0,
  0,
  0,
  0,
  15,
  0,
  0,
  0,
  0,
  0,
  0,
  17,
  0,
  0,
  0,
  16,
  0,
  0,
  0,
  15,
  0,
  0,
  0,
  0,
  0,
  0,
  0,
  0,
  17,
  0,
  0,
  16,
  0,
  0,
  15,
  0,
  0,
  0,
  0,
  0,
  0,
  0,
  0,
  0,
  0,
  17,
  0,
  16,
  0,
  15,
  0,
  0,
  0,
  0,
  0,
  0,
  0,
  0,
  0,
  0,
  0,
  0,
  17,
  16,
  15,
  0,
  0,
  0,
  0,
  0,
  0,
  0,
  1,
  1,
  1,
  1,
  1,
  1,
  1,
  0,
  -1,
  -1,
  -1,
  -1,
  -1,
  -1,
  -1,
  0,
  0,
  0,
  0,
  0,
  0,
  0,
  -15,
  -16,
  -17,
  0,
  0,
  0,
  0,
  0,
  0,
  0,
  0,
  0,
  0,
  0,
  0,
  -15,
  0,
  -16,
  0,
  -17,
  0,
  0,
  0,
  0,
  0,
  0,
  0,
  0,
  0,
  0,
  -15,
  0,
  0,
  -16,
  0,
  0,
  -17,
  0,
  0,
  0,
  0,
  0,
  0,
  0,
  0,
  -15,
  0,
  0,
  0,
  -16,
  0,
  0,
  0,
  -17,
  0,
  0,
  0,
  0,
  0,
  0,
  -15,
  0,
  0,
  0,
  0,
  -16,
  0,
  0,
  0,
  0,
  -17,
  0,
  0,
  0,
  0,
  -15,
  0,
  0,
  0,
  0,
  0,
  -16,
  0,
  0,
  0,
  0,
  0,
  -17,
  0,
  0,
  -15,
  0,
  0,
  0,
  0,
  0,
  0,
  -16,
  0,
  0,
  0,
  0,
  0,
  0,
  -17
];
var PIECE_MASKS = { p: 1, n: 2, b: 4, r: 8, q: 16, k: 32 };
var SYMBOLS = "pnbrqkPNBRQK";
var PROMOTIONS = [KNIGHT, BISHOP, ROOK, QUEEN];
var RANK_1 = 7;
var RANK_2 = 6;
var RANK_7 = 1;
var RANK_8 = 0;
var SIDES = {
  [KING]: BITS.KSIDE_CASTLE,
  [QUEEN]: BITS.QSIDE_CASTLE
};
var ROOKS = {
  w: [
    { square: Ox88.a1, flag: BITS.QSIDE_CASTLE },
    { square: Ox88.h1, flag: BITS.KSIDE_CASTLE }
  ],
  b: [
    { square: Ox88.a8, flag: BITS.QSIDE_CASTLE },
    { square: Ox88.h8, flag: BITS.KSIDE_CASTLE }
  ]
};
var SECOND_RANK = { b: RANK_7, w: RANK_2 };
var SAN_NULLMOVE = "--";
function rank(square2) {
  return square2 >> 4;
}
function file(square2) {
  return square2 & 15;
}
function isDigit(c) {
  return "0123456789".indexOf(c) !== -1;
}
function algebraic(square2) {
  const f = file(square2);
  const r = rank(square2);
  return "abcdefgh".substring(f, f + 1) + "87654321".substring(r, r + 1);
}
function swapColor(color) {
  return color === WHITE ? BLACK : WHITE;
}
function validateFen(fen) {
  const tokens = fen.split(/\s+/);
  if (tokens.length !== 6) {
    return {
      ok: false,
      error: "Invalid FEN: must contain six space-delimited fields"
    };
  }
  const moveNumber = parseInt(tokens[5], 10);
  if (isNaN(moveNumber) || moveNumber <= 0) {
    return {
      ok: false,
      error: "Invalid FEN: move number must be a positive integer"
    };
  }
  const halfMoves = parseInt(tokens[4], 10);
  if (isNaN(halfMoves) || halfMoves < 0) {
    return {
      ok: false,
      error: "Invalid FEN: half move counter number must be a non-negative integer"
    };
  }
  if (!/^(-|[abcdefgh][36])$/.test(tokens[3])) {
    return { ok: false, error: "Invalid FEN: en-passant square is invalid" };
  }
  if (/[^kKqQ-]/.test(tokens[2])) {
    return { ok: false, error: "Invalid FEN: castling availability is invalid" };
  }
  if (!/^(w|b)$/.test(tokens[1])) {
    return { ok: false, error: "Invalid FEN: side-to-move is invalid" };
  }
  const rows = tokens[0].split("/");
  if (rows.length !== 8) {
    return {
      ok: false,
      error: "Invalid FEN: piece data does not contain 8 '/'-delimited rows"
    };
  }
  for (let i = 0; i < rows.length; i++) {
    let sumFields = 0;
    let previousWasNumber = false;
    for (let k = 0; k < rows[i].length; k++) {
      if (isDigit(rows[i][k])) {
        if (previousWasNumber) {
          return {
            ok: false,
            error: "Invalid FEN: piece data is invalid (consecutive number)"
          };
        }
        sumFields += parseInt(rows[i][k], 10);
        previousWasNumber = true;
      } else {
        if (!/^[prnbqkPRNBQK]$/.test(rows[i][k])) {
          return {
            ok: false,
            error: "Invalid FEN: piece data is invalid (invalid piece)"
          };
        }
        sumFields += 1;
        previousWasNumber = false;
      }
    }
    if (sumFields !== 8) {
      return {
        ok: false,
        error: "Invalid FEN: piece data is invalid (too many squares in rank)"
      };
    }
  }
  if (tokens[3][1] == "3" && tokens[1] == "w" || tokens[3][1] == "6" && tokens[1] == "b") {
    return { ok: false, error: "Invalid FEN: illegal en-passant square" };
  }
  const kings = [
    { color: "white", regex: /K/g },
    { color: "black", regex: /k/g }
  ];
  for (const { color, regex } of kings) {
    if (!regex.test(tokens[0])) {
      return { ok: false, error: `Invalid FEN: missing ${color} king` };
    }
    if ((tokens[0].match(regex) || []).length > 1) {
      return { ok: false, error: `Invalid FEN: too many ${color} kings` };
    }
  }
  if (Array.from(rows[0] + rows[7]).some((char) => char.toUpperCase() === "P")) {
    return {
      ok: false,
      error: "Invalid FEN: some pawns are on the edge rows"
    };
  }
  return { ok: true };
}
function getDisambiguator(move2, moves) {
  const from = move2.from;
  const to = move2.to;
  const piece = move2.piece;
  let ambiguities = 0;
  let sameRank = 0;
  let sameFile = 0;
  for (let i = 0, len = moves.length; i < len; i++) {
    const ambigFrom = moves[i].from;
    const ambigTo = moves[i].to;
    const ambigPiece = moves[i].piece;
    if (piece === ambigPiece && from !== ambigFrom && to === ambigTo) {
      ambiguities++;
      if (rank(from) === rank(ambigFrom)) {
        sameRank++;
      }
      if (file(from) === file(ambigFrom)) {
        sameFile++;
      }
    }
  }
  if (ambiguities > 0) {
    if (sameRank > 0 && sameFile > 0) {
      return algebraic(from);
    } else if (sameFile > 0) {
      return algebraic(from).charAt(1);
    } else {
      return algebraic(from).charAt(0);
    }
  }
  return "";
}
function addMove(moves, color, from, to, piece, captured = void 0, flags = BITS.NORMAL) {
  const r = rank(to);
  if (piece === PAWN && (r === RANK_1 || r === RANK_8)) {
    for (let i = 0; i < PROMOTIONS.length; i++) {
      const promotion = PROMOTIONS[i];
      moves.push({
        color,
        from,
        to,
        piece,
        captured,
        promotion,
        flags: flags | BITS.PROMOTION
      });
    }
  } else {
    moves.push({
      color,
      from,
      to,
      piece,
      captured,
      flags
    });
  }
}
function inferPieceType(san) {
  let pieceType = san.charAt(0);
  if (pieceType >= "a" && pieceType <= "h") {
    const matches = san.match(/[a-h]\d.*[a-h]\d/);
    if (matches) {
      return void 0;
    }
    return PAWN;
  }
  pieceType = pieceType.toLowerCase();
  if (pieceType === "o") {
    return KING;
  }
  return pieceType;
}
function strippedSan(move2) {
  return move2.replace(/=/, "").replace(/[+#]?[?!]*$/, "");
}
var Chess = class {
  _board = new Array(128);
  _turn = WHITE;
  _header = {};
  _kings = { w: EMPTY, b: EMPTY };
  _epSquare = -1;
  _halfMoves = 0;
  _moveNumber = 0;
  _history = [];
  _comments = {};
  _castling = { w: 0, b: 0 };
  _hash = 0n;
  // tracks number of times a position has been seen for repetition checking
  _positionCount = /* @__PURE__ */ new Map();
  constructor(fen = DEFAULT_POSITION, { skipValidation = false } = {}) {
    this.load(fen, { skipValidation });
  }
  clear({ preserveHeaders = false } = {}) {
    this._board = new Array(128);
    this._kings = { w: EMPTY, b: EMPTY };
    this._turn = WHITE;
    this._castling = { w: 0, b: 0 };
    this._epSquare = EMPTY;
    this._halfMoves = 0;
    this._moveNumber = 1;
    this._history = [];
    this._comments = {};
    this._header = preserveHeaders ? this._header : { ...HEADER_TEMPLATE };
    this._hash = this._computeHash();
    this._positionCount = /* @__PURE__ */ new Map();
    this._header["SetUp"] = null;
    this._header["FEN"] = null;
  }
  load(fen, { skipValidation = false, preserveHeaders = false } = {}) {
    let tokens = fen.split(/\s+/);
    if (tokens.length >= 2 && tokens.length < 6) {
      const adjustments = ["-", "-", "0", "1"];
      fen = tokens.concat(adjustments.slice(-(6 - tokens.length))).join(" ");
    }
    tokens = fen.split(/\s+/);
    if (!skipValidation) {
      const { ok, error } = validateFen(fen);
      if (!ok) {
        throw new Error(error);
      }
    }
    const position = tokens[0];
    let square2 = 0;
    this.clear({ preserveHeaders });
    for (let i = 0; i < position.length; i++) {
      const piece = position.charAt(i);
      if (piece === "/") {
        square2 += 8;
      } else if (isDigit(piece)) {
        square2 += parseInt(piece, 10);
      } else {
        const color = piece < "a" ? WHITE : BLACK;
        this._put({ type: piece.toLowerCase(), color }, algebraic(square2));
        square2++;
      }
    }
    this._turn = tokens[1];
    if (tokens[2].indexOf("K") > -1) {
      this._castling.w |= BITS.KSIDE_CASTLE;
    }
    if (tokens[2].indexOf("Q") > -1) {
      this._castling.w |= BITS.QSIDE_CASTLE;
    }
    if (tokens[2].indexOf("k") > -1) {
      this._castling.b |= BITS.KSIDE_CASTLE;
    }
    if (tokens[2].indexOf("q") > -1) {
      this._castling.b |= BITS.QSIDE_CASTLE;
    }
    this._epSquare = tokens[3] === "-" ? EMPTY : Ox88[tokens[3]];
    this._halfMoves = parseInt(tokens[4], 10);
    this._moveNumber = parseInt(tokens[5], 10);
    this._hash = this._computeHash();
    this._updateSetup(fen);
    this._incPositionCount();
  }
  fen({ forceEnpassantSquare = false } = {}) {
    let empty = 0;
    let fen = "";
    for (let i = Ox88.a8; i <= Ox88.h1; i++) {
      if (this._board[i]) {
        if (empty > 0) {
          fen += empty;
          empty = 0;
        }
        const { color, type: piece } = this._board[i];
        fen += color === WHITE ? piece.toUpperCase() : piece.toLowerCase();
      } else {
        empty++;
      }
      if (i + 1 & 136) {
        if (empty > 0) {
          fen += empty;
        }
        if (i !== Ox88.h1) {
          fen += "/";
        }
        empty = 0;
        i += 8;
      }
    }
    let castling = "";
    if (this._castling[WHITE] & BITS.KSIDE_CASTLE) {
      castling += "K";
    }
    if (this._castling[WHITE] & BITS.QSIDE_CASTLE) {
      castling += "Q";
    }
    if (this._castling[BLACK] & BITS.KSIDE_CASTLE) {
      castling += "k";
    }
    if (this._castling[BLACK] & BITS.QSIDE_CASTLE) {
      castling += "q";
    }
    castling = castling || "-";
    let epSquare = "-";
    if (this._epSquare !== EMPTY) {
      if (forceEnpassantSquare) {
        epSquare = algebraic(this._epSquare);
      } else {
        const bigPawnSquare = this._epSquare + (this._turn === WHITE ? 16 : -16);
        const squares = [bigPawnSquare + 1, bigPawnSquare - 1];
        for (const square2 of squares) {
          if (square2 & 136) {
            continue;
          }
          const color = this._turn;
          if (this._board[square2]?.color === color && this._board[square2]?.type === PAWN) {
            this._makeMove({
              color,
              from: square2,
              to: this._epSquare,
              piece: PAWN,
              captured: PAWN,
              flags: BITS.EP_CAPTURE
            });
            const isLegal = !this._isKingAttacked(color);
            this._undoMove();
            if (isLegal) {
              epSquare = algebraic(this._epSquare);
              break;
            }
          }
        }
      }
    }
    return [
      fen,
      this._turn,
      castling,
      epSquare,
      this._halfMoves,
      this._moveNumber
    ].join(" ");
  }
  _pieceKey(i) {
    if (!this._board[i]) {
      return 0n;
    }
    const { color, type } = this._board[i];
    const colorIndex = {
      w: 0,
      b: 1
    }[color];
    const typeIndex = {
      p: 0,
      n: 1,
      b: 2,
      r: 3,
      q: 4,
      k: 5
    }[type];
    return PIECE_KEYS[colorIndex][typeIndex][i];
  }
  _epKey() {
    return this._epSquare === EMPTY ? 0n : EP_KEYS[this._epSquare & 7];
  }
  _castlingKey() {
    const index2 = this._castling.w >> 5 | this._castling.b >> 3;
    return CASTLING_KEYS[index2];
  }
  _computeHash() {
    let hash = 0n;
    for (let i = Ox88.a8; i <= Ox88.h1; i++) {
      if (i & 136) {
        i += 7;
        continue;
      }
      if (this._board[i]) {
        hash ^= this._pieceKey(i);
      }
    }
    hash ^= this._epKey();
    hash ^= this._castlingKey();
    if (this._turn === "b") {
      hash ^= SIDE_KEY;
    }
    return hash;
  }
  /*
   * Called when the initial board setup is changed with put() or remove().
   * modifies the SetUp and FEN properties of the header object. If the FEN
   * is equal to the default position, the SetUp and FEN are deleted the setup
   * is only updated if history.length is zero, ie moves haven't been made.
   */
  _updateSetup(fen) {
    if (this._history.length > 0)
      return;
    if (fen !== DEFAULT_POSITION) {
      this._header["SetUp"] = "1";
      this._header["FEN"] = fen;
    } else {
      this._header["SetUp"] = null;
      this._header["FEN"] = null;
    }
  }
  reset() {
    this.load(DEFAULT_POSITION);
  }
  get(square2) {
    return this._board[Ox88[square2]];
  }
  findPiece(piece) {
    const squares = [];
    for (let i = Ox88.a8; i <= Ox88.h1; i++) {
      if (i & 136) {
        i += 7;
        continue;
      }
      if (!this._board[i] || this._board[i]?.color !== piece.color) {
        continue;
      }
      if (this._board[i].color === piece.color && this._board[i].type === piece.type) {
        squares.push(algebraic(i));
      }
    }
    return squares;
  }
  put({ type, color }, square2) {
    if (this._put({ type, color }, square2)) {
      this._updateCastlingRights();
      this._updateEnPassantSquare();
      this._updateSetup(this.fen());
      return true;
    }
    return false;
  }
  _set(sq, piece) {
    this._hash ^= this._pieceKey(sq);
    this._board[sq] = piece;
    this._hash ^= this._pieceKey(sq);
  }
  _put({ type, color }, square2) {
    if (SYMBOLS.indexOf(type.toLowerCase()) === -1) {
      return false;
    }
    if (!(square2 in Ox88)) {
      return false;
    }
    const sq = Ox88[square2];
    if (type == KING && !(this._kings[color] == EMPTY || this._kings[color] == sq)) {
      return false;
    }
    const currentPieceOnSquare = this._board[sq];
    if (currentPieceOnSquare && currentPieceOnSquare.type === KING) {
      this._kings[currentPieceOnSquare.color] = EMPTY;
    }
    this._set(sq, { type, color });
    if (type === KING) {
      this._kings[color] = sq;
    }
    return true;
  }
  _clear(sq) {
    this._hash ^= this._pieceKey(sq);
    delete this._board[sq];
  }
  remove(square2) {
    const piece = this.get(square2);
    this._clear(Ox88[square2]);
    if (piece && piece.type === KING) {
      this._kings[piece.color] = EMPTY;
    }
    this._updateCastlingRights();
    this._updateEnPassantSquare();
    this._updateSetup(this.fen());
    return piece;
  }
  _updateCastlingRights() {
    this._hash ^= this._castlingKey();
    const whiteKingInPlace = this._board[Ox88.e1]?.type === KING && this._board[Ox88.e1]?.color === WHITE;
    const blackKingInPlace = this._board[Ox88.e8]?.type === KING && this._board[Ox88.e8]?.color === BLACK;
    if (!whiteKingInPlace || this._board[Ox88.a1]?.type !== ROOK || this._board[Ox88.a1]?.color !== WHITE) {
      this._castling.w &= -65;
    }
    if (!whiteKingInPlace || this._board[Ox88.h1]?.type !== ROOK || this._board[Ox88.h1]?.color !== WHITE) {
      this._castling.w &= -33;
    }
    if (!blackKingInPlace || this._board[Ox88.a8]?.type !== ROOK || this._board[Ox88.a8]?.color !== BLACK) {
      this._castling.b &= -65;
    }
    if (!blackKingInPlace || this._board[Ox88.h8]?.type !== ROOK || this._board[Ox88.h8]?.color !== BLACK) {
      this._castling.b &= -33;
    }
    this._hash ^= this._castlingKey();
  }
  _updateEnPassantSquare() {
    if (this._epSquare === EMPTY) {
      return;
    }
    const startSquare = this._epSquare + (this._turn === WHITE ? -16 : 16);
    const currentSquare = this._epSquare + (this._turn === WHITE ? 16 : -16);
    const attackers = [currentSquare + 1, currentSquare - 1];
    if (this._board[startSquare] !== null || this._board[this._epSquare] !== null || this._board[currentSquare]?.color !== swapColor(this._turn) || this._board[currentSquare]?.type !== PAWN) {
      this._hash ^= this._epKey();
      this._epSquare = EMPTY;
      return;
    }
    const canCapture = (square2) => !(square2 & 136) && this._board[square2]?.color === this._turn && this._board[square2]?.type === PAWN;
    if (!attackers.some(canCapture)) {
      this._hash ^= this._epKey();
      this._epSquare = EMPTY;
    }
  }
  _attacked(color, square2, verbose) {
    const attackers = [];
    for (let i = Ox88.a8; i <= Ox88.h1; i++) {
      if (i & 136) {
        i += 7;
        continue;
      }
      if (this._board[i] === void 0 || this._board[i].color !== color) {
        continue;
      }
      const piece = this._board[i];
      const difference = i - square2;
      if (difference === 0) {
        continue;
      }
      const index2 = difference + 119;
      if (ATTACKS[index2] & PIECE_MASKS[piece.type]) {
        if (piece.type === PAWN) {
          if (difference > 0 && piece.color === WHITE || difference <= 0 && piece.color === BLACK) {
            if (!verbose) {
              return true;
            } else {
              attackers.push(algebraic(i));
            }
          }
          continue;
        }
        if (piece.type === "n" || piece.type === "k") {
          if (!verbose) {
            return true;
          } else {
            attackers.push(algebraic(i));
            continue;
          }
        }
        const offset = RAYS[index2];
        let j = i + offset;
        let blocked = false;
        while (j !== square2) {
          if (this._board[j] != null) {
            blocked = true;
            break;
          }
          j += offset;
        }
        if (!blocked) {
          if (!verbose) {
            return true;
          } else {
            attackers.push(algebraic(i));
            continue;
          }
        }
      }
    }
    if (verbose) {
      return attackers;
    } else {
      return false;
    }
  }
  attackers(square2, attackedBy) {
    if (!attackedBy) {
      return this._attacked(this._turn, Ox88[square2], true);
    } else {
      return this._attacked(attackedBy, Ox88[square2], true);
    }
  }
  _isKingAttacked(color) {
    const square2 = this._kings[color];
    return square2 === -1 ? false : this._attacked(swapColor(color), square2);
  }
  hash() {
    return this._hash.toString(16);
  }
  isAttacked(square2, attackedBy) {
    return this._attacked(attackedBy, Ox88[square2]);
  }
  isCheck() {
    return this._isKingAttacked(this._turn);
  }
  inCheck() {
    return this.isCheck();
  }
  isCheckmate() {
    return this.isCheck() && this._moves().length === 0;
  }
  isStalemate() {
    return !this.isCheck() && this._moves().length === 0;
  }
  isInsufficientMaterial() {
    const pieces = {
      b: 0,
      n: 0,
      r: 0,
      q: 0,
      k: 0,
      p: 0
    };
    const bishops = [];
    let numPieces = 0;
    let squareColor = 0;
    for (let i = Ox88.a8; i <= Ox88.h1; i++) {
      squareColor = (squareColor + 1) % 2;
      if (i & 136) {
        i += 7;
        continue;
      }
      const piece = this._board[i];
      if (piece) {
        pieces[piece.type] = piece.type in pieces ? pieces[piece.type] + 1 : 1;
        if (piece.type === BISHOP) {
          bishops.push(squareColor);
        }
        numPieces++;
      }
    }
    if (numPieces === 2) {
      return true;
    } else if (
      // k vs. kn .... or .... k vs. kb
      numPieces === 3 && (pieces[BISHOP] === 1 || pieces[KNIGHT] === 1)
    ) {
      return true;
    } else if (numPieces === pieces[BISHOP] + 2) {
      let sum = 0;
      const len = bishops.length;
      for (let i = 0; i < len; i++) {
        sum += bishops[i];
      }
      if (sum === 0 || sum === len) {
        return true;
      }
    }
    return false;
  }
  isThreefoldRepetition() {
    return this._getPositionCount(this._hash) >= 3;
  }
  isDrawByFiftyMoves() {
    return this._halfMoves >= 100;
  }
  isDraw() {
    return this.isDrawByFiftyMoves() || this.isStalemate() || this.isInsufficientMaterial() || this.isThreefoldRepetition();
  }
  isGameOver() {
    return this.isCheckmate() || this.isDraw();
  }
  moves({ verbose = false, square: square2 = void 0, piece = void 0 } = {}) {
    const moves = this._moves({ square: square2, piece });
    if (verbose) {
      return moves.map((move2) => new Move(this, move2));
    } else {
      return moves.map((move2) => this._moveToSan(move2, moves));
    }
  }
  _moves({ legal = true, piece = void 0, square: square2 = void 0 } = {}) {
    const forSquare = square2 ? square2.toLowerCase() : void 0;
    const forPiece = piece?.toLowerCase();
    const moves = [];
    const us = this._turn;
    const them = swapColor(us);
    let firstSquare = Ox88.a8;
    let lastSquare = Ox88.h1;
    let singleSquare = false;
    if (forSquare) {
      if (!(forSquare in Ox88)) {
        return [];
      } else {
        firstSquare = lastSquare = Ox88[forSquare];
        singleSquare = true;
      }
    }
    for (let from = firstSquare; from <= lastSquare; from++) {
      if (from & 136) {
        from += 7;
        continue;
      }
      if (!this._board[from] || this._board[from].color === them) {
        continue;
      }
      const { type } = this._board[from];
      let to;
      if (type === PAWN) {
        if (forPiece && forPiece !== type)
          continue;
        to = from + PAWN_OFFSETS[us][0];
        if (!this._board[to]) {
          addMove(moves, us, from, to, PAWN);
          to = from + PAWN_OFFSETS[us][1];
          if (SECOND_RANK[us] === rank(from) && !this._board[to]) {
            addMove(moves, us, from, to, PAWN, void 0, BITS.BIG_PAWN);
          }
        }
        for (let j = 2; j < 4; j++) {
          to = from + PAWN_OFFSETS[us][j];
          if (to & 136)
            continue;
          if (this._board[to]?.color === them) {
            addMove(moves, us, from, to, PAWN, this._board[to].type, BITS.CAPTURE);
          } else if (to === this._epSquare) {
            addMove(moves, us, from, to, PAWN, PAWN, BITS.EP_CAPTURE);
          }
        }
      } else {
        if (forPiece && forPiece !== type)
          continue;
        for (let j = 0, len = PIECE_OFFSETS[type].length; j < len; j++) {
          const offset = PIECE_OFFSETS[type][j];
          to = from;
          while (true) {
            to += offset;
            if (to & 136)
              break;
            if (!this._board[to]) {
              addMove(moves, us, from, to, type);
            } else {
              if (this._board[to].color === us)
                break;
              addMove(moves, us, from, to, type, this._board[to].type, BITS.CAPTURE);
              break;
            }
            if (type === KNIGHT || type === KING)
              break;
          }
        }
      }
    }
    if (forPiece === void 0 || forPiece === KING) {
      if (!singleSquare || lastSquare === this._kings[us]) {
        if (this._castling[us] & BITS.KSIDE_CASTLE) {
          const castlingFrom = this._kings[us];
          const castlingTo = castlingFrom + 2;
          if (!this._board[castlingFrom + 1] && !this._board[castlingTo] && !this._attacked(them, this._kings[us]) && !this._attacked(them, castlingFrom + 1) && !this._attacked(them, castlingTo)) {
            addMove(moves, us, this._kings[us], castlingTo, KING, void 0, BITS.KSIDE_CASTLE);
          }
        }
        if (this._castling[us] & BITS.QSIDE_CASTLE) {
          const castlingFrom = this._kings[us];
          const castlingTo = castlingFrom - 2;
          if (!this._board[castlingFrom - 1] && !this._board[castlingFrom - 2] && !this._board[castlingFrom - 3] && !this._attacked(them, this._kings[us]) && !this._attacked(them, castlingFrom - 1) && !this._attacked(them, castlingTo)) {
            addMove(moves, us, this._kings[us], castlingTo, KING, void 0, BITS.QSIDE_CASTLE);
          }
        }
      }
    }
    if (!legal || this._kings[us] === -1) {
      return moves;
    }
    const legalMoves2 = [];
    for (let i = 0, len = moves.length; i < len; i++) {
      this._makeMove(moves[i]);
      if (!this._isKingAttacked(us)) {
        legalMoves2.push(moves[i]);
      }
      this._undoMove();
    }
    return legalMoves2;
  }
  move(move2, { strict = false } = {}) {
    let moveObj = null;
    if (typeof move2 === "string") {
      moveObj = this._moveFromSan(move2, strict);
    } else if (move2 === null) {
      moveObj = this._moveFromSan(SAN_NULLMOVE, strict);
    } else if (typeof move2 === "object") {
      const moves = this._moves();
      for (let i = 0, len = moves.length; i < len; i++) {
        if (move2.from === algebraic(moves[i].from) && move2.to === algebraic(moves[i].to) && (!("promotion" in moves[i]) || move2.promotion === moves[i].promotion)) {
          moveObj = moves[i];
          break;
        }
      }
    }
    if (!moveObj) {
      if (typeof move2 === "string") {
        throw new Error(`Invalid move: ${move2}`);
      } else {
        throw new Error(`Invalid move: ${JSON.stringify(move2)}`);
      }
    }
    if (this.isCheck() && moveObj.flags & BITS.NULL_MOVE) {
      throw new Error("Null move not allowed when in check");
    }
    const prettyMove = new Move(this, moveObj);
    this._makeMove(moveObj);
    this._incPositionCount();
    return prettyMove;
  }
  _push(move2) {
    this._history.push({
      move: move2,
      kings: { b: this._kings.b, w: this._kings.w },
      turn: this._turn,
      castling: { b: this._castling.b, w: this._castling.w },
      epSquare: this._epSquare,
      halfMoves: this._halfMoves,
      moveNumber: this._moveNumber
    });
  }
  _movePiece(from, to) {
    this._hash ^= this._pieceKey(from);
    this._board[to] = this._board[from];
    delete this._board[from];
    this._hash ^= this._pieceKey(to);
  }
  _makeMove(move2) {
    const us = this._turn;
    const them = swapColor(us);
    this._push(move2);
    if (move2.flags & BITS.NULL_MOVE) {
      if (us === BLACK) {
        this._moveNumber++;
      }
      this._halfMoves++;
      this._turn = them;
      this._epSquare = EMPTY;
      return;
    }
    this._hash ^= this._epKey();
    this._hash ^= this._castlingKey();
    if (move2.captured) {
      this._hash ^= this._pieceKey(move2.to);
    }
    this._movePiece(move2.from, move2.to);
    if (move2.flags & BITS.EP_CAPTURE) {
      if (this._turn === BLACK) {
        this._clear(move2.to - 16);
      } else {
        this._clear(move2.to + 16);
      }
    }
    if (move2.promotion) {
      this._clear(move2.to);
      this._set(move2.to, { type: move2.promotion, color: us });
    }
    if (this._board[move2.to].type === KING) {
      this._kings[us] = move2.to;
      if (move2.flags & BITS.KSIDE_CASTLE) {
        const castlingTo = move2.to - 1;
        const castlingFrom = move2.to + 1;
        this._movePiece(castlingFrom, castlingTo);
      } else if (move2.flags & BITS.QSIDE_CASTLE) {
        const castlingTo = move2.to + 1;
        const castlingFrom = move2.to - 2;
        this._movePiece(castlingFrom, castlingTo);
      }
      this._castling[us] = 0;
    }
    if (this._castling[us]) {
      for (let i = 0, len = ROOKS[us].length; i < len; i++) {
        if (move2.from === ROOKS[us][i].square && this._castling[us] & ROOKS[us][i].flag) {
          this._castling[us] ^= ROOKS[us][i].flag;
          break;
        }
      }
    }
    if (this._castling[them]) {
      for (let i = 0, len = ROOKS[them].length; i < len; i++) {
        if (move2.to === ROOKS[them][i].square && this._castling[them] & ROOKS[them][i].flag) {
          this._castling[them] ^= ROOKS[them][i].flag;
          break;
        }
      }
    }
    this._hash ^= this._castlingKey();
    if (move2.flags & BITS.BIG_PAWN) {
      let epSquare;
      if (us === BLACK) {
        epSquare = move2.to - 16;
      } else {
        epSquare = move2.to + 16;
      }
      if (!(move2.to - 1 & 136) && this._board[move2.to - 1]?.type === PAWN && this._board[move2.to - 1]?.color === them || !(move2.to + 1 & 136) && this._board[move2.to + 1]?.type === PAWN && this._board[move2.to + 1]?.color === them) {
        this._epSquare = epSquare;
        this._hash ^= this._epKey();
      } else {
        this._epSquare = EMPTY;
      }
    } else {
      this._epSquare = EMPTY;
    }
    if (move2.piece === PAWN) {
      this._halfMoves = 0;
    } else if (move2.flags & (BITS.CAPTURE | BITS.EP_CAPTURE)) {
      this._halfMoves = 0;
    } else {
      this._halfMoves++;
    }
    if (us === BLACK) {
      this._moveNumber++;
    }
    this._turn = them;
    this._hash ^= SIDE_KEY;
  }
  undo() {
    const hash = this._hash;
    const move2 = this._undoMove();
    if (move2) {
      const prettyMove = new Move(this, move2);
      this._decPositionCount(hash);
      return prettyMove;
    }
    return null;
  }
  _undoMove() {
    const old = this._history.pop();
    if (old === void 0) {
      return null;
    }
    this._hash ^= this._epKey();
    this._hash ^= this._castlingKey();
    const move2 = old.move;
    this._kings = old.kings;
    this._turn = old.turn;
    this._castling = old.castling;
    this._epSquare = old.epSquare;
    this._halfMoves = old.halfMoves;
    this._moveNumber = old.moveNumber;
    this._hash ^= this._epKey();
    this._hash ^= this._castlingKey();
    this._hash ^= SIDE_KEY;
    const us = this._turn;
    const them = swapColor(us);
    if (move2.flags & BITS.NULL_MOVE) {
      return move2;
    }
    this._movePiece(move2.to, move2.from);
    if (move2.piece) {
      this._clear(move2.from);
      this._set(move2.from, { type: move2.piece, color: us });
    }
    if (move2.captured) {
      if (move2.flags & BITS.EP_CAPTURE) {
        let index2;
        if (us === BLACK) {
          index2 = move2.to - 16;
        } else {
          index2 = move2.to + 16;
        }
        this._set(index2, { type: PAWN, color: them });
      } else {
        this._set(move2.to, { type: move2.captured, color: them });
      }
    }
    if (move2.flags & (BITS.KSIDE_CASTLE | BITS.QSIDE_CASTLE)) {
      let castlingTo, castlingFrom;
      if (move2.flags & BITS.KSIDE_CASTLE) {
        castlingTo = move2.to + 1;
        castlingFrom = move2.to - 1;
      } else {
        castlingTo = move2.to - 2;
        castlingFrom = move2.to + 1;
      }
      this._movePiece(castlingFrom, castlingTo);
    }
    return move2;
  }
  pgn({ newline = "\n", maxWidth = 0 } = {}) {
    const result2 = [];
    let headerExists = false;
    for (const i in this._header) {
      const headerTag = this._header[i];
      if (headerTag)
        result2.push(`[${i} "${this._header[i]}"]` + newline);
      headerExists = true;
    }
    if (headerExists && this._history.length) {
      result2.push(newline);
    }
    const appendComment = (moveString2) => {
      const comment = this._comments[this.fen()];
      if (typeof comment !== "undefined") {
        const delimiter = moveString2.length > 0 ? " " : "";
        moveString2 = `${moveString2}${delimiter}{${comment}}`;
      }
      return moveString2;
    };
    const reversedHistory = [];
    while (this._history.length > 0) {
      reversedHistory.push(this._undoMove());
    }
    const moves = [];
    let moveString = "";
    if (reversedHistory.length === 0) {
      moves.push(appendComment(""));
    }
    while (reversedHistory.length > 0) {
      moveString = appendComment(moveString);
      const move2 = reversedHistory.pop();
      if (!move2) {
        break;
      }
      if (!this._history.length && move2.color === "b") {
        const prefix = `${this._moveNumber}. ...`;
        moveString = moveString ? `${moveString} ${prefix}` : prefix;
      } else if (move2.color === "w") {
        if (moveString.length) {
          moves.push(moveString);
        }
        moveString = this._moveNumber + ".";
      }
      moveString = moveString + " " + this._moveToSan(move2, this._moves({ legal: true }));
      this._makeMove(move2);
    }
    if (moveString.length) {
      moves.push(appendComment(moveString));
    }
    moves.push(this._header.Result || "*");
    if (maxWidth === 0) {
      return result2.join("") + moves.join(" ");
    }
    const strip = function() {
      if (result2.length > 0 && result2[result2.length - 1] === " ") {
        result2.pop();
        return true;
      }
      return false;
    };
    const wrapComment = function(width, move2) {
      for (const token of move2.split(" ")) {
        if (!token) {
          continue;
        }
        if (width + token.length > maxWidth) {
          while (strip()) {
            width--;
          }
          result2.push(newline);
          width = 0;
        }
        result2.push(token);
        width += token.length;
        result2.push(" ");
        width++;
      }
      if (strip()) {
        width--;
      }
      return width;
    };
    let currentWidth = 0;
    for (let i = 0; i < moves.length; i++) {
      if (currentWidth + moves[i].length > maxWidth) {
        if (moves[i].includes("{")) {
          currentWidth = wrapComment(currentWidth, moves[i]);
          continue;
        }
      }
      if (currentWidth + moves[i].length > maxWidth && i !== 0) {
        if (result2[result2.length - 1] === " ") {
          result2.pop();
        }
        result2.push(newline);
        currentWidth = 0;
      } else if (i !== 0) {
        result2.push(" ");
        currentWidth++;
      }
      result2.push(moves[i]);
      currentWidth += moves[i].length;
    }
    return result2.join("");
  }
  /**
   * @deprecated Use `setHeader` and `getHeaders` instead. This method will return null header tags (which is not what you want)
   */
  header(...args) {
    for (let i = 0; i < args.length; i += 2) {
      if (typeof args[i] === "string" && typeof args[i + 1] === "string") {
        this._header[args[i]] = args[i + 1];
      }
    }
    return this._header;
  }
  // TODO: value validation per spec
  setHeader(key, value) {
    this._header[key] = value ?? SEVEN_TAG_ROSTER[key] ?? null;
    return this.getHeaders();
  }
  removeHeader(key) {
    if (key in this._header) {
      this._header[key] = SEVEN_TAG_ROSTER[key] || null;
      return true;
    }
    return false;
  }
  // return only non-null headers (omit placemarker nulls)
  getHeaders() {
    const nonNullHeaders = {};
    for (const [key, value] of Object.entries(this._header)) {
      if (value !== null) {
        nonNullHeaders[key] = value;
      }
    }
    return nonNullHeaders;
  }
  loadPgn(pgn2, { strict = false, newlineChar = "\r?\n" } = {}) {
    if (newlineChar !== "\r?\n") {
      pgn2 = pgn2.replace(new RegExp(newlineChar, "g"), "\n");
    }
    const parsedPgn = peg$parse(pgn2);
    this.reset();
    const headers = parsedPgn.headers;
    let fen = "";
    for (const key in headers) {
      if (key.toLowerCase() === "fen") {
        fen = headers[key];
      }
      this.header(key, headers[key]);
    }
    if (!strict) {
      if (fen) {
        this.load(fen, { preserveHeaders: true });
      }
    } else {
      if (headers["SetUp"] === "1") {
        if (!("FEN" in headers)) {
          throw new Error("Invalid PGN: FEN tag must be supplied with SetUp tag");
        }
        this.load(headers["FEN"], { preserveHeaders: true });
      }
    }
    let node2 = parsedPgn.root;
    while (node2) {
      if (node2.move) {
        const move2 = this._moveFromSan(node2.move, strict);
        if (move2 == null) {
          throw new Error(`Invalid move in PGN: ${node2.move}`);
        } else {
          this._makeMove(move2);
          this._incPositionCount();
        }
      }
      if (node2.comment !== void 0) {
        this._comments[this.fen()] = node2.comment;
      }
      node2 = node2.variations[0];
    }
    const result2 = parsedPgn.result;
    if (result2 && Object.keys(this._header).length && this._header["Result"] !== result2) {
      this.setHeader("Result", result2);
    }
  }
  /*
   * Convert a move from 0x88 coordinates to Standard Algebraic Notation
   * (SAN)
   *
   * @param {boolean} strict Use the strict SAN parser. It will throw errors
   * on overly disambiguated moves (see below):
   *
   * r1bqkbnr/ppp2ppp/2n5/1B1pP3/4P3/8/PPPP2PP/RNBQK1NR b KQkq - 2 4
   * 4. ... Nge7 is overly disambiguated because the knight on c6 is pinned
   * 4. ... Ne7 is technically the valid SAN
   */
  _moveToSan(move2, moves) {
    let output = "";
    if (move2.flags & BITS.KSIDE_CASTLE) {
      output = "O-O";
    } else if (move2.flags & BITS.QSIDE_CASTLE) {
      output = "O-O-O";
    } else if (move2.flags & BITS.NULL_MOVE) {
      return SAN_NULLMOVE;
    } else {
      if (move2.piece !== PAWN) {
        const disambiguator = getDisambiguator(move2, moves);
        output += move2.piece.toUpperCase() + disambiguator;
      }
      if (move2.flags & (BITS.CAPTURE | BITS.EP_CAPTURE)) {
        if (move2.piece === PAWN) {
          output += algebraic(move2.from)[0];
        }
        output += "x";
      }
      output += algebraic(move2.to);
      if (move2.promotion) {
        output += "=" + move2.promotion.toUpperCase();
      }
    }
    this._makeMove(move2);
    if (this.isCheck()) {
      if (this.isCheckmate()) {
        output += "#";
      } else {
        output += "+";
      }
    }
    this._undoMove();
    return output;
  }
  // convert a move from Standard Algebraic Notation (SAN) to 0x88 coordinates
  _moveFromSan(move2, strict = false) {
    let cleanMove = strippedSan(move2);
    if (!strict) {
      if (cleanMove === "0-0") {
        cleanMove = "O-O";
      } else if (cleanMove === "0-0-0") {
        cleanMove = "O-O-O";
      }
    }
    if (cleanMove == SAN_NULLMOVE) {
      const res = {
        color: this._turn,
        from: 0,
        to: 0,
        piece: "k",
        flags: BITS.NULL_MOVE
      };
      return res;
    }
    let pieceType = inferPieceType(cleanMove);
    let moves = this._moves({ legal: true, piece: pieceType });
    for (let i = 0, len = moves.length; i < len; i++) {
      if (cleanMove === strippedSan(this._moveToSan(moves[i], moves))) {
        return moves[i];
      }
    }
    if (strict) {
      return null;
    }
    let piece = void 0;
    let matches = void 0;
    let from = void 0;
    let to = void 0;
    let promotion = void 0;
    let overlyDisambiguated = false;
    matches = cleanMove.match(/([pnbrqkPNBRQK])?([a-h][1-8])x?-?([a-h][1-8])([qrbnQRBN])?/);
    if (matches) {
      piece = matches[1];
      from = matches[2];
      to = matches[3];
      promotion = matches[4];
      if (from.length == 1) {
        overlyDisambiguated = true;
      }
    } else {
      matches = cleanMove.match(/([pnbrqkPNBRQK])?([a-h]?[1-8]?)x?-?([a-h][1-8])([qrbnQRBN])?/);
      if (matches) {
        piece = matches[1];
        from = matches[2];
        to = matches[3];
        promotion = matches[4];
        if (from.length == 1) {
          overlyDisambiguated = true;
        }
      }
    }
    pieceType = inferPieceType(cleanMove);
    moves = this._moves({
      legal: true,
      piece: piece ? piece : pieceType
    });
    if (!to) {
      return null;
    }
    for (let i = 0, len = moves.length; i < len; i++) {
      if (!from) {
        if (cleanMove === strippedSan(this._moveToSan(moves[i], moves)).replace("x", "")) {
          return moves[i];
        }
      } else if ((!piece || piece.toLowerCase() == moves[i].piece) && Ox88[from] == moves[i].from && Ox88[to] == moves[i].to && (!promotion || promotion.toLowerCase() == moves[i].promotion)) {
        return moves[i];
      } else if (overlyDisambiguated) {
        const square2 = algebraic(moves[i].from);
        if ((!piece || piece.toLowerCase() == moves[i].piece) && Ox88[to] == moves[i].to && (from == square2[0] || from == square2[1]) && (!promotion || promotion.toLowerCase() == moves[i].promotion)) {
          return moves[i];
        }
      }
    }
    return null;
  }
  ascii() {
    let s = "   +------------------------+\n";
    for (let i = Ox88.a8; i <= Ox88.h1; i++) {
      if (file(i) === 0) {
        s += " " + "87654321"[rank(i)] + " |";
      }
      if (this._board[i]) {
        const piece = this._board[i].type;
        const color = this._board[i].color;
        const symbol = color === WHITE ? piece.toUpperCase() : piece.toLowerCase();
        s += " " + symbol + " ";
      } else {
        s += " . ";
      }
      if (i + 1 & 136) {
        s += "|\n";
        i += 8;
      }
    }
    s += "   +------------------------+\n";
    s += "     a  b  c  d  e  f  g  h";
    return s;
  }
  perft(depth) {
    const moves = this._moves({ legal: false });
    let nodes = 0;
    const color = this._turn;
    for (let i = 0, len = moves.length; i < len; i++) {
      this._makeMove(moves[i]);
      if (!this._isKingAttacked(color)) {
        if (depth - 1 > 0) {
          nodes += this.perft(depth - 1);
        } else {
          nodes++;
        }
      }
      this._undoMove();
    }
    return nodes;
  }
  setTurn(color) {
    if (this._turn == color) {
      return false;
    }
    this.move("--");
    return true;
  }
  turn() {
    return this._turn;
  }
  board() {
    const output = [];
    let row = [];
    for (let i = Ox88.a8; i <= Ox88.h1; i++) {
      if (this._board[i] == null) {
        row.push(null);
      } else {
        row.push({
          square: algebraic(i),
          type: this._board[i].type,
          color: this._board[i].color
        });
      }
      if (i + 1 & 136) {
        output.push(row);
        row = [];
        i += 8;
      }
    }
    return output;
  }
  squareColor(square2) {
    if (square2 in Ox88) {
      const sq = Ox88[square2];
      return (rank(sq) + file(sq)) % 2 === 0 ? "light" : "dark";
    }
    return null;
  }
  history({ verbose = false } = {}) {
    const reversedHistory = [];
    const moveHistory = [];
    while (this._history.length > 0) {
      reversedHistory.push(this._undoMove());
    }
    while (true) {
      const move2 = reversedHistory.pop();
      if (!move2) {
        break;
      }
      if (verbose) {
        moveHistory.push(new Move(this, move2));
      } else {
        moveHistory.push(this._moveToSan(move2, this._moves()));
      }
      this._makeMove(move2);
    }
    return moveHistory;
  }
  /*
   * Keeps track of position occurrence counts for the purpose of repetition
   * checking. Old positions are removed from the map if their counts are reduced to 0.
   */
  _getPositionCount(hash) {
    return this._positionCount.get(hash) ?? 0;
  }
  _incPositionCount() {
    this._positionCount.set(this._hash, (this._positionCount.get(this._hash) ?? 0) + 1);
  }
  _decPositionCount(hash) {
    const currentCount = this._positionCount.get(hash) ?? 0;
    if (currentCount === 1) {
      this._positionCount.delete(hash);
    } else {
      this._positionCount.set(hash, currentCount - 1);
    }
  }
  _pruneComments() {
    const reversedHistory = [];
    const currentComments = {};
    const copyComment = (fen) => {
      if (fen in this._comments) {
        currentComments[fen] = this._comments[fen];
      }
    };
    while (this._history.length > 0) {
      reversedHistory.push(this._undoMove());
    }
    copyComment(this.fen());
    while (true) {
      const move2 = reversedHistory.pop();
      if (!move2) {
        break;
      }
      this._makeMove(move2);
      copyComment(this.fen());
    }
    this._comments = currentComments;
  }
  getComment() {
    return this._comments[this.fen()];
  }
  setComment(comment) {
    this._comments[this.fen()] = comment.replace("{", "[").replace("}", "]");
  }
  /**
   * @deprecated Renamed to `removeComment` for consistency
   */
  deleteComment() {
    return this.removeComment();
  }
  removeComment() {
    const comment = this._comments[this.fen()];
    delete this._comments[this.fen()];
    return comment;
  }
  getComments() {
    this._pruneComments();
    return Object.keys(this._comments).map((fen) => {
      return { fen, comment: this._comments[fen] };
    });
  }
  /**
   * @deprecated Renamed to `removeComments` for consistency
   */
  deleteComments() {
    return this.removeComments();
  }
  removeComments() {
    this._pruneComments();
    return Object.keys(this._comments).map((fen) => {
      const comment = this._comments[fen];
      delete this._comments[fen];
      return { fen, comment };
    });
  }
  setCastlingRights(color, rights) {
    for (const side of [KING, QUEEN]) {
      if (rights[side] !== void 0) {
        if (rights[side]) {
          this._castling[color] |= SIDES[side];
        } else {
          this._castling[color] &= ~SIDES[side];
        }
      }
    }
    this._updateCastlingRights();
    const result2 = this.getCastlingRights(color);
    return (rights[KING] === void 0 || rights[KING] === result2[KING]) && (rights[QUEEN] === void 0 || rights[QUEEN] === result2[QUEEN]);
  }
  getCastlingRights(color) {
    return {
      [KING]: (this._castling[color] & SIDES[KING]) !== 0,
      [QUEEN]: (this._castling[color] & SIDES[QUEEN]) !== 0
    };
  }
  moveNumber() {
    return this._moveNumber;
  }
};

// tabuleiro/xadrez.mjs
var square = (i) => "abcdefgh"[i % 8] + (8 - (i >> 3));
var index = (s) => (8 - Number(s[1])) * 8 + "abcdefgh".indexOf(s[0]);
function createXadrez() {
  const chess = new Chess();
  const turn = () => chess.turn() === "w" ? 1 : -1;
  return {
    turn,
    board: () => chess.board().flat().map((p) => p && { side: p.color === "w" ? 1 : -1, kind: p.type }),
    moves: () => chess.moves({ verbose: true }).map((m) => ({
      from: index(m.from),
      path: [index(m.to)],
      promotion: m.promotion,
      victims: m.captured ? [index(m.to)] : [],
      captured: m.captured
    })),
    play(m) {
      chess.move({ from: square(m.from), to: square(m.path[0]), promotion: m.promotion });
    },
    check: () => chess.inCheck(),
    fen: () => chess.fen(),
    undo: () => chess.undo(),
    result: () => chess.isCheckmate() ? -turn() : chess.isDraw() ? 0 : null
  };
}

// tabuleiro/chess-clock.mjs
function normalizeTimeControl(value) {
  const minutes = [0, 5, 10, 15].includes(Number(value?.minutes)) ? Number(value.minutes) : 0;
  const increment = minutes && [0, 2, 5, 10].includes(Number(value?.increment)) ? Number(value.increment) : 0;
  return { minutes, increment };
}
function createClock(control, now, turn = 1) {
  const value = normalizeTimeControl(control);
  return value.minutes ? { remaining: { "1": value.minutes * 6e4, "-1": value.minutes * 6e4 }, turn, startedAt: now, incrementMs: value.increment * 1e3 } : null;
}
function remainingClock(clock, now) {
  if (!clock) return null;
  const remaining = { ...clock.remaining };
  if (Number.isFinite(clock.startedAt)) remaining[clock.turn] = Math.max(0, remaining[clock.turn] - Math.max(0, now - clock.startedAt));
  return remaining;
}
function settleClock(clock, now) {
  if (clock) {
    clock.remaining = remainingClock(clock, now);
    clock.startedAt = now;
  }
  return clock;
}
function switchClock(clock, nextTurn2, now) {
  if (!clock) return null;
  settleClock(clock, now);
  clock.remaining[clock.turn] += clock.incrementMs;
  clock.turn = nextTurn2;
  return clock;
}
function timeoutResult(engine, flaggedSide) {
  const board = engine.board(), winner = -flaggedSide;
  const pieces = board.map((piece, index2) => piece && { ...piece, index: index2 }).filter((piece) => piece && piece.kind !== "k");
  const own = pieces.filter((piece) => piece.side === winner);
  if (!own.length) return 0;
  if (own.some((piece) => ["p", "r", "q"].includes(piece.kind))) return winner;
  if (own.length === 1 && own[0].kind === "n" && pieces.filter((piece) => piece.side === flaggedSide).every((piece) => piece.kind === "q")) return 0;
  const bishops = pieces.filter((piece) => piece.kind === "b");
  if (own.every((piece) => piece.kind === "b") && !pieces.some((piece) => ["p", "n"].includes(piece.kind)) && new Set(bishops.map((piece) => ((piece.index >> 3) + piece.index % 8) % 2)).size === 1) return 0;
  return winner;
}

// tabuleiro/cloud-game.mjs
var clone5 = (value) => JSON.parse(JSON.stringify(value));
var factory = (game) => game === "xadrez" ? createXadrez : createDamas;
var normalizedMove = (move2) => ({ from: move2.from, path: move2.path.slice(), promotion: move2.promotion ?? null, victims: move2.victims.slice(), ...move2.captured ? { captured: move2.captured } : {} });
function findBoardMove(engine, value) {
  if (!value || !Array.isArray(value.path)) return null;
  return engine.moves().find((move2) => move2.from === value.from && (move2.promotion ?? null) === (value.promotion ?? null) && move2.path.length === value.path.length && move2.path.every((step, i) => step === value.path[i])) || null;
}
function createBoardRoom({ game, leader, timeControl, now = Date.now() }) {
  return restoreBoardRoom({ game, leaderId: leader.id, players: [{ id: leader.id, name: leader.name, online: true, left: false }], phase: "lobby", moves: [], firstSide: 1, score: [0, 0], roundId: 0, rematch: [], version: 1, createdAt: now, ...game === "xadrez" ? { timeControl: normalizeTimeControl(timeControl), clock: null, result: null, endReason: null } : {} });
}
function restoreBoardRoom(checkpoint) {
  const state = clone5(checkpoint);
  if (!["damas", "xadrez"].includes(state.game) || !Array.isArray(state.players) || !Array.isArray(state.moves)) throw Error("Estado de sala inválido.");
  let engine = factory(state.game)();
  for (const entry of state.moves) {
    if (!Number.isInteger(entry.from) || !Array.isArray(entry.path) || !Array.isArray(entry.victims)) throw Error("Posição inválida.");
    engine.play(entry);
  }
  const changed = () => {
    state.version++;
    return { ok: true };
  };
  const fail = (error) => ({ ok: false, error });
  function finish(result2, reason, time) {
    settleClock(state.clock, time);
    if (state.clock) state.clock.startedAt = null;
    state.phase = "finished";
    state.result = result2;
    state.endReason = reason;
    if (result2 === 1) state.score[0]++;
    if (result2 === -1) state.score[1]++;
  }
  function tick(time = Date.now()) {
    if (state.phase !== "playing" || !state.clock) return false;
    if (remainingClock(state.clock, time)[state.clock.turn] > 0) return false;
    finish(timeoutResult(engine, state.clock.turn), "timeout", time);
    changed();
    return true;
  }
  function dispatch(actor, command, time = Date.now()) {
    const self = state.players.find((player) => player.id === actor);
    if (command.type === "join") {
      if (self && !self.left) {
        self.name = String(command.name || self.name).slice(0, 20);
        self.online = true;
        return changed();
      }
      if (state.phase !== "lobby" || state.players.length >= 2) return fail("A sala já tem dois jogadores.");
      state.players.push({ id: actor, name: String(command.name || "Jogador").slice(0, 20), online: true, left: false });
      state.phase = "playing";
      if (state.game === "xadrez") state.clock = createClock(state.timeControl, time, engine.turn());
      return changed();
    }
    if (!self || self.left) return fail("Você não participa desta sala.");
    if (command.type === "presence") {
      self.online = command.online === true;
      return changed();
    }
    if (command.type === "leave") {
      self.left = true;
      self.online = false;
      return changed();
    }
    const index2 = state.players.indexOf(self), side = state.firstSide * (index2 === 0 ? 1 : -1);
    if (command.type === "move") {
      if (tick(time)) return { ok: true, expired: true };
      if (state.phase !== "playing" || engine.turn() !== side) return fail("Aguarde sua vez.");
      if (command.roundId !== state.roundId || command.ply !== state.moves.length) return fail("A posição mudou. Aguarde a sincronização e tente novamente.");
      if (state.players.some((player) => player.left)) return fail("O adversário saiu desta sala.");
      const move2 = findBoardMove(engine, command);
      if (!move2) return fail("Jogada inválida.");
      engine.play(move2);
      state.moves.push(normalizedMove(move2));
      switchClock(state.clock, engine.turn(), time);
      const result2 = engine.result();
      if (result2 !== null) finish(result2, null, time);
      return changed();
    }
    if (command.type === "rematch") {
      if (state.phase !== "finished" || state.players.some((player) => player.left)) return fail("A revanche não está disponível.");
      if (command.roundId !== state.roundId) return fail("Esta rodada já terminou.");
      if (!state.rematch.includes(actor)) state.rematch.push(actor);
      if (state.rematch.length === 2) {
        state.firstSide *= -1;
        state.score.reverse();
        state.roundId++;
        state.moves = [];
        state.rematch = [];
        state.phase = "playing";
        engine = factory(state.game)();
        if (state.game === "xadrez") {
          state.clock = createClock(state.timeControl, time, engine.turn());
          state.result = null;
          state.endReason = null;
        }
      }
      return changed();
    }
    if (command.type === "signal") {
      const packet = command.packet;
      if (!packet || typeof packet !== "object" || JSON.stringify(packet).length > 2e3) return fail("Mensagem inválida.");
      if (packet.type !== "prisma-emoji" && !["prisma-party-left", "prisma-party-offer", "prisma-party-cancel", "prisma-party-busy", "prisma-party-accept", "prisma-party-go", "prisma-party-ack", "prisma-party-start"].includes(packet.type)) return fail("Mensagem não permitida.");
      const clean4 = { type: packet.type };
      if (packet.type === "prisma-emoji") {
        if (!["👏", "😂", "😮", "🔥", "😎", "🤔", "😅", "🤝"].includes(packet.emoji)) return fail("Emoji inválido.");
        clean4.emoji = packet.emoji;
        clean4.from = self.name;
      } else {
        for (const key of ["protocol", "round", "id", "target", "code", "at"]) if (typeof packet[key] === "string" || typeof packet[key] === "number") clean4[key] = packet[key];
      }
      state.signals = [...state.signals || [], { actor, packet: clean4, id: crypto.randomUUID(), at: time }].slice(-24);
      return changed();
    }
    return fail("Ação não permitida.");
  }
  return {
    dispatch,
    tick,
    checkpoint: () => clone5(state),
    migrateLeader(id2) {
      if (state.players.some((player) => player.id === id2 && !player.left)) state.leaderId = id2;
    },
    view(id2, now = Date.now()) {
      const index2 = state.players.findIndex((player) => player.id === id2), host = index2 === 0;
      return {
        ...clone5(state),
        selfId: id2,
        side: state.firstSide * (host ? 1 : -1),
        now,
        position: state.phase === "lobby" ? null : { moves: clone5(state.moves), roundId: state.roundId, hostSide: state.firstSide, score: state.score.slice(), hostName: state.players[0].name, guestName: state.players[1]?.name || "Adversário", ...state.game === "xadrez" ? { clock: clone5(state.clock ?? null), timeControl: normalizeTimeControl(state.timeControl), result: state.result ?? engine.result(), endReason: state.endReason ?? null, now } : {} },
        wantMine: state.rematch.includes(id2),
        wantTheirs: state.rematch.some((actor) => actor !== id2)
      };
    }
  };
}

// blackjack/server-common.mjs
function persistentEngine(adapter) {
  const run = (initial) => {
    let state = structuredClone(initial);
    const self = (id2) => state.players.find((p) => p.id === id2);
    const seat = (id2) => state.players.findIndex((p) => p.id === id2);
    const tick = (time) => {
      if (adapter.tick?.(state, time)) state.revision++;
    };
    return {
      checkpoint: () => structuredClone(state),
      tick,
      migrateLeader(id2) {
        if (self(id2) && !self(id2).left) state.leaderId = id2;
      },
      dispatch(actor, command, time) {
        try {
          const p = self(actor), index2 = seat(actor);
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
            if (adapter.onLeave?.(state, index2, time) === true) state.revision++;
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
          if (command.revision !== state.revision && !adapter.acceptPreviousRevision?.(state, index2, command)) throw Error("A partida foi atualizada. Aguarde a sincronização e tente novamente.");
          if (command.type === "rematch") {
            const participants3 = adapter.rematchPlayers?.(state) ?? state.players;
            if (participants3.length < 2 || !adapter.over(state) || !participants3.every((x) => !x.left && (state.ready || []).includes(x.id))) throw Error("Aguarde a confirmação da revanche.");
            state.ready = [];
          }
          adapter.command(state, index2, command, time);
          state.revision++;
          return { ok: true };
        } catch (error) {
          return { ok: false, error: error.message || "Jogada inválida." };
        }
      },
      view(id2, time) {
        const index2 = seat(id2);
        if (index2 < 0) return null;
        return { ...adapter.view(state, index2, time), seat: index2, revision: state.revision, phase: state.phase, leaderId: state.leaderId, players: state.players.map((p) => ({ ...p })), events: state.events, ready: state.ready || [] };
      }
    };
  };
  return { create: ({ leader, now, config }) => run({ players: [{ ...leader, online: true, left: false }], leaderId: leader.id, phase: "lobby", revision: 0, events: [], ready: [], data: adapter.create(config, now) }), restore: run };
}

// blackjack/game.mjs
var SUITS = { S: "espadas", H: "copas", D: "ouros", C: "paus" };
var RANKS = ["A", "2", "3", "4", "5", "6", "7", "8", "9", "10", "J", "Q", "K"];
function shuffledDeck(random = Math.random) {
  const cards = Object.keys(SUITS).flatMap((suit) => RANKS.map((rank2) => rank2 + suit));
  for (let i = cards.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [cards[i], cards[j]] = [cards[j], cards[i]];
  }
  return cards;
}
function handValue(cards) {
  let total = 0;
  for (const card of cards) {
    const rank2 = card.slice(0, -1);
    total += rank2 === "A" ? 1 : Number(rank2) || 10;
  }
  return total;
}
function rankHand(cards) {
  const total = handValue(cards);
  if (total > 21) return 0;
  return total;
}
function createRound(playerNames, deck2 = shuffledDeck(), againstDealer = true, saved = null) {
  const players = saved ? structuredClone(saved.players) : playerNames.map((name) => ({ name, cards: [], result: null }));
  const dealer = saved ? saved.dealer.slice() : [];
  const remaining = (saved ? saved.remaining : deck2).slice();
  const draw = (cards) => cards.push(remaining.pop());
  for (let pass2 = 0; !saved && pass2 < 1; pass2++) {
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
        const rank2 = rankHand(player.cards);
        player.result = !rank2 || rank2 < house ? "loss" : rank2 === house ? "tie" : "win";
      });
    } else {
      const [left, right] = players.map(({ cards }) => rankHand(cards));
      duelWinner = left === right ? null : left > right ? 0 : 1;
      players.forEach((player, index2) => {
        player.result = duelWinner === null ? "tie" : duelWinner === index2 ? "win" : "loss";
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
        dealer: !againstDealer ? [] : done ? dealer.slice() : dealer.map((card, index2) => index2 === 0 ? card : null)
      };
    }
  };
}
function createMatch(names, deal3 = shuffledDeck, { againstDealer = true, saved = null } = {}) {
  let round = createRound(names, saved ? [] : deal3(), againstDealer, saved?.round);
  let version = saved?.version ?? 0;
  return {
    checkpoint: () => ({ version, round: round.checkpoint() }),
    state: () => ({ ...round.snapshot(), version }),
    act(seat, { action, version: expected }) {
      if (expected !== version) return false;
      if (action === "again" && round.snapshot().done) round = createRound(names, deal3(), againstDealer);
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
    const move2 = c.type === "rematch" ? { action: "again", version: m.state().version } : c.move;
    if (c.type === "move" && (!move2 || !["hit", "stand"].includes(move2.action))) throw Error("Jogada inválida.");
    if (!m.act(seat, move2)) throw Error("Não é sua vez ou esta jogada já foi aplicada.");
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

// batalha-naval/cloud-game.mjs
var N = 10;
var FLEET = [{ id: 0, name: "Porta-aviões", size: 5 }, { id: 1, name: "Encouraçado", size: 4 }, { id: 2, name: "Cruzador", size: 3 }, { id: 3, name: "Submarino", size: 3 }, { id: 4, name: "Destroyer", size: 2 }];
var grid = (n) => Array.from({ length: N }, () => Array(N).fill(n));
function fleet(value, complete) {
  if (!Array.isArray(value) || value.length > 5 || complete && value.length !== 5) throw Error("Confirme os cinco navios da frota.");
  const cells = /* @__PURE__ */ new Set(), ids = /* @__PURE__ */ new Set();
  return value.map((ship) => {
    const spec = FLEET.find((x) => x.id === ship?.id);
    if (!spec || ids.has(spec.id) || !Array.isArray(ship.cells) || ship.cells.length !== spec.size) throw Error("Frota inválida.");
    ids.add(spec.id);
    const list = ship.cells.map((c) => {
      if (!Array.isArray(c) || c.length !== 2 || !c.every((v) => Number.isInteger(v) && v >= 0 && v < N)) throw Error("Posição de navio inválida.");
      const k = c.join(",");
      if (cells.has(k)) throw Error("Os navios não podem se sobrepor.");
      cells.add(k);
      return c.slice();
    });
    const sorted = list.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    if (!(sorted.every((c, i) => c[0] === sorted[0][0] && c[1] === sorted[0][1] + i) || sorted.every((c, i) => c[1] === sorted[0][1] && c[0] === sorted[0][0] + i))) throw Error("Os navios devem ficar em linha reta.");
    return { ...spec, cells: list, hits: [] };
  });
}
function reset(d) {
  d.fleets = [[], []];
  d.grids = [grid(-1), grid(-1)];
  d.shots = [grid(0), grid(0)];
  d.ready = [false, false];
  d.turn = 0;
  d.over = false;
  d.winner = -1;
  d.deadline = 0;
  d.battleKey = crypto.randomUUID();
  d.last = null;
  d.lastShotText = "Aguardando primeiro disparo";
}
function fire(s, p, r, c, time) {
  const d = s.data, other2 = 1 - p;
  if (!Number.isInteger(r) || !Number.isInteger(c) || r < 0 || r >= N || c < 0 || c >= N || d.shots[p][r][c]) throw Error("Disparo inválido.");
  const ship = d.fleets[other2].find((x) => x.cells.some((v) => v[0] === r && v[1] === c));
  let result2 = "miss", sunkShip = null;
  if (ship) {
    ship.hits.push([r, c]);
    result2 = ship.hits.length === ship.size ? "sunk" : "hit";
    if (result2 === "sunk") {
      sunkShip = { name: ship.name, cells: ship.cells };
      for (const [rr, cc] of ship.cells) d.shots[p][rr][cc] = 3;
    } else d.shots[p][r][c] = 2;
  } else d.shots[p][r][c] = 1;
  const allSunk = d.fleets[other2].every((x) => x.hits.length === x.size), coord = String.fromCharCode(65 + r) + (c + 1);
  d.last = { seq: (d.last?.seq || 0) + 1, shooter: p, r, c, result: result2, sunkShip, allSunk };
  d.lastShotText = s.players[p].name + (result2 === "sunk" ? " afundou " + ship.name + " em " + coord + "! 💥" : result2 === "hit" ? " acertou em " + coord + "! 🔥" : " atirou em " + coord + " — água");
  if (allSunk) {
    d.over = true;
    d.winner = p;
    d.deadline = 0;
    d.wins[p]++;
    d.rounds++;
  } else {
    d.turn = other2;
    d.deadline = d.turnLimit ? time + d.turnLimit * 1e3 : 0;
  }
}
var navalAdapter = {
  game: "batalha-naval",
  prefix: "naval",
  fields: { fleet: ["ships", "confirm"], fire: ["r", "c"], rematch: [] },
  create(config) {
    const d = { turnLimit: config?.timed ? 30 : 0, wins: [0, 0], rounds: 0 };
    reset(d);
    return d;
  },
  join(s) {
    s.phase = "placement";
  },
  // A confirmação do adversário modifica somente a frota dele, uma vez nesta preparação.
  acceptPreviousRevision(s, p, c) {
    const d = s.data;
    return c.type === "fleet" && c.confirm === true && s.phase === "placement" && !d.ready[p] && d.ready[1 - p] && c.revision === s.revision - 1 && (c.round === void 0 || c.round === d.battleKey);
  },
  tick(s, time) {
    const d = s.data;
    if (s.phase !== "game" || d.over || !d.deadline || time < d.deadline) return false;
    const avail = [];
    for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) if (!d.shots[d.turn][r][c]) avail.push([r, c]);
    if (!avail.length) return false;
    fire(s, d.turn, ...avail[Math.floor(Math.random() * avail.length)], time);
    return true;
  },
  command(s, p, c, time) {
    const d = s.data;
    if (c.type === "rematch") {
      reset(d);
      s.phase = "placement";
      return;
    }
    if (c.type === "fleet") {
      if (c.round !== void 0 && c.round !== d.battleKey) throw Error("Esta frota pertence a outra rodada.");
      if (s.phase !== "placement" || d.ready[p]) throw Error("Sua frota já foi confirmada.");
      const f = fleet(c.ships, Boolean(c.confirm));
      d.fleets[p] = f;
      d.grids[p] = grid(-1);
      for (const ship of f) for (const [r, c2] of ship.cells) d.grids[p][r][c2] = ship.id;
      if (c.confirm) d.ready[p] = true;
      if (d.ready.every(Boolean)) {
        s.phase = "game";
        d.deadline = d.turnLimit ? time + d.turnLimit * 1e3 : 0;
      }
      return;
    }
    if (s.phase !== "game" || d.over || p !== d.turn) throw Error("Aguarde sua vez de disparar.");
    fire(s, p, c.r, c.c, time);
  },
  over: (s) => s.data.over,
  round: (s) => s.data.battleKey,
  view(s, p) {
    const d = s.data, ownGrid = [grid(-1), grid(-1)], ownShips = [[], []], incomingShots = [grid(0), grid(0)], enemyViewShots = [grid(0), grid(0)];
    ownGrid[p] = d.grids[p];
    ownShips[p] = d.fleets[p];
    incomingShots[p] = d.shots[1 - p];
    enemyViewShots[p] = d.shots[p];
    return { names: s.players.map((p2) => p2.name), ownGrid, ownShips, incomingShots, enemyViewShots, enemySunk: d.fleets[1 - p].filter((x) => x.hits.length === x.size).length, fleetReady: d.ready, turn: d.turn, winner: d.winner, over: d.over, turnLimit: d.turnLimit, turnDeadline: d.deadline, battleKey: d.battleKey, lastShotText: d.lastShotText, last: d.last, navalWins: d.wins, navalRounds: d.rounds };
  }
};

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
  const deck2 = [...cards, ...cards].map((c) => ({ ...c, key: c.name, rev: false, by: 0, seen: false }));
  for (let i = deck2.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [deck2[i], deck2[j]] = [deck2[j], deck2[i]];
  }
  d.g = { theme: d.theme, roundKey: crypto.randomUUID(), cards: deck2, flipped: [], turn: d.starter, locked: false, over: false, draw: false, winner: 0, lastMsg: "" };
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

// the-mind/cloud-game.mjs
var TOTAL_ROUNDS = 6;
var MAX_MISTAKES = 3;
var NUMBER_LIMIT = 72;
var MIN_PLAYERS2 = 2;
var MAX_PLAYERS2 = 4;
var MODES = ["classic", "hard", "quick", "duel", "blind"];
var isAscending = (mode) => mode === "classic" || mode === "hard";
var errorLimit = (mode) => mode === "hard" ? 1 : MAX_MISTAKES;
var directionFor = (round, mode) => !isAscending(mode) && round % 2 === 0 ? "desc" : "asc";
var pileFor = (card) => card % 2 === 0 ? "desc" : "asc";
var emptyPiles = () => ({ asc: null, desc: null });
function deal2(round, playerCount, mode) {
  const count = 2 + Math.floor((round - 1) / 2);
  const deck2 = Array.from({ length: isAscending(mode) ? 100 : NUMBER_LIMIT }, (_, index2) => index2 + 1);
  const cards = new Uint32Array(count * playerCount);
  crypto.getRandomValues(cards);
  for (const [index2, random] of cards.entries()) {
    const next = index2 + Math.floor(random / 2 ** 32 * (deck2.length - index2));
    [deck2[index2], deck2[next]] = [deck2[next], deck2[index2]];
  }
  if (mode === "duel" && deck2.slice(0, cards.length).every((card) => pileFor(card) === pileFor(deck2[0]))) {
    const last = cards.length - 1;
    const opposite = deck2.findIndex((card) => pileFor(card) !== pileFor(deck2[0]));
    [deck2[last], deck2[opposite]] = [deck2[opposite], deck2[last]];
  }
  return Array.from({ length: playerCount }, (_, seat) => deck2.slice(seat * count, (seat + 1) * count).sort((a, b) => a - b));
}
function startMindMatch(state, mode) {
  state.phase = "game";
  state.data = {
    matchId: crypto.randomUUID(),
    round: 1,
    settings: state.data.settings,
    mode,
    hands: deal2(1, state.players.length, mode),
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
  data.hands = deal2(data.round, state.players.length, data.mode);
  if (data.mode === "duel") data.piles = emptyPiles();
  if (data.mode === "blind") {
    data.blindPlays = [];
    data.revealCorrect = null;
  }
}
function playBlind(data, hand, index2) {
  const [card] = hand.splice(index2, 1);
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
  const id2 = players[seat].id;
  if (assist.votes.includes(id2)) throw new Error("Seu voto já foi confirmado.");
  assist.votes.push(id2);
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
  maxPlayers: MAX_PLAYERS2,
  capacity: (state) => state.data.settings?.capacity ?? MAX_PLAYERS2,
  fields: { start: ["mode"], play: ["card"], next: [], assist: ["matchId"], rematch: [] },
  acceptPreviousRevision(state, seat, command) {
    return command.type === "assist" && Number.isInteger(command.revision) && command.revision >= 0 && command.revision < state.revision && command.matchId === state.data.matchId && command.round === state.data.round;
  },
  create: (config) => ({
    settings: {
      mode: MODES.includes(config?.mode) ? config.mode : "classic",
      capacity: [2, 3, 4].includes(config?.capacity) ? config.capacity : MAX_PLAYERS2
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
      if (players.length < MIN_PLAYERS2 || players.length > MAX_PLAYERS2)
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
    const index2 = hand.indexOf(command.card);
    if (index2 < 0) throw new Error("Esta carta não está na sua mão.");
    if (mode === "blind") {
      playBlind(data, hand, index2);
      return;
    }
    let remaining = data.hands.flat();
    const direction = mode === "duel" ? pileFor(command.card) : directionFor(data.round, mode);
    if (mode === "duel") remaining = remaining.filter((card) => pileFor(card) === direction);
    const expected = direction === "asc" ? Math.min(...remaining) : Math.max(...remaining);
    const correct = command.card === expected;
    hand.splice(index2, 1);
    data.lastPlay = { card: command.card, seat, correct, round: data.round };
    if (mode === "duel") data.piles[direction] = data.lastPlay;
    if (!correct) data.mistakes++;
    if (data.mistakes >= errorLimit(mode)) data.outcome = "loss";
    else completeRound(state);
  },
  over: (state) => ["win", "loss"].includes(state.data.outcome),
  round: (state) => state.data.matchId,
  view({ data, players }, seat) {
    const cardCounts = players.map((_, index2) => data.hands[index2]?.length ?? 0);
    const mode = data.mode ?? "quick";
    const revealCorrect = mode === "blind" ? data.revealCorrect : null;
    const review = revealCorrect !== null;
    return {
      matchId: data.matchId,
      round: data.round,
      totalRounds: TOTAL_ROUNDS,
      mode,
      direction: directionFor(data.round, mode),
      settings: data.settings ?? { mode: "quick", capacity: MAX_PLAYERS2 },
      hand: [...data.hands[seat] || []],
      cardCounts: mode === "blind" && !review ? cardCounts.map((count, index2) => index2 === seat ? count : null) : cardCounts,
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

// ludo/game.mjs
var TRACK = [
  [6, 1],
  [6, 2],
  [6, 3],
  [6, 4],
  [6, 5],
  [5, 6],
  [4, 6],
  [3, 6],
  [2, 6],
  [1, 6],
  [0, 6],
  [0, 7],
  [0, 8],
  [1, 8],
  [2, 8],
  [3, 8],
  [4, 8],
  [5, 8],
  [6, 9],
  [6, 10],
  [6, 11],
  [6, 12],
  [6, 13],
  [6, 14],
  [7, 14],
  [8, 14],
  [8, 13],
  [8, 12],
  [8, 11],
  [8, 10],
  [8, 9],
  [9, 8],
  [10, 8],
  [11, 8],
  [12, 8],
  [13, 8],
  [14, 8],
  [14, 7],
  [14, 6],
  [13, 6],
  [12, 6],
  [11, 6],
  [10, 6],
  [9, 6],
  [8, 5],
  [8, 4],
  [8, 3],
  [8, 2],
  [8, 1],
  [8, 0],
  [7, 0],
  [6, 0]
];
var COLORS2 = [
  { id: "vermelho", name: "Vermelho", base: [0, 0], start: 0, home: [7, 1], step: [0, 1] },
  { id: "verde", name: "Verde", base: [0, 9], start: 13, home: [1, 7], step: [1, 0] },
  { id: "amarelo", name: "Amarelo", base: [9, 9], start: 26, home: [7, 13], step: [0, -1] },
  { id: "azul", name: "Azul", base: [9, 0], start: 39, home: [13, 7], step: [-1, 0] }
];
var SAFE = /* @__PURE__ */ new Set([0, 8, 13, 21, 26, 34, 39, 47]);
var BASE = -1;
var HOME = 51;
var FINISH = 56;
function goalFor(mode) {
  return mode === "quick" ? 1 : 4;
}
function createGame(count, mode = "classic") {
  if (![2, 3, 4].includes(count)) throw new RangeError("Escolha de 2 a 4 jogadores.");
  const seats = count === 2 ? [0, 2] : COLORS2.slice(0, count).map((_, index2) => index2);
  return {
    players: seats.map((color) => ({ color, pieces: Array(4).fill(BASE) })),
    turn: 0,
    die: null,
    phase: "roll",
    winner: null,
    mode
  };
}
function trackIndex(color, progress) {
  return progress >= 0 && progress < HOME ? (COLORS2[color].start + progress) % TRACK.length : null;
}
function target(progress, die) {
  if (progress === BASE) return die === 6 ? 0 : null;
  return progress + die <= FINISH ? progress + die : null;
}
function legalMoves(game) {
  if (game.phase !== "move") return [];
  const { pieces, color } = game.players[game.turn];
  return pieces.flatMap((progress, piece) => {
    const to = target(progress, game.die);
    if (to === null) return [];
    const index2 = trackIndex(color, to);
    if (index2 !== null && !SAFE.has(index2) && pieces.includes(to)) return [];
    return [{ piece, to }];
  });
}
function roll(game, die) {
  if (game.phase !== "roll" || !Number.isInteger(die) || die < 1 || die > 6) return game;
  const next = { ...game, die, phase: "move" };
  return legalMoves(next).length ? next : nextTurn(next);
}
function pass(game) {
  if (game.phase !== "pass") return game;
  return nextTurn(game);
}
function nextTurn(game) {
  return { ...game, phase: "roll", turn: (game.turn + 1) % game.players.length };
}
function move(game, piece) {
  const selected = legalMoves(game).find((option) => option.piece === piece);
  if (!selected) return null;
  const { to } = selected;
  const { color } = game.players[game.turn];
  const square2 = trackIndex(color, to);
  const captures = [];
  const players = game.players.map((player, index2) => {
    if (index2 === game.turn) {
      return { ...player, pieces: player.pieces.map((progress, id2) => id2 === piece ? to : progress) };
    }
    if (square2 === null || SAFE.has(square2)) return player;
    return { ...player, pieces: player.pieces.map((progress, id2) => {
      if (trackIndex(player.color, progress) !== square2) return progress;
      captures.push({ color: player.color, piece: id2 });
      return BASE;
    }) };
  });
  const arrived = players[game.turn].pieces.filter((progress) => progress === FINISH).length;
  const winner = arrived >= goalFor(game.mode) ? game.turn : null;
  const extra = game.die === 6 && winner === null;
  return {
    game: {
      ...game,
      players,
      winner,
      turn: winner !== null || extra ? game.turn : (game.turn + 1) % players.length,
      phase: winner === null ? "roll" : "finished"
    },
    captures,
    extra,
    to
  };
}

// ludo/cloud-game.mjs
var participants = (state) => state.players.filter((player) => !player.left);
function startMatch(state) {
  const players = participants(state);
  if (players.length < 2 || players.length > state.data.capacity)
    throw Error("Reúna de 2 a 4 jogadores para começar.");
  if (players.some((player) => !player.online)) throw Error("Aguarde todos se conectarem.");
  state.players = players;
  state.phase = "game";
  state.data.match = createGame(players.length, state.data.mode);
  state.data.matchId = crypto.randomUUID();
  state.data.outcome = null;
  state.data.lastMove = null;
}
function rollDie() {
  const value = new Uint8Array(1);
  do {
    crypto.getRandomValues(value);
  } while (value[0] >= 252);
  return value[0] % 6 + 1;
}
var ludoAdapter = {
  game: "ludo",
  prefix: "ludo",
  maxPlayers: 4,
  capacity: (state) => state.data.capacity,
  fields: { start: [], roll: [], move: ["piece"], pass: [], rematch: [] },
  create: (config) => ({
    capacity: [2, 3, 4].includes(config?.capacity) ? config.capacity : 4,
    mode: config?.mode === "quick" ? "quick" : "classic",
    match: null,
    matchId: null,
    outcome: null,
    lastMove: null
  }),
  join() {
  },
  onLeave(state) {
    if (state.phase !== "game") return false;
    state.data.outcome = "abandoned";
    if (state.players.every((player) => player.left)) state.phase = "closed";
    else state.phase = "result";
    return true;
  },
  command(state, seat, command) {
    const { data } = state;
    if (command.type === "start" || command.type === "rematch") {
      if (command.type === "start") {
        if (state.phase !== "lobby") throw Error("A partida já começou.");
        if (state.players[seat].id !== state.leaderId) throw Error("Somente o líder pode começar a partida.");
      } else if (command.round !== data.matchId || state.phase !== "result") {
        throw Error("Confira a rodada antes de começar a revanche.");
      }
      startMatch(state);
      return;
    }
    if (state.phase !== "game" || command.round !== data.matchId) throw Error("Esta partida não aceita jogadas agora.");
    if (state.players.some((player) => player.left || !player.online)) throw Error("Aguarde todos se reconectarem.");
    if (seat !== data.match.turn) throw Error("Aguarde sua vez.");
    if (command.type === "roll" && data.match.phase === "roll") {
      data.match = roll(data.match, rollDie());
      data.lastMove = null;
    } else if (command.type === "pass" && data.match.phase === "pass") {
      data.match = pass(data.match);
      data.lastMove = null;
    } else if (command.type === "move") {
      const result2 = move(data.match, command.piece);
      if (!result2) throw Error("Escolha uma peça que possa avançar.");
      data.match = result2.game;
      data.lastMove = { seat, captures: result2.captures, extra: result2.extra, to: result2.to };
      if (result2.game.winner !== null) {
        data.outcome = "win";
        state.phase = "result";
      }
    } else {
      throw Error("Ação indisponível nesta etapa.");
    }
  },
  over: (state) => state.phase === "result",
  round: (state) => state.data.matchId,
  rematchPlayers: participants,
  view: ({ data }) => ({ ...data })
};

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
  const result2 = snapshot();
  if (record) frames.push(result2);
  return { balls: result2, first, sunk, rail, frames, events };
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
function ballGroup(id2, count) {
  if (id2 === 0 || id2 === 8) return null;
  if (count === 3) return THREE_GROUPS.findIndex((group) => group.includes(id2));
  return id2 < 8 ? 0 : 1;
}
var teamFor = (seat, count) => count === 4 ? seat % 2 : seat;
function pocketedBalls(game) {
  if (game.pocketed) return game.pocketed;
  const latest = game.lastShot?.sunk ?? [];
  const down = game.balls.filter((ball) => ball.down && ball.id !== 0).map((ball) => ball.id);
  return [...down.filter((id2) => !latest.includes(id2)), ...latest.filter((id2) => down.includes(id2))];
}
function createGame2(count, { tableChoice = "random", random = Math.random } = {}) {
  if (![2, 3, 4].includes(count)) throw new RangeError("Escolha de 2 a 4 jogadores.");
  const rack = count === 3 ? RACK.filter((id2) => id2 < 14) : RACK;
  const balls = [{ id: 0, x: WIDTH / 4, y: HEIGHT / 2, down: false }];
  let index2 = 0;
  for (let row = 0; index2 < rack.length; row++) {
    for (let col = 0; col <= row && index2 < rack.length; col++) {
      balls.push({
        id: rack[index2++],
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
function canHit(game, id2) {
  if (id2 === null || id2 === 0) return false;
  const assigned = game.groups[teamFor(game.turn, game.count)];
  if (id2 === 8) return assigned !== null && !game.balls.some((ball) => !ball.down && ballGroup(ball.id, game.count) === assigned);
  return assigned === null || ballGroup(id2, game.count) === assigned;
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
  const groups3 = game.groups.slice();
  const scored = sunk.map((id2) => ballGroup(id2, count)).filter((group) => group !== null);
  if (groups3[team] === null && !foulReason && scored.length) {
    groups3[team] = scored[0];
    groups3[1 - team] = 1 - scored[0];
  }
  const continues = !foulReason && scored.includes(groups3[team]);
  const nextSeats = game.nextSeats.slice();
  if (count === 4) nextSeats[team] = (turn + 2) % 4;
  const nextTeam = continues ? team : (team + 1) % groups3.length;
  if (winner === null && foulReason) balls[0].down = true;
  const pocketed = [...pocketedBalls(game), ...sunk.filter((id2) => id2 !== 0 && (id2 !== 8 || count !== 3 || legalBlack))];
  return {
    ...game,
    balls,
    pocketed,
    groups: groups3,
    nextSeats,
    winner,
    shot: game.shot + 1,
    turn: winner === null ? nextSeats[nextTeam] : turn,
    phase: winner !== null ? "finished" : foulReason ? "place" : "aim",
    lastShot: { angle, power, speed, spinX, spinY, rollDrag: FELT_DRAG, from: game.balls, sunk, foul: foulReason, continues, seat: turn }
  };
}

// sinuca/cloud-game.mjs
var participants2 = (state) => state.players.filter((player) => !player.left);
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
    state.phase = participants2(state).length ? "result" : "closed";
    return true;
  },
  command(state, seat, command) {
    const { data } = state;
    if (command.type === "start" || command.type === "rematch") {
      const players = participants2(state);
      if (command.type === "start" && (state.phase !== "lobby" || state.players[seat].id !== state.leaderId))
        throw Error("Somente o líder pode começar a partida.");
      if (command.type === "rematch" && (state.phase !== "result" || command.round !== data.matchId))
        throw Error("Confira a rodada antes de começar a revanche.");
      if (players.length < 2 || players.some((player) => !player.online))
        throw Error("Reúna a turma e aguarde todos se conectarem.");
      const tableChoice = (command.type === "start" ? command.tableTheme : data.tableChoice) ?? "random";
      const match = createGame2(players.length, { tableChoice });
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
  rematchPlayers: participants2,
  view: ({ data }) => ({ ...data, spinSupported: true })
};

// sinal-duplo/game.mjs
var SYMBOL_IDS = Object.freeze(Array.from({ length: 18 }, (_, index2) => index2));
var TOTAL_ROUNDS2 = 8;
var REVEAL_MS = 2e3;
var FLOW_SECONDS = 60;
var FLOW_INPUT_DELAY = 350;
var RELAY_SECONDS = 20;
var RELAY_RETRY_DELAY = 600;
function shuffled(values, random) {
  const result2 = [...values];
  for (let index2 = result2.length - 1; index2 > 0; index2--) {
    const other2 = Math.floor(random() * (index2 + 1));
    [result2[index2], result2[other2]] = [result2[other2], result2[index2]];
  }
  return result2;
}
function createSignalPair(density, previous = [], random = Math.random, mode = "classic") {
  if (density !== 4 && density !== 6) throw new Error("Escolha quatro ou seis símbolos.");
  const deck2 = shuffled(SYMBOL_IDS, random);
  const carry = mode === "chain" ? previous.at(-1) ?? null : null;
  if (carry !== null) {
    deck2.splice(deck2.indexOf(carry), 1);
    const fresh = deck2.findIndex((symbol) => !previous.includes(symbol));
    const [next] = deck2.splice(fresh, 1);
    deck2.unshift(carry, next);
  } else if (previous.includes(deck2[0]) && previous.includes(deck2[1])) {
    [deck2[1], deck2[2]] = [deck2[2], deck2[1]];
  }
  const solution = deck2.slice(0, 2);
  return {
    solution,
    carry,
    reference: shuffled(deck2.slice(0, density), random),
    response: shuffled([...solution, ...deck2.slice(density, 2 * density - 2)], random)
  };
}
function createTripleChallenge(density, previous, random) {
  const deck2 = shuffled(SYMBOL_IDS, random);
  if (deck2[0] === previous?.[0]) [deck2[0], deck2[1]] = [deck2[1], deck2[0]];
  const [common, ab, ac, bc, ...extras] = deck2;
  const perRow = density - 3;
  const references = [[ab, ac], [ab, bc], [ac, bc]].map((pair, index2) => shuffled([common, ...pair, ...extras.slice(index2 * perRow, (index2 + 1) * perRow)], random));
  return {
    reference: references[0],
    extraReferences: references.slice(1),
    solution: [common],
    response: shuffled([common, ab, ac, bc, ...extras.slice(0, density - 4)], random)
  };
}
function createSignalRules({ solo = false, random = Math.random } = {}) {
  const allowedSeconds = solo ? [0, 10, 20] : [10, 20];
  const modes = ["classic", "chain", "flow", "triple", ...solo ? [] : ["relay"]];
  const minimum = solo ? 1 : 2;
  function configFor(source) {
    const density = source?.density ?? 6;
    const mode = source?.mode ?? "classic";
    const seconds = mode === "flow" ? FLOW_SECONDS : mode === "relay" ? RELAY_SECONDS : source?.seconds ?? (solo ? 0 : 10);
    if (![4, 6].includes(density) || mode !== "flow" && !allowedSeconds.includes(seconds)) {
      throw new Error("Escolha a quantidade de símbolos e um tempo válido.");
    }
    if (!modes.includes(mode)) throw new Error("Escolha um modo de jogo válido.");
    return { density, seconds, mode };
  }
  function create(config) {
    return {
      config: configFor({
        density: [4, 6].includes(config?.density) ? config.density : 6,
        seconds: allowedSeconds.includes(config?.seconds) ? config.seconds : solo ? 0 : 10,
        mode: modes.includes(config?.mode) ? config.mode : "classic"
      }),
      capacity: solo ? 1 : [2, 3, 4].includes(config?.capacity) ? config.capacity : 4,
      matchId: null,
      roundId: null,
      round: 0,
      deadline: null,
      pair: null,
      scores: [],
      selections: [],
      roundScores: null,
      winners: []
    };
  }
  function flowPair(data, index2) {
    if (!data.flow.pairs[index2]) {
      const previous = data.flow.pairs.at(-1)?.solution;
      data.flow.pairs.push({ id: crypto.randomUUID(), ...createSignalPair(data.config.density, previous, random) });
    }
    return data.flow.pairs[index2];
  }
  function openRound(state, time) {
    const data = state.data;
    state.phase = "search";
    data.round++;
    data.roundId = crypto.randomUUID();
    data.pair = data.config.mode === "triple" ? createTripleChallenge(data.config.density, data.pair?.solution, random) : createSignalPair(data.config.density, data.pair?.solution, random, data.config.mode);
    data.selections = state.players.map(() => null);
    data.roundScores = null;
    data.deadline = data.config.seconds ? time + data.config.seconds * 1e3 : null;
    if (data.config.mode === "relay") {
      const offset = (data.round - 1) % state.players.length;
      const candidates = [...state.players.slice(offset), ...state.players.slice(0, offset)];
      const holder = candidates.find((player) => player.online && !player.left);
      data.relay = { holderId: holder?.id ?? null, unlockAt: 0, event: null };
    }
  }
  function start(state, time, config = state.data.config) {
    const players = state.players.filter((player) => !player.left);
    if (players.length < minimum) throw new Error("Reúna pelo menos duas pessoas para jogar.");
    if (players.some((player) => !player.online)) throw new Error("Aguarde todos se conectarem para começar.");
    state.players = players;
    const data = state.data;
    data.config = config;
    data.matchId = crypto.randomUUID();
    data.round = 0;
    data.pair = null;
    data.scores = players.map(() => 0);
    data.winners = [];
    delete data.flow;
    delete data.relay;
    if (config.mode === "flow") {
      data.flow = { pairs: [], players: players.map(() => ({ index: 0, earned: null, unlockAt: 0 })) };
      flowPair(data, 0);
      data.deadline = time + FLOW_SECONDS * 1e3;
      state.phase = "search";
    } else {
      openRound(state, time);
    }
  }
  function reveal(state, time) {
    const data = state.data;
    data.roundScores = data.relay ? state.players.map((player) => player.id === data.relay.holderId ? -1 : 0) : data.selections.map((selection) => selection?.filter((symbol) => data.pair.solution.includes(symbol)).length ?? 0);
    data.scores = data.scores.map((score, seat) => score + data.roundScores[seat]);
    state.phase = "reveal";
    data.deadline = data.config.seconds ? time + REVEAL_MS : null;
  }
  function advance(state, time) {
    if (state.data.round < TOTAL_ROUNDS2) {
      openRound(state, time);
      return;
    }
    finish(state);
  }
  function finish(state) {
    state.phase = "finished";
    const ranking = state.players.flatMap((player, seat) => player.left ? [] : [{ id: player.id, score: state.data.scores[seat] }]);
    const best = Math.max(...ranking.map((entry) => entry.score));
    state.data.winners = ranking.filter((entry) => entry.score === best).map((entry) => entry.id);
    state.data.deadline = null;
  }
  function tick(state, time) {
    const { deadline } = state.data;
    if (deadline === null || !state.players.some((player) => player.online && !player.left)) return false;
    if (time < deadline) return replaceMissingHolder(state);
    if (state.phase === "search" && state.data.flow) finish(state);
    else if (state.phase === "search") reveal(state, time);
    else if (state.phase === "reveal") advance(state, time);
    else return false;
    return true;
  }
  function canSubmit(state, seat, time) {
    const player = state.players[seat];
    const data = state.data;
    return state.phase === "search" && player.online && !player.left && (!data.relay || data.relay.holderId === player.id && time >= data.relay.unlockAt && state.players.some((other2) => other2.id !== player.id && other2.online && !other2.left)) && (data.flow ? time >= data.flow.players[seat].unlockAt : data.selections[seat] === null) && (data.deadline === null || time < data.deadline);
  }
  function revealWhenReady(state, time) {
    if (state.data.flow || state.data.relay) return false;
    if (state.phase === "search" && state.players.some((player) => player.online && !player.left) && state.players.every((player, seat) => player.left || state.data.selections[seat] !== null)) {
      reveal(state, time);
      return true;
    }
    return false;
  }
  function renewRelayChallenge(data) {
    data.roundId = crypto.randomUUID();
    data.pair = createSignalPair(data.config.density, data.pair.solution, random);
  }
  function replaceMissingHolder(state) {
    const { data } = state;
    if (!data.relay || state.phase !== "search") return false;
    const holder = state.players.find((player) => player.id === data.relay.holderId);
    if (holder?.online && !holder.left) return false;
    const next = state.players.find((player) => player.online && !player.left);
    if (!next) return false;
    data.relay = { holderId: next.id, unlockAt: 0, event: { type: "absence" } };
    renewRelayChallenge(data);
    return true;
  }
  function onLeave(state, time) {
    if (state.data.relay && ["search", "reveal"].includes(state.phase) && state.players.filter((player) => !player.left).length === 1) {
      state.data.roundScores ??= state.players.map(() => 0);
      finish(state);
      return true;
    }
    return replaceMissingHolder(state) || revealWhenReady(state, time);
  }
  function submitRelay(state, seat, targetId, selection, time) {
    const { data } = state;
    const fromId = state.players[seat].id;
    const target2 = state.players.find((player) => player.id === targetId && player.id !== fromId && player.online && !player.left);
    if (!target2) throw new Error("Escolha outro jogador conectado para receber o desafio.");
    const correct = selection.every((symbol) => data.pair.solution.includes(symbol));
    if (correct) {
      data.scores[seat]++;
      data.relay = { holderId: target2.id, unlockAt: 0, event: { type: "pass", fromId } };
    } else {
      data.relay.unlockAt = time + RELAY_RETRY_DELAY;
      data.relay.event = { type: "miss" };
    }
    renewRelayChallenge(data);
  }
  function isCurrentRound(data, command2, seat) {
    const roundId = data.flow ? data.flow.pairs[data.flow.players[seat]?.index]?.id : data.roundId;
    return command2.matchId === data.matchId && command2.roundId === roundId;
  }
  function command(state, seat, input, time) {
    const data = state.data;
    const { type } = input;
    if (["configure", "start", "rematch"].includes(type)) {
      if (state.players[seat].id !== state.leaderId) throw new Error("Apenas o líder pode fazer isso.");
      if (type === "rematch") {
        if (state.phase !== "finished") throw new Error("A partida ainda não terminou.");
        start(state, time);
        return;
      }
      if (state.phase !== "lobby") throw new Error("A partida já começou.");
      const config = configFor({
        density: input.density ?? data.config.density,
        seconds: input.seconds ?? data.config.seconds,
        mode: input.mode ?? data.config.mode
      });
      if (type === "start") start(state, time, config);
      else data.config = config;
      return;
    }
    if (!isCurrentRound(data, input, seat)) throw new Error("A rodada mudou. Aguarde a atualização.");
    if (type === "next" && solo && state.phase === "reveal" && data.config.seconds === 0) {
      advance(state, time);
      return;
    }
    if (type !== "submit" || !canSubmit(state, seat, time)) throw new Error("O desafio já encerrou ou sua resposta já foi confirmada.");
    const progress = data.flow?.players[seat];
    const pair = progress ? data.flow.pairs[progress.index] : data.pair;
    const selection = input.selection;
    const triple = data.config.mode === "triple";
    if (!Array.isArray(selection) || selection.length < (progress || data.relay ? 2 : 1) || selection.length > (triple ? 1 : 2) || new Set(selection).size !== selection.length || !selection.every((symbol) => pair.response.includes(symbol))) {
      if (triple) throw new Error("Escolha um símbolo da barra de opções.");
      if (progress || data.relay) throw new Error("Escolha dois símbolos da barra de opções.");
      throw new Error("Escolha um ou dois símbolos do painel de resposta.");
    }
    if (data.relay) {
      submitRelay(state, seat, input.targetId, selection, time);
      return;
    }
    if (progress) {
      progress.earned = selection.filter((symbol) => pair.solution.includes(symbol)).length;
      data.scores[seat] += progress.earned;
      progress.index++;
      progress.unlockAt = time + FLOW_INPUT_DELAY;
      flowPair(data, progress.index);
      return;
    }
    data.selections[seat] = [...selection];
    revealWhenReady(state, time);
  }
  function view(state, seat, time) {
    const data = state.data;
    const progress = data.flow?.players[seat];
    const pair = progress ? data.flow.pairs[progress.index] : data.pair;
    const revealed = !progress && (state.phase === "reveal" || state.phase === "finished");
    return {
      config: { ...data.config },
      matchId: data.matchId,
      roundId: progress ? pair.id : data.roundId,
      round: progress ? progress.index + 1 : data.round,
      totalRounds: TOTAL_ROUNDS2,
      deadline: data.deadline,
      now: time,
      reference: [...pair?.reference ?? []],
      response: [...pair?.response ?? []],
      ...pair?.extraReferences && { extraReferences: pair.extraReferences.map((symbols) => [...symbols]) },
      carry: pair?.carry ?? null,
      earned: progress?.earned ?? null,
      unlockAt: progress?.unlockAt ?? data.relay?.unlockAt ?? 0,
      ...data.relay && { relay: { holderId: data.relay.holderId, event: data.relay.event } },
      selection: data.selections[seat] ? [...data.selections[seat]] : null,
      solution: revealed ? [...data.pair.solution] : null,
      scores: [...data.scores],
      roundScores: revealed ? [...data.roundScores] : null,
      winners: [...data.winners],
      submissions: data.selections.filter(Boolean).length,
      canSubmit: canSubmit(state, seat, Math.max(time, progress?.unlockAt ?? data.relay?.unlockAt ?? 0))
    };
  }
  return { create, view, command, tick, onLeave, isCurrentRound };
}

// sinal-duplo/cloud-game.mjs
var rules = createSignalRules();
var settings = ["density", "seconds", "mode"];
var signalAdapter = {
  game: "sinal-duplo",
  prefix: "sinal",
  maxPlayers: 4,
  capacity: (state) => state.data.capacity,
  fields: { configure: settings, start: settings, submit: ["matchId", "roundId", "selection", "targetId"], rematch: [] },
  create: rules.create,
  join() {
  },
  tick: rules.tick,
  onLeave: (state, _seat, time) => rules.onLeave(state, time),
  command: rules.command,
  view: rules.view,
  over: (state) => state.phase === "finished",
  round: (state) => state.data.matchId,
  rematchPlayers: (state) => state.players.filter((player) => !player.left),
  // A queda individual não congela o relógio de uma disputa por precisão.
  pauseParticipants: () => [],
  acceptPreviousRevision(state, seat, command) {
    return command.type === "submit" && state.phase === "search" && Number.isInteger(command.revision) && command.revision >= 0 && command.revision < state.revision && rules.isCurrentRound(state.data, command, seat);
  }
};

// turma/child-game.mjs
function createPartyChild({ current, players, config, now = Date.now() }) {
  const game = getPartyGame(current?.game), chosen = (current?.players || []).map((id2) => players.find((p) => p.id === id2));
  if (!game || chosen.some((p) => !p || p.left) || chosen.length < game.min || chosen.length > game.max) throw Error("Participantes inválidos para este jogo.");
  const leader = chosen.find((p) => p.id === current.leaderId);
  if (!leader) throw Error("Líder inválido.");
  const options = { leader: { id: leader.id, name: leader.name }, now, config };
  const startAdapter = game.id === "ludo" ? ludoAdapter : game.id === "sinuca" ? sinucaAdapter : null;
  let engine;
  if (game.id === "uno") engine = createUno(options);
  else if (game.id === "stop") engine = createStop(options);
  else if (game.id === "forca") engine = createHangman({ ...options, config: { ...config, mode: "online" } });
  else if (game.id === "traco") engine = createTrace(options);
  else if (["damas", "xadrez"].includes(game.id)) engine = createBoardRoom({ ...options, game: game.id });
  else if (["entre-pontos", "connect-four", "jogo-da-velha"].includes(game.id)) engine = createDuel(game.id, options);
  else if (startAdapter) engine = persistentEngine(startAdapter).create({ ...options, config: { capacity: chosen.length, mode: current.mode } });
  else if (game.id === "sinal-duplo") engine = persistentEngine(signalAdapter).create({ ...options, config: { ...config, capacity: chosen.length } });
  else engine = persistentEngine({ "blackjack": blackjackAdapter, "batalha-naval": navalAdapter, "jogo-da-memoria": memoryAdapter, "the-mind": mindAdapter }[game.id]).create(options);
  for (const player of chosen) {
    if (player.id === leader.id) continue;
    const result2 = engine.dispatch(player.id, { type: "join", name: player.name }, now);
    if (!result2.ok) throw Error(result2.error);
  }
  if (startAdapter) {
    const command = { type: "start", revision: engine.checkpoint().revision };
    if (game.id === "sinuca") command.tableTheme = config?.tableTheme;
    const result2 = engine.dispatch(leader.id, command, now);
    if (!result2.ok) throw Error(result2.error);
  }
  const state = engine.checkpoint(), seen = Object.fromEntries(chosen.map((p) => [p.id, now]));
  return { code: current.code, game: game.id, state, seen, views: chosen.map((p) => ({ user_id: p.id, view: engine.view(p.id, now) })) };
}

// supabase/functions/turma/handler.mjs
async function handlePartyRequest(request, env) {
  const { url, serviceKey, fetch: fetcher = globalThis.fetch, now = Date.now } = env;
  const origin = request.headers.get("origin") || "", allowed = !origin || origin === "https://prisma-io.netlify.app" || /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin);
  const headers = { "Access-Control-Allow-Origin": allowed ? origin || "*" : "https://prisma-io.netlify.app", "Access-Control-Allow-Headers": "authorization,apikey,content-type,x-client-info", "Access-Control-Allow-Methods": "GET, POST, OPTIONS", "Vary": "Origin", "Cache-Control": "no-store", "Content-Type": "application/json; charset=utf-8" };
  const reply = (body, status = 200) => new Response(JSON.stringify(body), { status, headers });
  if (!allowed) return reply({ error: "Origem não autorizada." }, 403);
  if (request.method === "OPTIONS") return new Response(null, { status: 204, headers });
  if (request.method === "GET") return reply({ service: "turma", version: 1, configured: Boolean(url && serviceKey) });
  if (request.method !== "POST") return reply({ error: "Método não permitido." }, 405);
  if (!url || !serviceKey) return reply({ error: "O servidor da turma ainda não foi configurado." }, 503);
  const authorization = request.headers.get("authorization") || "";
  if (!/^Bearer [A-Za-z0-9._-]+$/.test(authorization) || authorization.length > 6e3) return reply({ error: "Entre novamente para recuperar sua identificação." }, 401);
  const serverHeaders = { apikey: serviceKey, "Content-Type": "application/json" };
  if (!serviceKey.startsWith("sb_secret_")) serverHeaders.Authorization = "Bearer " + serviceKey;
  async function api(route, { method = "GET", body, auth = false } = {}) {
    const response = await fetcher(url + route, { method, headers: auth ? { apikey: serviceKey, Authorization: authorization } : serverHeaders, body: body === void 0 ? void 0 : JSON.stringify(body), signal: AbortSignal.timeout(1e4) });
    const result2 = await response.json().catch(() => null);
    if (!response.ok) {
      if (result2?.message === "Limite de salas ativas atingido." || result2?.message === "Muitas ações. Aguarde um momento.") throw { status: 429, message: result2.message };
      throw { status: auth ? 401 : 503, message: auth ? "Sua identificação expirou. Tente novamente." : "Não foi possível sincronizar a turma. Tente novamente." };
    }
    return result2;
  }
  const validId3 = (value) => typeof value === "string" && /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(value);
  try {
    const user = await api("/auth/v1/user", { auth: true });
    if (!validId3(user?.id)) return reply({ error: "Identificação inválida." }, 401);
    const text = await request.text();
    if (text.length > 16e3) return reply({ error: "Ação muito grande." }, 413);
    let input;
    try {
      input = JSON.parse(text);
    } catch {
      return reply({ error: "Ação inválida." }, 400);
    }
    if (!["create", "join", "sync", "leave", "command"].includes(input?.action) || !/^turma-[a-z0-9]{7}$/.test(input.code || "")) return reply({ error: "Confira o código da turma." }, 400);
    if (input.action !== "sync" && !validId3(input.requestId)) return reply({ error: "Identificador da ação inválido." }, 400);
    const actor = user.id, code = input.code, name = String(input.name || "Jogador").trim().slice(0, 20) || "Jogador";
    const route = "/rest/v1/prisma_rooms?code=eq." + code + "&select=*";
    const responseView = async () => {
      const rows = await api("/rest/v1/prisma_room_views?room_code=eq." + code + "&user_id=eq." + actor + "&select=version,view");
      if (!rows?.[0]) return reply({ error: "Sua participação na turma não foi encontrada." }, 403);
      return reply({ code, ...rows[0] });
    };
    for (let retry = 0; retry < 5; retry++) {
      const time = now(), row = (await api(route))?.[0];
      if (row && row.game !== "turma") return reply({ error: "Este código pertence a outra sala." }, 400);
      if (row && Date.parse(row.expires_at) <= time) return reply({ error: "Esta sala da turma expirou após ficar vazia." }, 410);
      if (input.action !== "create" && !row) return reply({ error: "Sala da turma não encontrada. Peça um novo convite." }, 404);
      if (row && input.action !== "sync") {
        const receipts = await api("/rest/v1/prisma_room_requests?room_code=eq." + code + "&request_id=eq." + input.requestId + "&user_id=eq." + actor + "&select=request_id");
        if (receipts?.length) return responseView();
      }
      if (input.action === "create" && row) return reply({ error: "Este código já está em uso. Tente criar outra turma." }, 409);
      let engine = input.action === "create" ? createParty({ leader: { id: actor, name }, now: time }) : restoreParty(row.state), state = engine.checkpoint();
      const self = state.players.find((p) => p.id === actor), seen = { ...row?.last_seen || {} };
      if (!["create", "join"].includes(input.action) && (!self || self.left)) return reply({ error: "Você não participa desta turma." }, 403);
      if (input.action === "join") {
        const joined = engine.dispatch(actor, { type: "join", name }, time);
        if (!joined.ok) return reply({ error: joined.error }, 409);
      }
      if (input.action !== "leave") {
        seen[actor] = time;
        engine.dispatch(actor, { type: "presence", online: true }, time);
      }
      for (const player of engine.checkpoint().players) {
        if (player.id === actor || player.left) continue;
        if (!Number.isFinite(Number(seen[player.id])) || time - Number(seen[player.id]) > 3e4) engine.dispatch(player.id, { type: "presence", online: false }, time);
      }
      const previous = engine.checkpoint();
      if (previous.current) {
        const active = (await api("/rest/v1/prisma_rooms?code=eq." + previous.current.code + "&select=code,expires_at"))?.[0];
        if (!active || Date.parse(active.expires_at) <= time) engine.dispatch(previous.leaderId, { type: "return" }, time);
      }
      let child = null;
      if (input.action === "command") {
        const command = input.command;
        if (!command || !["launch", "return", "remove"].includes(command.type)) return reply({ error: "Ação não permitida." }, 400);
        const result2 = engine.dispatch(actor, { type: command.type, game: command.game, playerId: command.playerId, config: command.config }, time);
        if (!result2.ok) return reply({ error: result2.error }, 409);
        if (command.type === "launch") {
          state = engine.checkpoint();
          try {
            child = createPartyChild({ current: state.current, players: state.players, config: command.config, now: time });
          } catch (error) {
            return reply({ error: error.message || "Configuração inválida." }, 400);
          }
        }
      } else if (input.action === "leave") {
        engine.dispatch(actor, { type: "leave" }, time);
        delete seen[actor];
      }
      state = engine.checkpoint();
      const all = [...state.players, ...(row?.state?.players || []).filter((p) => !state.players.some((current) => current.id === p.id)).map((p) => ({ ...p, left: true }))];
      const views = all.map((p) => ({ user_id: p.id, view: p.left ? { removed: true, code, game: "turma", phase: state.phase, players: [], version: state.version, now: time } : { ...engine.view(p.id, time), code } }));
      const outcome = await api("/rest/v1/rpc/prisma_commit_party", { method: "POST", body: { p_code: code, p_expected: row?.version ?? -1, p_actor: actor, p_state: state, p_seen: seen, p_views: views, p_request: input.action === "sync" ? null : input.requestId, p_child: child } });
      if (outcome === "conflict") continue;
      if (outcome === "missing") return reply({ error: "A sala da turma expirou ou foi encerrada." }, 410);
      if (outcome === "applied" || outcome === "duplicate") return responseView();
      throw Error("Falha ao gravar a turma.");
    }
    return reply({ error: "A turma recebeu ações ao mesmo tempo. Tente novamente." }, 409);
  } catch (error) {
    return reply({ error: error?.status ? error.message : "Não foi possível sincronizar a turma. Tente novamente." }, error?.status || 503);
  }
}

// <stdin>
var keys = JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") || "{}");
Deno.serve((request) => handlePartyRequest(request, { url: Deno.env.get("SUPABASE_URL"), serviceKey: keys.default || Object.values(keys).find((value) => typeof value === "string" && value.startsWith("sb_secret_")) || Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") }));
