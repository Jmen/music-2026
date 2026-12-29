import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtemp, readdir, readFile, rm, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { addReference, chooseSlug, measureReference } from '../scripts/references.mjs';
import { LOOK_SIZE, LOOKS_PER_SECOND, PITCHES, pitchAt, readSound, WIDTHS } from '../src/sound.js';

const skip = spawnSync('ffmpeg', ['-version']).error ? 'ffmpeg is not installed' : false;

const withTrack = async (tags, use) => {
  const folder = await mkdtemp(join(tmpdir(), 'reference-'));
  const file = join(folder, 'track.aiff');
  const named = Object.entries(tags).flatMap(([name, value]) => ['-metadata', `${name}=${value}`]);
  execFileSync('ffmpeg', ['-v', 'error', '-f', 'lavfi', '-i', 'sine=frequency=440:duration=4:sample_rate=44100', '-ac', '2', '-write_id3v2', '1', ...named, file]);
  try {
    await use(pathToFileURL(file), folder);
  } finally {
    await rm(folder, { recursive: true });
  }
};

test('a reference is its name and how its sound looks, and its file is left as it was', { skip }, async () => {
  await withTrack({ artist: 'Someone, Someone Else', title: 'Their Track (Original Mix)' }, async (file, folder) => {
    const before = await readFile(file);
    const { reference, bytes, ...rest } = await measureReference(file);
    const { artist, title, loudness, pitches, widths, ...more } = reference;
    assert.deepEqual([artist, title], ['Someone, Someone Else', 'Their Track']);
    assert.deepEqual([rest, more], [{}, {}]);
    assert.ok(Math.abs(readSound(bytes).seconds - 4) < 0.1, `${readSound(bytes).seconds} seconds`);
    assert.ok(loudness < -10 && loudness > -40, `${loudness}`);
    const loudest = pitchAt((pitches.indexOf(Math.max(...pitches)) + 0.5) / PITCHES);
    assert.ok(Math.abs(12 * Math.log2(loudest / 440)) < 1.5, `${loudest} Hz`);
    assert.deepEqual(widths, WIDTHS.map(() => 0));
    assert.deepEqual([await readdir(folder), await readFile(file)], [['track.aiff'], before]);
  });
});

test('a track without a name is refused, instead of being saved as a blank', { skip }, async () => {
  await withTrack({ title: 'Their Track' }, (file) => assert.rejects(measureReference(file), /artist/));
});

test('measuring a reference again replaces it, and they are kept in order of artist', () => {
  const [a, b] = [{ artist: 'A', title: 'One', loudness: -8 }, { artist: 'B', title: 'Two', loudness: -7 }];
  assert.deepEqual(addReference([b], a), [a, b]);
  assert.deepEqual(addReference([a, b], { ...a, loudness: -9 }), [{ ...a, loudness: -9 }, b]);
  assert.equal(addReference([a], { ...a, title: 'Three' }).length, 2);
});

test('every reference gets a file of its own, whatever it is called', () => {
  const add = (references, [artist, title]) => addReference(references, { slug: chooseSlug(references, { artist, title }), artist, title });
  const names = [['A', 'B C'], ['A B', 'C'], ['A: B', 'C'], ['日本語', '曲'], ['音楽', '歌'], ['Röyksopp', 'Café']];
  const references = names.reduce(add, []);
  const slugOf = ([artist, title]) => references.find((other) => other.artist === artist && other.title === title).slug;
  assert.deepEqual(names.map(slugOf), ['a-b-c', 'a-b-c-2', 'a-b-c-3', 'reference', 'reference-2', 'royksopp-cafe']);
  references.forEach(({ slug }) => assert.match(slug, /^[a-z0-9-]+$/));
  assert.deepEqual(names.reduce(add, references), references); // measuring them all again changes nothing
});

test('only names and measurements of other people\'s tracks are kept, and no audio', async () => {
  const references = JSON.parse(await readFile(new URL('../data/references.json', import.meta.url), 'utf8'));
  assert.ok(references.length > 0);
  references.forEach((reference) => {
    assert.deepEqual(Object.keys(reference), ['slug', 'artist', 'title', 'loudness', 'pitches', 'widths']);
    assert.ok(reference.artist && reference.title && reference.loudness < 0);
    assert.deepEqual([reference.pitches.length, reference.widths.length], [PITCHES, WIDTHS.length]);
  });
  // Each has its spectrogram, which is far too coarse to be the audio itself, and nothing is left from one that was removed.
  const folder = new URL('../data/references/', import.meta.url);
  assert.deepEqual((await readdir(folder)).filter((name) => !name.startsWith('.')).sort(), references.map(({ slug }) => `${slug}.bin`).sort());
  for (const { slug } of references) {
    const { size } = await stat(new URL(`${slug}.bin`, folder));
    const seconds = size / LOOK_SIZE / LOOKS_PER_SECOND;
    assert.ok(Number.isInteger(size / LOOK_SIZE) && seconds > 60 && seconds < 900, `${slug} is ${seconds} seconds`);
  }
});
