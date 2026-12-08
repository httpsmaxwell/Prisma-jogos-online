/* QRCode.js (MIT) is vendored in vendor/. Invitation contents never leave this page. */
(() => {
  const scriptUrl = document.currentScript?.src || new URL('prisma-qr.js', location.href).href;
  const vendorUrl = new URL('vendor/qrcode.min.js', scriptUrl).href;
  let library, dialog, graphic, message, link, opener;
  function loadLibrary() {
    if (window.QRCode) return Promise.resolve();
    if (!library) library = new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = vendorUrl;
      script.onload = resolve;
      script.onerror = () => { script.remove(); library = null; reject(new Error('QR indisponível')); };
      document.head.append(script);
    });
    return library;
  }
  function createDialog() {
    if (dialog) return;
    dialog = document.createElement('dialog');
    dialog.className = 'pq-dialog';
    dialog.setAttribute('aria-labelledby', 'pq-title');
    dialog.innerHTML = '<div class="pq-top"><h2 id="pq-title">Entrar pelo celular</h2><button class="sec" type="button" aria-label="Fechar QR Code">✕</button></div><p>Aponte a câmera para o QR Code e abra o convite. Mantenha a sala aberta enquanto seu amigo entra.</p><div class="pq-code" role="img" aria-label="QR Code com o link de convite da sala"></div><p class="pq-message" role="status"></p><a class="pq-link" target="_blank" rel="noopener"></a>';
    graphic = dialog.querySelector('.pq-code');
    message = dialog.querySelector('.pq-message');
    link = dialog.querySelector('a');
    dialog.querySelector('button').onclick = () => dialog.close();
    dialog.addEventListener('close', () => { graphic.replaceChildren(); opener?.focus(); });
    document.body.append(dialog);
  }
  async function show(value, source = document.activeElement) {
    let url;
    try { url = new URL(value, location.href); } catch { return false; }
    if (!['https:', 'http:'].includes(url.protocol) || url.origin !== location.origin || !/^#[a-z-]+-[a-z0-9]{7}$/i.test(url.hash)) return false;
    createDialog();
    opener = source;
    graphic.replaceChildren();
    link.textContent = url.href;
    link.href = url.href;
    message.textContent = 'Preparando QR Code…';
    if (!dialog.open) dialog.showModal();
    try {
      await loadLibrary();
      if (!dialog.open || link.href !== url.href) return false;
      new window.QRCode(graphic, {text:url.href, width:240, height:240, colorDark:'#000000', colorLight:'#ffffff', correctLevel:window.QRCode.CorrectLevel.M});
      // The library puts its own title on the generated wrapper; the dialog already exposes the URL.
      graphic.removeAttribute('title');
      message.textContent = 'Escaneie para entrar nesta sala.';
      return true;
    } catch {
      message.textContent = 'Não foi possível gerar o QR Code. Use o link abaixo ou copie o código da sala.';
      return false;
    }
  }
  function mount(target, {getUrl, isReady = () => true} = {}) {
    if (typeof target === 'string') target = document.querySelector(target);
    if (!target || target.querySelector('.pq-trigger') || typeof getUrl !== 'function') return null;
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'sec pq-trigger';
    button.textContent = 'Mostrar QR Code';
    button.onclick = () => { if (isReady()) show(getUrl(), button); };
    target.append(button);
    return button;
  }
  window.PrismaQR = {show, mount};
  // All eight waiting rooms expose the copy-link control and one of these code labels.
  const copy = document.getElementById('copy-link');
  const code = document.getElementById('room-code') || document.getElementById('lobby-code');
  if (copy && code) {
    const ready = () => !copy.disabled && /^[a-z-]+-[a-z0-9]{7}$/i.test(code.textContent.trim());
    const button = mount(copy.parentElement, {
      getUrl: () => location.origin + location.pathname + '#' + code.textContent.trim(), isReady:ready
    });
    const update = () => {
      button.disabled = !ready();
      if (!ready() && dialog?.open) dialog.close();
    };
    new MutationObserver(update).observe(copy, {attributes:true, attributeFilter:['disabled']});
    new MutationObserver(update).observe(code, {childList:true, characterData:true, subtree:true});
    update();
  }
})();
