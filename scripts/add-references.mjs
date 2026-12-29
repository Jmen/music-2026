// Measures tracks you have on this computer, to compare yours with: npm run reference -- "one.aiff" "two.aiff"
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { addReference, chooseSlug, measureReference } from './references.mjs';

const list = new URL('../data/references.json', import.meta.url);
const folder = new URL('../data/references/', import.meta.url);
const files = process.argv.slice(2);
if (!files.length) throw new Error('Say which files to measure: npm run reference -- "one.aiff" "two.aiff"');

let references = await readFile(list, 'utf8').then(JSON.parse, (error) => {
  if (error.code === 'ENOENT') return [];
  throw error;
});
await mkdir(folder, { recursive: true });
for (const file of files) {
  const { reference, bytes } = await measureReference(pathToFileURL(file));
  const slug = chooseSlug(references, reference);
  await writeFile(new URL(`${slug}.bin`, folder), bytes);
  references = addReference(references, { slug, ...reference });
  console.log(`Measured ${reference.artist}: ${reference.title}, ${reference.loudness} LUFS`);
}
// One to a line, so that adding one shows up as one change.
await writeFile(list, `[\n${references.map((reference) => `  ${JSON.stringify(reference)}`).join(',\n')}\n]\n`);
