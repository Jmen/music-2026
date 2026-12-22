import { test } from 'node:test';
import assert from 'node:assert/strict';
import { arrange, neighbour, sharedLabels } from '../src/playlist.js';

const tracks = [
  { slug: 'one', week: 1, labels: ['dnb', 'vocal'] },
  { slug: 'two', week: 2, labels: ['ambient'] },
  { slug: 'three', week: 3, labels: ['dnb'] },
  { slug: 'four', week: 4, labels: ['dnb', 'vocal'] },
];
const slugs = (list) => list.map(({ slug }) => slug);
const next = (list, slug) => neighbour(list, slug, 1)?.slug;
const previous = (list, slug) => neighbour(list, slug, -1)?.slug;

test('orders tracks oldest or newest first', () => {
  assert.deepEqual(slugs(arrange(tracks, { order: 'oldest' })), ['one', 'two', 'three', 'four']);
  assert.deepEqual(slugs(arrange(tracks, { order: 'newest' })), ['four', 'three', 'two', 'one']);
});

test('filters by label and keeps the chosen order', () => {
  assert.deepEqual(slugs(arrange(tracks, { order: 'newest', label: 'dnb' })), ['four', 'three', 'one']);
});

test('next and previous follow the order on screen', () => {
  const newest = arrange(tracks, { order: 'newest' });
  assert.equal(next(newest, 'four'), 'three');
  assert.equal(previous(newest, 'three'), 'four');
});

test('the playlist stops at either end', () => {
  assert.equal(next(tracks, 'four'), undefined);
  assert.equal(previous(tracks, 'one'), undefined);
});

test('when the playing track is filtered out, next carries on from where it sat in the year', () => {
  const vocal = (order) => arrange(tracks, { order, label: 'vocal' });
  const playing = { slug: 'two', week: 2 };
  assert.equal(neighbour(vocal('oldest'), playing.slug, 1, tracks).slug, 'four');
  assert.equal(neighbour(vocal('oldest'), playing.slug, -1, tracks).slug, 'one');
  assert.equal(neighbour(vocal('newest'), playing.slug, 1, arrange(tracks, { order: 'newest' })).slug, 'one');
});

test('labels shared by two or more tracks become filters, most used first', () => {
  assert.deepEqual(sharedLabels(tracks), [{ label: 'dnb', count: 3 }, { label: 'vocal', count: 2 }]);
});
