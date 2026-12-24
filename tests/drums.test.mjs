import { test } from 'node:test';
import assert from 'node:assert/strict';
import { findDrums } from '../scripts/drums.mjs';

const RATE = 22050;
const BEAT = 60 / 174;
const tone = (pitch, time) => Math.sin(2 * Math.PI * pitch * time);
const hiss = (time) => (Math.abs(Math.sin(time * 91234.567) * 43758.5453) % 1) * 2 - 1;

// Simple drum machine sounds. `since` is the time since the drum was hit.
const kick = (since) => 0.8 * tone(50 + 60 * Math.exp(-since * 40), since) * Math.exp(-since * 16) + 0.2 * hiss(since) * Math.exp(-since * 300);
const snare = (since) => (0.35 * tone(200, since) + 0.35 * hiss(since)) * Math.exp(-since * 18);
const hat = (since) => 0.1 * tone(9500, since) * Math.exp(-since * 70);

const play = (seconds, parts, backing = () => 0) => {
  const samples = new Float64Array(seconds * RATE);
  samples.forEach((_, index) => { samples[index] = backing(index / RATE); });
  parts.forEach(([sound, times]) => times.forEach((start) => {
    for (let index = Math.ceil(start * RATE); index < Math.min(samples.length, (start + 0.4) * RATE); index += 1) {
      samples[index] += sound(index / RATE - start);
    }
  }));
  return Int16Array.from(samples, (value) => Math.max(-1, Math.min(1, value)) * 32767);
};
const everyBar = (bars, beats) => Array.from({ length: bars }, (_, bar) => beats.map((beat) => 0.5 + (bar * 4 + beat) * BEAT)).flat();
const assertTimes = (found, expected, what) => {
  assert.equal(found.length, expected.length, `${what}: found ${found.map(({ time }) => time.toFixed(2))}`);
  found.forEach(({ time }, index) => assert.ok(Math.abs(time - expected[index]) < 0.02, `${what} at ${time}, not ${expected[index]}`));
};

test('a drum and bass pattern comes back as it was played', () => {
  const kicks = everyBar(6, [0, 2.5]);
  const snares = everyBar(6, [1, 3]);
  const hats = everyBar(6, [0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5]);
  const drums = findDrums(play(10, [[kick, kicks], [snare, snares], [hat, hats]]), RATE);
  assertTimes(drums.kick, kicks, 'kicks');
  assertTimes(drums.snare, snares, 'snares');
});

test('drums are still found on top of a loud, held bass note', () => {
  const kicks = everyBar(6, [0, 2.5]);
  const snares = everyBar(6, [1, 3]);
  const drums = findDrums(play(10, [[kick, kicks], [snare, snares]], (time) => 0.2 * tone(45, time)), RATE);
  assertTimes(drums.kick, kicks, 'kicks');
  assertTimes(drums.snare, snares, 'snares');
});

test('hi-hats alone are not drums to follow', () => {
  const kicks = everyBar(1, [0, 2.5]);
  const drums = findDrums(play(10, [[kick, kicks], [hat, everyBar(6, [0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5])]]), RATE);
  assertTimes(drums.kick, kicks, 'kicks');
  assert.deepEqual(drums.snare, []);
});

test('a harder hit is stronger, and no hit is stronger than 1', () => {
  const quietly = (since) => 0.5 * snare(since);
  const { snare: found } = findDrums(play(6, [[snare, [1, 2, 3]], [quietly, [4]]]), RATE);
  assert.equal(found.length, 4);
  assert.ok(found[3].strength < found[0].strength * 0.9, `${found.map(({ strength }) => strength)}`);
  found.forEach(({ strength }) => assert.ok(strength > 0 && strength <= 1));
});

test('silence has no drums', () => {
  assert.deepEqual(findDrums(new Int16Array(RATE * 3), RATE), { kick: [], snare: [] });
});
