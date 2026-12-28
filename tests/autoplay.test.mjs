import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createAutoPlay } from '../src/autoplay.js';

const memory = () => ({
  saved: {},
  getItem(key) { return this.saved[key] ?? null; },
  setItem(key, value) { this.saved[key] = value; },
});
const blocked = {
  getItem() { throw new Error('blocked'); },
  setItem() { throw new Error('blocked'); },
};

test('the next track plays by itself until that is switched off, and the choice is remembered', () => {
  const storage = memory();
  const autoPlay = createAutoPlay(storage);
  assert.equal(autoPlay.on, true);
  autoPlay.set(false);
  assert.equal(autoPlay.on, false);
  assert.equal(createAutoPlay(storage).on, false);
  createAutoPlay(storage).set(true);
  assert.equal(createAutoPlay(storage).on, true);
});

test('the switch still works for this visit when settings cannot be saved', () => {
  const autoPlay = createAutoPlay(blocked);
  assert.equal(autoPlay.on, true);
  autoPlay.set(false);
  assert.equal(autoPlay.on, false);
});
