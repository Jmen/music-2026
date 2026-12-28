import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readArrangement } from '../src/arrangement.js';
import { BANDS, calm, FRAME_SIZE, FRAMES_PER_SECOND, readMovement } from '../src/movement.js';

// A track where the higher sounds play throughout, `hasBass` says when the bass does, and `hasDrums` when a steady beat does.
const BEAT = 10; // frames between drum hits
const track = (seconds, hasBass, hasDrums = () => false) => {
  const bytes = Uint8Array.from({ length: seconds * FRAMES_PER_SECOND * FRAME_SIZE }, (_, index) => {
    const frame = Math.floor(index / FRAME_SIZE);
    const time = frame / FRAMES_PER_SECOND;
    const place = index % FRAME_SIZE;
    if (place >= BANDS) return place === BANDS + ((frame / BEAT) % 2) && hasDrums(time) ? 200 : 0;
    return place > 1 ? 180 : 255 * hasBass(time);
  });
  return readMovement(bytes);
};
const breakdownThenDrop = track(60, (time) => time < 15 || time >= 30);
const bassThenDrums = track(80, (time) => time < 15 || time >= 30, (time) => time < 15 || time >= 50);
const isNear = (actual, expected) => assert.ok(Math.abs(actual - expected) < 0.1, `${actual} should be about ${expected}`);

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

test('when the bass comes back before the drums, the drop is where the drums land', () => {
  const { drops } = readArrangement(bassThenDrums);
  assert.equal(drops.length, 1);
  isNear(drops[0], 50);
});

test('a stray hit on the way, or just before the drums land, is not the drop', () => {
  const hasDrums = (time) => time < 15 || (time >= 36 && time < 36.2) || (time >= 49 && time < 49.3) || time >= 50;
  const { drops } = readArrangement(track(80, (time) => time < 15 || time >= 30, hasDrums));
  assert.equal(drops.length, 1);
  isNear(drops[0], 50);
});

test('a snare that leads into the drums is not the drop, which lands on a kick', () => {
  const leadIn = 50 - BEAT / FRAMES_PER_SECOND;
  const { drops } = readArrangement(track(80, (time) => time < 15 || time >= 30, (time) => time < 15 || time > leadIn - 0.01));
  assert.equal(drops.length, 1);
  isNear(drops[0], 50);
});

test('drums that play on through the breakdown leave the drop with the bass', () => {
  const { drops } = readArrangement(track(60, (time) => time < 15 || time >= 30, () => true));
  assert.equal(drops.length, 1);
  isNear(drops[0], 30);
});

test('bass that comes back without any drums is still a drop', () => {
  const { drops } = readArrangement(track(80, (time) => time < 15 || (time >= 30 && time < 50), (time) => time < 15));
  assert.equal(drops.length, 1);
  isNear(drops[0], 30);
});

test('it is half full and building while the bass waits for the drums', () => {
  const { at } = readArrangement(bassThenDrums);
  const waiting = [25, 34, 40, 45, 49.5].map(at);
  assert.deepEqual(waiting.map(({ full }) => full), [0, 0.5, 0.5, 0.5, 0.5]);
  const tension = waiting.map((moment) => moment.tension);
  assert.ok(tension[0] === 0 && tension[1] === 0 && tension[2] < tension[3] && tension[3] < tension[4] && tension[4] > 0.9, `${tension}`);
  assert.deepEqual([at(51).full, at(51).tension], [1, 0]);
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
  [breakdownThenDrop, bassThenDrums].forEach((song) => {
    const arrangement = readArrangement(song);
    for (let time = 0; time < song.seconds; time += 1 / 60) {
      const [before, after] = [arrangement.at(time), arrangement.at(time + 1 / 60)];
      assert.ok(Math.abs(after.full - before.full) < 0.12 && Math.abs(after.tension - before.tension) < 0.12, `${time}`);
    }
  });
});

test('the calmer version of a track keeps its shape', () => {
  assert.deepEqual(readArrangement(calm(bassThenDrums)).drops, readArrangement(bassThenDrums).drops);
});
