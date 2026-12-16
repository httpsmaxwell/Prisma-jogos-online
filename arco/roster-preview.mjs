import {KITS, WEAPONS} from './game.mjs';
import {weaponArtUrl} from './arsenal.mjs';

const spriteUrl = kit => new URL(`./art/${kit}.png`, import.meta.url);

export function mountRosterPreview(root) {
  root.innerHTML = `
    <button class="sec roster-preview-open" type="button" aria-haspopup="dialog" aria-controls="roster-preview-dialog">Ver personagem equipado</button>
    <dialog id="roster-preview-dialog" class="prisma-dialog" aria-labelledby="roster-preview-title">
      <h2 id="roster-preview-title"></h2>
      <div class="roster-preview-stage" aria-hidden="true">
        <span class="roster-preview-floor"></span>
        <img class="roster-preview-character" alt="" draggable="false">
        <img class="roster-preview-weapon" alt="" draggable="false">
      </div>
      <p class="roster-preview-gear"></p>
      <div class="prisma-dialog-actions roster-preview-actions">
        <button class="sec" type="button" data-turn="-1">Girar à esquerda</button>
        <button class="sec" type="button" data-turn="1">Girar à direita</button>
        <button class="full" type="button" data-close>Voltar</button>
      </div>
    </dialog>`;
  const opener = root.querySelector('button');
  const dialog = root.querySelector('dialog');
  const stage = root.querySelector('.roster-preview-stage');
  const character = root.querySelector('.roster-preview-character');
  const equipment = root.querySelector('.roster-preview-weapon');
  const title = root.querySelector('h2');
  const gear = root.querySelector('.roster-preview-gear');
  let angle = 0;
  let drag;
  let current;

  function rotate(value) {
    angle = (value % 360 + 360) % 360;
    const radians = angle * Math.PI / 180;
    const side = Math.sin(radians);
    const facing = Math.cos(radians);
    stage.style.setProperty('--character-width', Math.max(.5, Math.abs(facing)) * (facing < 0 ? -1 : 1));
    stage.style.setProperty('--character-lean', `${side * 6}deg`);
    stage.style.setProperty('--weapon-position', `${side * 12}px`);
    stage.style.setProperty('--weapon-yaw', `${side * -32}deg`);
    stage.style.setProperty('--floor-shift', `${side * 10}px`);
  }

  function render() {
    const {kit, weapon} = current;
    title.textContent = KITS[kit].name;
    gear.textContent = WEAPONS[weapon]?.name ?? 'Equipamento padrão';
    character.src = spriteUrl(kit);
    equipment.src = weaponArtUrl(weapon);
    rotate(0);
  }

  opener.onclick = () => {
    if (!current || dialog.open) return;
    render();
    dialog.showModal();
  };
  dialog.querySelector('[data-close]').onclick = () => dialog.close();
  dialog.addEventListener('close', () => { if (opener.getClientRects().length) opener.focus({preventScroll: true}); });
  for (const button of dialog.querySelectorAll('[data-turn]')) {
    button.onclick = () => rotate(angle + Number(button.dataset.turn) * 30);
  }
  dialog.addEventListener('keydown', event => {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    event.preventDefault();
    rotate(angle + (event.key === 'ArrowLeft' ? -30 : 30));
  });
  stage.addEventListener('pointerdown', event => {
    if (!event.isPrimary || event.button !== 0) return;
    stage.setPointerCapture(event.pointerId);
    drag = {id: event.pointerId, x: event.clientX, angle};
    stage.toggleAttribute('data-dragging', true);
  });
  stage.addEventListener('pointermove', event => {
    if (event.pointerId === drag?.id) rotate(drag.angle + (event.clientX - drag.x) * 1.2);
  });
  stage.addEventListener('lostpointercapture', () => {
    drag = undefined;
    stage.removeAttribute('data-dragging');
  });

  return {
    close() { if (dialog.open) dialog.close(); },
    update({kit, weapon}) {
      if (current?.kit === kit && current?.weapon === weapon) return;
      current = Object.hasOwn(KITS, kit) ? {kit, weapon: Object.hasOwn(WEAPONS, weapon) ? weapon : 'tijolo'} : null;
      root.hidden = !current;
      if (dialog.open && current) render();
      else if (dialog.open) dialog.close();
    },
  };
}
