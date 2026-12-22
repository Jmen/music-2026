import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile, stat } from 'node:fs/promises';

const root = new URL('../', import.meta.url);
const readJson = async (path) => JSON.parse(await readFile(new URL(path, root), 'utf8'));
const tracks = await readJson('data/tracks.json');
const live = await readJson('data/live.json');

test('every track and live set has its own address', () => {
  const slugs = [...tracks, ...live].map(({ slug }) => slug);
  assert.deepEqual(slugs.filter((slug, index) => slugs.indexOf(slug) !== index), []);
});

test('every live set has a real date and one video', () => {
  live.forEach(({ title, date, video, youtube }) => {
    assert.equal(new Date(date).toISOString().slice(0, 10), date, title);
    assert.equal([video, youtube].filter(Boolean).length, 1, title);
  });
});

test('every media file is here, and small enough for GitHub to accept', async () => {
  const files = [...tracks.map(({ audio }) => audio), ...live.flatMap(({ video, still }) => [video, still])].filter(Boolean);
  for (const file of files) {
    const { size } = await stat(new URL(file, root));
    assert.ok(size > 0 && size < 100 * 1024 * 1024, `${file} is ${Math.round(size / 1024 / 1024)} MB`);
  }
});
