import { test } from 'node:test';
import assert from 'node:assert/strict';
import { measureMovement, SAMPLE_RATE } from '../scripts/movement.mjs';
import { calm, readMovement } from '../src/movement.js';

// Makes a few seconds of sound from a function of time, measures it, and reads it back as the site does.
const song = (seconds, wave) => readMovement(measureMovement(
  Int16Array.from({ length: seconds * SAMPLE_RATE }, (_, index) => wave(index / SAMPLE_RATE) * 32767),
));
const tone = (pitch, time) => Math.sin(2 * Math.PI * pitch * time);
const hiss = (time) => (Math.abs(Math.sin(time * 91234.567) * 43758.5453) % 1) * 2 - 1;
const kick = (since) => 0.7 * tone(55, since) * Math.exp(-since * 18) + 0.2 * hiss(since) * Math.exp(-since * 300);
const kickEvery = (gap) => (time) => kick(time % gap);
const loudest = (levels) => levels.indexOf(Math.max(...levels));

test('a low note moves the low bands and a high note moves the high ones', () => {
  const low = song(4, (time) => 0.5 * tone(45, time)).at(2);
  const high = song(4, (time) => 0.5 * tone(4000, time)).at(2);
  assert.equal(loudest(low.levels), 0);
  assert.ok(low.levels.at(-1) < 0.1);
  assert.equal(loudest(high.levels), 6);
  assert.ok(high.levels[0] < 0.1);
});

test('each drum hit is felt at the moment it is heard', () => {
  const kicks = song(8, kickEvery(0.5)).hits(1.75, 4.25).filter(({ kind }) => kind === 'kick');
  assert.equal(kicks.length, 5);
  kicks.forEach(({ time }, index) => assert.ok(Math.abs(time - (2 + index / 2)) < 0.07, `${time}`));
});

test('a hit fades until the next one', () => {
  const drums = song(8, kickEvery(1));
  assert.ok(drums.at(4.05).kick > 0.6);
  assert.ok(drums.at(4.8).kick < 0.1);
});

test('silence stays still', () => {
  const silence = song(4, () => 0);
  const { levels, energy, kick, snare } = silence.at(2);
  assert.deepEqual([...levels, energy, kick, snare], Array(11).fill(0));
  assert.deepEqual(silence.hits(0, 4), []);
});

test('a drop can be felt coming before it arrives', () => {
  const drop = song(20, (time) => (time < 10 ? 0.02 : 0.9) * tone(55, time));
  assert.ok(drop.at(3).build < 0.05);
  assert.ok(drop.at(8.5).build > drop.at(7).build);
  assert.ok(drop.at(14).build < 0.05);
  assert.ok(drop.at(14).energy > drop.at(3).energy + 0.4);
});

test('the journey through a track only ever moves forwards, and faster when it is louder', () => {
  const drop = song(20, (time) => (time < 10 ? 0.02 : 0.9) * tone(55, time));
  const distance = (from, to) => drop.at(to).travel - drop.at(from).travel;
  assert.ok(distance(2, 3) > 0);
  assert.ok(distance(14, 15) > distance(2, 3) * 1.5);
  assert.ok(Math.abs(drop.at(drop.timeAt(drop.at(14).travel)).travel - drop.at(14).travel) < 0.01);
});

test('the calmer version keeps the mood but drops the hits', () => {
  const drums = song(8, kickEvery(0.5));
  const calmer = calm(drums);
  assert.deepEqual(calmer.hits(0, 8), []);
  assert.equal(calmer.at(4.03).kick, 0);
  assert.ok(calmer.at(4).energy > 0.5);
  assert.ok(calmer.at(5).travel - calmer.at(4).travel < (drums.at(5).travel - drums.at(4).travel) / 2);
});

test('any position can be asked for, even outside the track', () => {
  const drums = song(2, kickEvery(0.5));
  [-5, 0, 2, 99].forEach((time) => {
    const { levels, swells, ...rest } = drums.at(time);
    [...levels, ...swells, ...Object.values(rest)].forEach((value) => assert.ok(Number.isFinite(value), `${time}`));
  });
});
