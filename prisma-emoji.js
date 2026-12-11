(() => {
  const EMOJIS = ['👏', '😂', '😮', '🔥', '😎', '🤔', '😅', '🤝'];
  const COOLDOWN_MS = 700;
  let lastSentAt = 0;
  let config = null;
  let root = null;
  let tray = null;
  let trigger = null;
  let stage = null;

  function injectStyles() {
    if (document.getElementById('prisma-emoji-style')) return;
    const style = document.createElement('style');
    style.id = 'prisma-emoji-style';
    style.textContent = `
      .pe-wrap{position:relative;margin:12px 0;z-index:60;display:flex;flex-direction:column;align-items:flex-end;gap:8px;font-family:system-ui,-apple-system,"Segoe UI",Roboto,sans-serif}
      .pe-wrap[hidden]{display:none}
      .pe-tray{display:grid;grid-template-columns:repeat(4,1fr);gap:6px;padding:8px;border-radius:16px;background:var(--card,#232321);border:1px solid var(--line,#363532);box-shadow:0 12px 28px rgba(0,0,0,.28);transform-origin:bottom right;animation:pePop .18s cubic-bezier(.22,1,.36,1)}
      .pe-tray[hidden]{display:none}
      @keyframes pePop{from{opacity:0;transform:scale(.88) translateY(6px)}to{opacity:1;transform:none}}
      .pe-item{min-width:42px;min-height:42px;border:1px solid transparent;border-radius:11px;background:var(--bg,#181817);font-size:1.35rem;line-height:1;cursor:pointer;display:flex;align-items:center;justify-content:center;transition:transform .12s,border-color .12s}
      .pe-item:hover{border-color:var(--p1,#2563eb);transform:scale(1.08)}
      .pe-item:active{transform:scale(.94)}
      .pe-btn{min-width:46px;min-height:46px;padding:0 12px;border-radius:999px;border:1px solid var(--line,#363532);background:var(--card,#232321);color:var(--fg,#f2f0eb);font-size:1.3rem;cursor:pointer;display:flex;align-items:center;justify-content:center;box-shadow:0 6px 18px rgba(0,0,0,.22);transition:transform .15s,border-color .15s}
      .pe-btn:hover{border-color:var(--p1,#2563eb);transform:translateY(-1px)}
      .pe-btn:active{transform:scale(.95)}
      .pe-stage{position:fixed;top:max(18px,env(safe-area-inset-top));left:50%;transform:translateX(-50%);z-index:70;display:flex;flex-direction:column;align-items:center;gap:6px;pointer-events:none}
      .pe-toast{display:inline-flex;align-items:center;gap:8px;padding:8px 14px;border-radius:999px;background:var(--card,#232321);border:1px solid var(--line,#363532);color:var(--fg,#f2f0eb);box-shadow:0 10px 26px rgba(0,0,0,.26);font-size:.9rem;font-weight:700;animation:peFloat 2.2s cubic-bezier(.22,1,.36,1) forwards}
      .pe-toast .pe-e{font-size:1.45rem;line-height:1}
      @keyframes peFloat{0%{opacity:0;transform:translateY(12px) scale(.85)}14%{opacity:1;transform:translateY(0) scale(1.04)}24%{transform:translateY(0) scale(1)}78%{opacity:1;transform:translateY(-4px)}100%{opacity:0;transform:translateY(-18px) scale(.96)}}
      @media (prefers-reduced-motion:reduce){.pe-tray,.pe-toast{animation:none}}
    `;
    document.head.appendChild(style);
  }

  function ensureUI() {
    if (root) return;
    injectStyles();
    stage = document.createElement('div');
    stage.className = 'pe-stage';
    stage.setAttribute('aria-live', 'polite');

    root = document.createElement('div');
    root.className = 'pe-wrap';
    root.innerHTML = `
      <div class="pe-tray" hidden>
        ${EMOJIS.map(e => `<button type="button" class="pe-item" data-emoji="${e}" aria-label="Enviar ${e}">${e}</button>`).join('')}
      </div>
      <button type="button" class="pe-btn" aria-label="Enviar reação aos jogadores" title="Enviar reação aos jogadores" aria-expanded="false">😊 Reações</button>
    `;

    tray = root.querySelector('.pe-tray');
    trigger = root.querySelector('.pe-btn');

    trigger.addEventListener('click', (ev) => {
      ev.stopPropagation();
      tray.hidden = !tray.hidden;
      trigger.setAttribute("aria-expanded",String(!tray.hidden));
    });

    tray.addEventListener('click', (ev) => {
      const btn = ev.target.closest('[data-emoji]');
      if (!btn) return;
      const emoji = btn.dataset.emoji;
      { tray.hidden = true; trigger?.setAttribute("aria-expanded","false"); }
      sendEmoji(emoji);
    });

    document.addEventListener('click', (ev) => {
      if (tray && !tray.hidden && !root.contains(ev.target)) { tray.hidden = true; trigger?.setAttribute("aria-expanded","false"); }
    });

    document.body.appendChild(stage);
    (document.querySelector('main') || document.body).appendChild(root);
  }

  function show(emoji, sender = '') {
    if (!EMOJIS.includes(emoji)) return;
    ensureUI();
    while (stage.children.length >= 3) stage.firstElementChild.remove();
    const toast = document.createElement('div');
    toast.className = 'pe-toast';
    const eSpan = document.createElement('span');
    eSpan.className = 'pe-e';
    eSpan.textContent = emoji;
    toast.appendChild(eSpan);
    if (sender) {
      const label = document.createElement('span');
      label.textContent = String(sender).slice(0, 24);
      toast.appendChild(label);
    }
    stage.appendChild(toast);
    setTimeout(() => toast.remove(), 2250);
  }

  function sendEmoji(emoji) {
    const now = Date.now();
    if (now - lastSentAt < COOLDOWN_MS) return;
    lastSentAt = now;
    const myName = config?.getMyName?.() || 'Você';
    show(emoji, myName);
    if (config?.isOnline?.()) {
      config.send?.({ type: 'prisma-emoji', emoji, from: myName });
    }
  }

  function refresh() {
    if (!root) return;
    const visible = Boolean(config?.isOnline?.()) && (config?.isVisible ? config.isVisible() : true);
    if(root.hidden === visible) root.hidden = !visible;
    if (!visible && tray) { tray.hidden = true; trigger?.setAttribute("aria-expanded","false"); }
  }

  function init(opts) {
    config = opts || {};
    ensureUI();
    refresh();
  }

  function handleMessage(msg) {
    if (!msg || (msg.type !== 'prisma-emoji' && msg.t !== 'prisma-emoji')) return false;
    const sender = msg.from || config?.getPeerName?.() || 'Adversário';
    show(msg.emoji, sender);
    return true;
  }

  window.PrismaEmoji = { init, refresh, show, handleMessage, EMOJIS };
})();
