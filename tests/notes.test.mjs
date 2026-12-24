import { test } from 'node:test';
import assert from 'node:assert/strict';
import { measureNotes } from '../scripts/notes.mjs';
import { LOWEST_NOTE, NOTES, readNotes } from '../src/notes.js';

const RATE = 22050;
const [C4, E4, G4, A4, C5, D5, E5] = [60, 64, 67, 69, 72, 74, 76];
const pitch = (note) => 440 * 2 ** ((note - 69) / 12);
// Like a synth or a piano: each note has quieter copies of itself higher up.
const play = (note, time) => [1, 0.5, 0.33, 0.2].reduce((sum, loud, index) => sum + loud * Math.sin(2 * Math.PI * pitch(note) * (index + 1) * time), 0);
const hiss = (time) => (Math.abs(Math.sin(time * 91234.567) * 43758.5453) % 1) * 2 - 1;
const drum = (since) => 0.5 * Math.sin(2 * Math.PI * 55 * since) * Math.exp(-since * 16) + 0.3 * hiss(since) * Math.exp(-since * 30);

const listen = (seconds, wave) => readNotes(measureNotes(Int16Array.from({ length: seconds * RATE }, (_, index) => wave(index / RATE) * 12000), RATE));
const heard = (notes, time) => notes.at(time).map((level, index) => ({ level, note: index + LOWEST_NOTE }))
  .filter(({ level }) => level > 0.3).map(({ note }) => note);

test('a chord comes back as the notes that were played', () => {
  const notes = listen(4, (time) => 0.4 * (play(C4, time) + play(E4, time) + play(G4, time)));
  assert.deepEqual(heard(notes, 2), [C4, E4, G4]);
});

test('a tune is followed from note to note', () => {
  const tune = [C5, E5, D5, A4];
  const notes = listen(4, (time) => 0.6 * play(tune[Math.floor(time)], time));
  tune.forEach((note, index) => assert.deepEqual(heard(notes, index + 0.5), [note]));
});

test('a tune is still heard over drums', () => {
  const tune = [C5, E5, D5, A4];
  const notes = listen(4, (time) => 0.5 * play(tune[Math.floor(time)], time) + drum(time % 0.345));
  tune.forEach((note, index) => assert.ok(heard(notes, index + 0.5).includes(note), `${heard(notes, index + 0.5)}`));
});

test('drums alone and silence have no notes', () => {
  assert.equal(heard(listen(4, () => 0), 2).length, 0);
  const drums = listen(4, (time) => drum(time % 0.345));
  const busiest = Math.max(...[1, 1.5, 2, 2.5, 3].map((time) => heard(drums, time).length));
  assert.ok(busiest <= 2, `${busiest}`);
});

test('any position can be asked for, even outside the track', () => {
  const notes = listen(1, (time) => play(C4, time));
  [-3, 0, 1, 50].forEach((time) => {
    assert.equal(notes.at(time).length, NOTES);
    assert.ok(notes.at(time).every(Number.isFinite));
  });
});
