// Um desenho por identificador, com silhuetas distintas mesmo em monocromia.
const palette = {gold: '#ecb852', red: '#c65043', blue: '#377294', green: '#438068', cream: '#fff9ec'};
const {gold, red, blue, green, cream} = palette;

export const symbols = Object.freeze([
  ['Pipa', `<path d="M24 4 39 19 24 35 9 19Z" fill="${red}"/><path d="M24 4v31m-15-16h30m-15 16c-7 1-8 8-2 9 2 0 4-1 5-3" fill="none"/>`],
  ['Cuia', `<path d="M7 18h34l-4 9a14 14 0 0 1-26 0Z" fill="${gold}"/><path d="M23 18l9-13m-16 33h16M13 24h22" fill="none"/><path d="M32 5l5 2"/>`],
  ['Canoa', `<path d="M5 27c14 5 24 5 38 0-2 7-7 11-12 11H17c-5 0-10-4-12-11Z" fill="${red}"/><path d="M18 30 31 12m-1 3 4-7 5 4-5 6z" fill="${gold}"/>`],
  ['Caju', `<path d="M23 8c-9 0-15 7-15 15 0 9 6 14 13 13 7-1 9-6 12-9 5-5 6-10 2-15-3-4-7-4-12-4Z" fill="${gold}"/><path d="M20 35c1 8 9 9 12 5 2-3-2-6-5-7" fill="${red}"/><path d="M23 9c0-3 3-6 8-6-2 4-5 6-8 6Z" fill="${green}"/>`],
  ['Farol', `<path d="M17 40 20 18h8l3 22z" fill="${cream}"/><path d="M19 29h10l1 6H18Z" fill="${red}"/><path d="M18 18h12v-7H18Z" fill="${gold}"/><path d="m15 11 9-6 9 6ZM13 41h22" fill="${red}"/><path d="m12 11-6-3m6 9-7 2m31-8 6-3m-6 9 7 2" fill="none"/>`],
  ['Baleia', `<path d="M5 29c0-8 7-14 15-14 8 0 12 7 17 8l-2-7c5 1 8 3 9 9-5 8-11 14-23 14C11 39 5 35 5 29Z" fill="${blue}"/><path d="M17 34c3 4 9 5 15 1" fill="none" stroke="${cream}"/><circle cx="15" cy="25" r="1.2" fill="currentColor"/>`],
  ['Concha', `<path d="M24 40c-6 0-13-8-17-16-4-8 3-13 8-13 2-4 6-7 9-7s7 3 9 7c5 0 12 5 8 13-4 8-11 16-17 16Z" fill="${red}"/><path d="m15 12 7 24m2-30v31m9-25-7 24" fill="none" stroke="${cream}"/>`],
  ['Ponte', `<path d="M5 20h38v16H5Z" fill="${gold}"/><path d="M7 37V24m34 13V24M10 36a7 7 0 0 1 14 0m0 0a7 7 0 0 1 14 0M5 17h38" fill="none"/><path d="M7 40h34" stroke="${blue}"/>`],
  ['Lua', `<path d="M33 39A17 17 0 1 1 18 6a14 14 0 0 0 15 33Z" fill="${gold}"/><path d="M33 9v11m-5-5h10" fill="none"/><circle cx="37" cy="27" r="1.2" fill="currentColor"/>`],
  ['Sino', `<path d="M11 32c4-3 4-6 4-13a9 9 0 0 1 18 0c0 7 0 10 4 13z" fill="${gold}"/><path d="M20 34a4 4 0 0 0 8 0M24 9V5" fill="none"/><path d="M8 33h32" stroke-width="3"/>`],
  ['Cacto', `<path d="M20 39V10a4 4 0 1 1 8 0v15h4v-8a4 4 0 1 1 8 0v9a7 7 0 0 1-7 7h-5v6z" fill="${green}"/><path d="M20 28h-4a7 7 0 0 1-7-7v-6a4 4 0 1 1 8 0v5h3M11 40h26" fill="${green}"/>`],
  ['Chave', `<circle cx="16" cy="17" r="10" fill="${gold}"/><circle cx="16" cy="17" r="3" fill="${cream}"/><path d="m24 22 16 15-5 5-4-4 2-2-3-3-2 2-8-8" fill="${gold}"/>`],
  ['Caranguejo', `<path d="M16 24 7 18m25 6 9-6M15 31l-7 6m25-6 7 6m-22-4-2 8m14-8 2 8" fill="none"/><path d="M8 20c-5-3-5-10-1-12l3 5 4-4c3 6 0 11-6 11Zm32 0c5-3 5-10 1-12l-3 5-4-4c-3 6 0 11 6 11Z" fill="${red}"/><ellipse cx="24" cy="27" rx="12" ry="8" fill="${red}"/><path d="M21 24h.1m6 0h.1" stroke="${cream}" stroke-width="3"/>`],
  ['Guarda-chuva', `<path d="M6 23a18 18 0 0 1 36 0c-3-2-6-2-9 0-3-2-6-2-9 0-3-2-6-2-9 0-3-2-6-2-9 0Z" fill="${blue}"/><path d="M24 4v31a4 4 0 0 0 8 0M15 23c0-9 4-16 9-18m9 18c0-9-4-16-9-18" fill="none"/>`],
  ['Montanha', `<path d="m4 39 14-24 6 8L32 8l12 31Z" fill="${blue}"/><path d="m27 17 5-9 5 13-5-3-3 3ZM13 24l5-9 5 7-4-1-3 3Z" fill="${cream}"/>`],
  ['Bule', `<path d="M13 20h23v8a11 11 0 0 1-22 1L7 25l-3-7z" fill="${green}"/><path d="M36 21h3a5 5 0 0 1 0 10h-4M13 18l6-6h10l6 6ZM23 12V8h3" fill="none"/><path d="M18 40h14"/>`],
  ['Flor', `<path d="M24 24v16m0-5c-7 1-10-3-10-7 5 0 9 2 10 7Zm0 5c7 0 10-4 10-8-6 0-10 4-10 8Z" fill="${green}"/><path d="M24 10c-6-9-12-1-8 4-8 2-6 10 1 10 1 8 8 8 11 1 7 3 11-4 5-9 3-7-5-10-9-6Z" fill="${red}"/><circle cx="24" cy="18" r="4" fill="${gold}"/>`],
  ['Tambor', `<path d="M11 20h26v15c0 3-6 6-13 6s-13-3-13-6Z" fill="${red}"/><ellipse cx="24" cy="19" rx="13" ry="6" fill="${gold}"/><path d="m12 25 6 11 6-10 6 10 6-11M17 13 9 6m21 7 8-7" fill="none"/>`],
]);

export function symbolName(id) {
  return symbols[id][0];
}

export function drawSymbol(id, target) {
  target.innerHTML = `<svg viewBox="0 0 48 48" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${symbols[id][1]}</svg>`;
}
