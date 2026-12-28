import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHeat } from '../src/heat.js';

const PAGE = [19, 21, 23];
const heat = createHeat(PAGE);
const lightness = ([red, green, blue]) => 0.2126 * red + 0.7152 * green + 0.0722 * blue;

test('silence is the colour of the page, and the loudest is nearly white', () => {
  assert.deepEqual([...heat(0)], PAGE);
  assert.ok(Math.min(...heat(1)) > 200, `${heat(1)}`);
});

test('louder is always lighter, so the order can be seen without telling the colours apart', () => {
  for (let level = 0.02; level <= 1; level += 0.02) {
    assert.ok(lightness(heat(level)) > lightness(heat(level - 0.02)), `${level}`);
  }
});

test('it goes through purple, red and orange to yellow', () => {
  const [purple, red, orange, yellow] = [0.25, 0.5, 0.72, 0.88].map(heat);
  assert.ok(purple[2] > purple[1] * 2 && purple[0] > purple[1] * 2, `${purple}`);
  assert.ok(red[0] > red[1] * 2 && red[0] > red[2] * 1.8, `${red}`);
  assert.ok(orange[0] > orange[1] && orange[1] > orange[2] * 1.5, `${orange}`);
  assert.ok(yellow[1] > yellow[0] * 0.75 && yellow[1] > yellow[2] * 2, `${yellow}`);
});

test('levels off either end are the colours at the ends', () => {
  assert.deepEqual([heat(-1), heat(3)], [heat(0), heat(1)]);
});
