const key = 'prisma_arco_hud';
const dialog = document.getElementById('hud-preferences');
const opener = document.getElementById('open-hud-preferences');
const arena = document.getElementById('game');
const fields = [...dialog.querySelectorAll('input[type="radio"]')];

function apply(settings) {
  const left = settings?.side === 'left';
  const large = settings?.size === 'large';
  for (const target of [arena, dialog]) {
    target.toggleAttribute('data-hud-left-handed', left);
    target.toggleAttribute('data-hud-large', large);
  }
  for (const field of fields) {
    field.checked = field.value === (field.name === 'hud-side' ? left ? 'left' : 'right' : large ? 'large' : 'standard');
  }
}

function load() {
  let settings;
  try { settings = JSON.parse(localStorage.getItem(key)); } catch {}
  apply(settings);
}

dialog.addEventListener('change', event => {
  if (!fields.includes(event.target)) return;
  const settings = {
    side: dialog.querySelector('[name="hud-side"]:checked').value,
    size: dialog.querySelector('[name="hud-size"]:checked').value,
  };
  apply(settings);
  try { localStorage.setItem(key, JSON.stringify(settings)); } catch {}
});
opener.onclick = () => { if (!dialog.open) dialog.showModal(); };
document.getElementById('close-hud-preferences').onclick = () => dialog.close();
dialog.addEventListener('close', () => { if (opener.getClientRects().length) opener.focus(); });
window.addEventListener('storage', event => { if (event.key === key || event.key === null) load(); });
load();
