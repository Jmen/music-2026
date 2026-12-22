import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createVolume } from '../src/volume.js';

const memory = (saved = null) => ({
  saved,
  getItem() { return this.saved; },
  setItem(_, value) { this.saved = value; },
});
const blocked = {
  getItem() { throw new Error('blocked'); },
  setItem() { throw new Error('blocked'); },
};

test('starts at full volume on a first visit', () => {
  assert.equal(createVolume(memory()).level, 1);
});

test('remembers the volume for the next visit', () => {
  const storage = memory();
  createVolume(storage).set(0.4);
  assert.equal(createVolume(storage).level, 0.4);
});

test('unmuting goes back to the volume before muting', () => {
  const volume = createVolume(memory());
  volume.set(0.4);
  volume.toggleMute();
  assert.equal(volume.level, 0);
  volume.toggleMute();
  assert.equal(volume.level, 0.4);
});

test('moving the slider while muted turns the sound back on', () => {
  const volume = createVolume(memory());
  volume.toggleMute();
  volume.set(0.6);
  assert.equal(volume.level, 0.6);
});

test('dragging to silence counts as muting, so unmuting is never silent', () => {
  const volume = createVolume(memory());
  volume.set(0.5);
  volume.set(0);
  assert.equal(volume.level, 0);
  volume.toggleMute();
  assert.equal(volume.level, 0.5);
});

test('a muted visit does not make the next visit silent', () => {
  const storage = memory();
  const volume = createVolume(storage);
  volume.set(0.5);
  volume.toggleMute();
  assert.equal(createVolume(storage).level, 0.5);
});

test('still works when saved settings are damaged or blocked', () => {
  assert.equal(createVolume(memory('loud')).level, 1);
  assert.equal(createVolume(memory('7')).level, 1);
  const volume = createVolume(blocked);
  volume.set(0.3);
  assert.equal(volume.level, 0.3);
});
