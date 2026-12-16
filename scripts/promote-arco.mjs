import {copyFile, readFile, writeFile} from 'node:fs/promises';

const beta = new URL('../arco-beta/', import.meta.url);
const live = new URL('../arco/', import.meta.url);
const shell = await readFile(new URL('index.html', beta), 'utf8');
const assets = [
  'index.js', 'index.wasm', 'index.pck', 'index.png',
  'index.audio.worklet.js', 'index.audio.position.worklet.js',
  'online.mjs', 'online.css', 'pregame.mjs', 'pregame.css',
];

const cover = 'https://prisma-io.netlify.app/img/capas/arco.png';
const address = 'https://prisma-io.netlify.app/arco/index.html';
const description = 'Duelos por turnos com vento, terreno e habilidades.';
const originalTitle = '<title>Arco — Godot</title>';
if (!shell.includes(originalTitle) || !shell.includes('GODOT_CONFIG')) {
  throw new Error('A exportação Web da beta não tem o formato esperado.');
}
const metadata = [
  '<title>Arco · Prisma</title>',
  '<link rel="canonical" href="' + address + '">',
  '<meta name="description" content="' + description + '">',
  '<meta property="og:type" content="website">',
  '<meta property="og:site_name" content="Prisma">',
  '<meta property="og:locale" content="pt_BR">',
  '<meta property="og:title" content="Arco · Prisma">',
  '<meta property="og:description" content="' + description + '">',
  '<meta property="og:url" content="' + address + '">',
  '<meta property="og:image" content="' + cover + '">',
  '<meta property="og:image:secure_url" content="' + cover + '">',
  '<meta property="og:image:type" content="image/png">',
  '<meta property="og:image:width" content="600">',
  '<meta property="og:image:height" content="450">',
  '<meta property="og:image:alt" content="Capa do jogo Arco">',
  '<meta name="twitter:card" content="summary_large_image">',
  '<meta name="twitter:title" content="Arco · Prisma">',
  '<meta name="twitter:description" content="' + description + '">',
  '<meta name="twitter:image" content="' + cover + '">',
  '<meta name="twitter:image:alt" content="Capa do jogo Arco">',
  '<link rel="icon" href="../img/favicon-32.png?v=4">',
];
const html = shell
  .replace('<html lang="en">', '<html lang="pt-BR">')
  .replace('width=device-width, user-scalable=no, initial-scale=1.0', 'width=device-width, initial-scale=1.0, viewport-fit=cover, interactive-widget=resizes-content')
  .replace(originalTitle, metadata.join('\n\t\t'))
  .replace('Your browser does not support the canvas tag.', 'Seu navegador não oferece suporte à arena do Arco.')
  .replace('Your browser does not support JavaScript.', 'Ative o JavaScript para jogar Arco.');
for (const file of assets) {
  await copyFile(new URL(file, beta), new URL(file, live));
}
await writeFile(new URL('index.html', live), html.trimEnd() + '\n');
