import {TABLE_THEMES} from './table-themes.mjs';

export function tableArtworkURL(id) {
  return new URL('./img/mesas/' + id + '.webp',import.meta.url).href;
}

export function mountTablePicker(select,preview) {
  for (const [id,theme] of Object.entries(TABLE_THEMES)) {
    const option = select.ownerDocument.createElement('option');
    option.value = id;
    option.textContent = theme.name;
    select.append(option);
  }
  select.addEventListener('change',()=>{
    const theme = TABLE_THEMES[select.value];
    preview.hidden = !theme;
    if (!theme) return;
    preview.style.backgroundColor = theme.felt;
    preview.src = tableArtworkURL(select.value);
  });
}
