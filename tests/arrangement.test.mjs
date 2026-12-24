import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readArrangement } from '../src/arrangement.js';
import { BANDS, calm, FRAME_SIZE, FRAMES_PER_SECOND, readMovement } from '../src/movement.js';

// A track where the higher sounds play throughout, and `hasBass` says when the bass does.
const track = (seconds, hasBass) => readMovement(Uint8Array.from({ length: seconds * FRAMES_PER_SECOND * FRAME_SIZE }, (_, index) => {
  const time = Math.floor(index / FRAME_SIZE) / FRAMES_PER_SECOND;
  const band = index % FRAME_SIZE;
  if (band >= BANDS) return 0;
  return band > 1 ? 180 : 255 * hasBass(time);
}));
const breakdownThenDrop = track(60, (time) => time < 15 || time >= 30);

test('a drop is where the bass comes back after a breakdown', () => {
  const { drops } = readArrangement(breakdownThenDrop);
  assert.equal(drops.length, 1);
  assert.ok(Math.abs(drops[0] - 30) < 0.1, `${drops}`);
});

test('a track that opens without bass has its first drop when the bass arrives', () => {
  const { drops } = readArrangement(track(40, (time) => time >= 20));
  assert.equal(drops.length, 1);
  assert.ok(Math.abs(drops[0] - 20) < 0.1, `${drops}`);
});

test('tension climbs through the breakdown and lets go at the drop', () => {
  const arrangement = readArrangement(breakdownThenDrop);
  const tension = [10, 20, 25, 29.5, 31].map((time) => arrangement.at(time).tension);
  assert.ok(tension[0] === 0 && tension[1] < tension[2] && tension[2] < tension[3] && tension[3] > 0.9 && tension[4] === 0, `${tension}`);
});

test('it is full while the bass plays, and empties in the breakdown', () => {
  const arrangement = readArrangement(breakdownThenDrop);
  assert.equal(arrangement.at(10).full, 1);
  assert.equal(arrangement.at(25).full, 0);
  assert.equal(arrangement.at(35).full, 1);
  assert.ok(Math.abs(arrangement.at(32).sinceDrop - 2) < 0.1);
});

test('a quick gap in the bass is not a breakdown', () => {
  const { drops, at } = readArrangement(track(40, (time) => time < 20 || time >= 21));
  assert.deepEqual(drops, []);
  assert.equal(at(20.5).tension, 0);
});

test('a steady track and silence have no drops', () => {
  assert.deepEqual(readArrangement(track(30, () => true)).drops, []);
  assert.deepEqual(readArrangement(readMovement(new Uint8Array(FRAME_SIZE * 300))).drops, []);
});

test('nothing jumps, except that a drop lets go within half a second', () => {
  const arrangement = readArrangement(breakdownThenDrop);
  for (let time = 0; time < 60; time += 1 / 60) {
    const [before, after] = [arrangement.at(time), arrangement.at(time + 1 / 60)];
    assert.ok(Math.abs(after.full - before.full) < 0.12 && Math.abs(after.tension - before.tension) < 0.12, `${time}`);
  }
});

test('the calmer version of a track keeps its shape', () => {
  assert.equal(readArrangement(calm(breakdownThenDrop)).drops.length, 1);
});
