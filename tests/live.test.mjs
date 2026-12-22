import { test } from 'node:test';
import assert from 'node:assert/strict';
import { embedUrl, watchUrl } from '../src/video.js';

const settings = (url) => Object.fromEntries(new URL(url).searchParams);

test('a set within a longer video plays only that part', () => {
  const set = { youtube: 'abc', startsAt: 1953, endsAt: 2078 };
  const { start, end } = settings(embedUrl(set));
  assert.deepEqual({ start, end }, { start: '1953', end: '2078' });
  assert.deepEqual(settings(watchUrl(set)), { v: 'abc', t: '1953s' });
});

test('a video of just the set plays from beginning to end', () => {
  const set = { youtube: 'abc' };
  const { start, end } = settings(embedUrl(set));
  assert.deepEqual({ start, end }, { start: undefined, end: undefined });
  assert.deepEqual(settings(watchUrl(set)), { v: 'abc' });
});
