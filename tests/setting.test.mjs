import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createSetting } from '../src/setting.js';

const memory = () => ({
  saved: {},
  getItem(key) { return this.saved[key] ?? null; },
  setItem(key, value) { this.saved[key] = value; },
});
const blocked = {
  getItem() { throw new Error('blocked'); },
  setItem() { throw new Error('blocked'); },
};

test('a setting is on until it is switched off, and the choice is remembered', () => {
  const storage = memory();
  const setting = createSetting(storage, 'graphs');
  assert.equal(setting.on, true);
  setting.set(false);
  assert.equal(setting.on, false);
  assert.equal(createSetting(storage, 'graphs').on, false);
  createSetting(storage, 'graphs').set(true);
  assert.equal(createSetting(storage, 'graphs').on, true);
});

test('switching one setting off leaves the others alone', () => {
  const storage = memory();
  createSetting(storage, 'graphs').set(false);
  assert.equal(createSetting(storage, 'auto-play').on, true);
});

test('a setting still works for this visit when it cannot be saved', () => {
  const setting = createSetting(blocked, 'graphs');
  assert.equal(setting.on, true);
  setting.set(false);
  assert.equal(setting.on, false);
});
