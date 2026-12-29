import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile, stat } from 'node:fs/promises';
import { FRAME_SIZE, FRAMES_PER_SECOND } from '../src/movement.js';
import { NOTES, NOTES_PER_SECOND } from '../src/notes.js';
import { LOOK_SIZE, LOOKS_PER_SECOND, PITCHES, WIDTHS } from '../src/sound.js';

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

test('every track has the movement and notes its visual follows, from beginning to end', async () => {
  for (const { slug, seconds } of tracks) {
    const [movement, notes] = await Promise.all(['movement', 'notes'].map((kind) => stat(new URL(`data/${kind}/${slug}.bin`, root))));
    assert.ok(Math.abs(movement.size / FRAME_SIZE / FRAMES_PER_SECOND - seconds) < 1, slug);
    assert.ok(Math.abs(notes.size / NOTES / NOTES_PER_SECOND - seconds) < 1, slug);
  }
});

test('every track has its sound measured from beginning to end, and an average to compare', async () => {
  const sounds = await readJson('data/sounds.json');
  for (const { slug, seconds } of tracks) {
    const { size } = await stat(new URL(`data/sound/${slug}.bin`, root));
    assert.ok(Math.abs(size / LOOK_SIZE / LOOKS_PER_SECOND - seconds) < 1, slug);
    assert.deepEqual([sounds[slug]?.pitches.length, sounds[slug]?.widths.length], [PITCHES, WIDTHS.length], slug);
    assert.ok(sounds[slug].loudness > -40 && sounds[slug].loudness < 0, `${slug} is ${sounds[slug].loudness} LUFS`);
  }
});

const page = await readFile(new URL('index.html', root), 'utf8');
const styles = await readFile(new URL('styles.css', root), 'utf8');

test('the page brings its own fonts, styles and code, so that visiting it tells no other website', async () => {
  const loadedByPage = [...page.matchAll(/<(?:link|script|img)\b[^>]*?(?:href|src)="([^"]+)"/g)].map(([, address]) => address);
  const loadedByStyles = [...styles.matchAll(/url\("?([^")]+)"?\)/g)].map(([, address]) => address);
  assert.ok(loadedByPage.length && loadedByStyles.length);
  const files = [...loadedByPage, ...loadedByStyles].filter((address) => !address.startsWith('data:'));
  for (const file of files) {
    assert.doesNotMatch(file, /^(https?:)?\/\//);
    assert.ok((await stat(new URL(file, root))).size > 0, file);
  }
});

const says = Object.fromEntries([...page.matchAll(/<meta (?:property|name)="([^"]+)" content="([^"]*)">/g)].map(([, name, content]) => [name, content]));

test('a shared link shows a large picture, which is here and the size the page says', async () => {
  assert.equal(says['twitter:card'], 'summary_large_image');
  assert.ok(says['og:image']?.startsWith(says['og:url']), 'other sites need the full address of the picture');
  const picture = await readFile(new URL(says['og:image'].slice(says['og:url'].length), root));
  assert.equal(picture.toString('latin1', 1, 4), 'PNG');
  assert.deepEqual([picture.readUInt32BE(16), picture.readUInt32BE(20)].map(String), [says['og:image:width'], says['og:image:height']]);
  assert.ok(picture.length < 300 * 1024, 'WhatsApp may leave out a larger picture');
  assert.ok(says['og:image:alt']);
});

test('a shared link plays the reel, which is small enough for Messages', async () => {
  assert.ok(says['og:video']?.startsWith(says['og:url']), 'other sites need the full address of the video');
  assert.equal(says['og:video:type'], 'video/mp4');
  const sizes = await Promise.all(['og:video', 'og:image'].map((name) => stat(new URL(says[name].slice(says['og:url'].length), root))));
  assert.ok(sizes.reduce((sum, { size }) => sum + size, 0) < 10e6, 'Messages plays no more than 10 MB, with the picture');
  assert.equal(says['og:type'], 'video.other');
  assert.ok(page.indexOf('og:type') > page.indexOf('twitter:card'), 'Discord goes by the last of these two, and the other one only shows the picture');
});

test('the page tells browsers to run only its own code, and to load nothing else but a YouTube video', () => {
  const [, policy] = page.match(/<meta http-equiv="Content-Security-Policy" content="([^"]+)">/) ?? [];
  assert.ok(policy, 'there is no policy');
  const rules = Object.fromEntries(policy.split(';').map((rule) => rule.trim().split(/\s+/)).map(([name, ...sources]) => [name, sources]));
  assert.deepEqual(rules['default-src'], ["'none'"]);
  assert.deepEqual(rules['script-src'], ["'self'"]);
  assert.deepEqual(rules['frame-src'], ['https://www.youtube-nocookie.com']);
  const { 'frame-src': _, ...others } = rules;
  assert.deepEqual([...new Set(Object.values(others).flat())].sort(), ["'none'", "'self'", 'data:']);
});
