import {readFile, writeFile, mkdir} from 'node:fs/promises';

const original = new URL('../../arco/art/poderes.svg', import.meta.url);
const destination = new URL('../assets/icones/', import.meta.url);
const sheet = await readFile(original, 'utf8');
await mkdir(destination, {recursive: true});
for (const [, name, contents] of sheet.matchAll(/<symbol id="([A-Za-z]+)" viewBox="0 0 32 32">([\s\S]+?)<\/symbol>/g)) {
  const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 32 32">' + contents + '</svg>\n';
  await writeFile(new URL(name + '.svg', destination), svg);
}
