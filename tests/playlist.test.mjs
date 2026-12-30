import { test } from 'node:test';
import assert from 'node:assert/strict';
import { arrange, findPlace, labelOfAll, neighbour, sharedLabels } from '../src/playlist.js';

const tracks = [
  { slug: 'one', postedAt: '2026-01-04T22:00:00Z', labels: ['dnb', 'vocal'] },
  { slug: 'two', postedAt: '2026-01-10T22:00:00Z', labels: ['ambient'] },
  { slug: 'three', postedAt: '2026-01-18T22:00:00Z', labels: ['dnb'] },
  { slug: 'four', postedAt: '2026-01-25T22:00:00Z', labels: ['dnb', 'vocal'] },
];
const slugs = (list) => list.map(({ slug }) => slug);
const next = (list, slug) => neighbour(list, slug, 1)?.slug;
const previous = (list, slug) => neighbour(list, slug, -1)?.slug;

test('orders tracks oldest or newest first', () => {
  assert.deepEqual(slugs(arrange(tracks, { order: 'oldest' })), ['one', 'two', 'three', 'four']);
  assert.deepEqual(slugs(arrange(tracks, { order: 'newest' })), ['four', 'three', 'two', 'one']);
});

test('live sets sit among the tracks by date', () => {
  const withLive = [...tracks, { slug: 'gig', date: '2026-01-14', labels: ['live'] }];
  assert.deepEqual(slugs(arrange(withLive, { order: 'oldest' })), ['one', 'two', 'gig', 'three', 'four']);
  assert.deepEqual(slugs(arrange(withLive, { order: 'newest' })), ['four', 'three', 'gig', 'two', 'one']);
});

test('filters by label and keeps the chosen order', () => {
  assert.deepEqual(slugs(arrange(tracks, { order: 'newest', label: 'dnb' })), ['four', 'three', 'one']);
});

test('shows only the favourites when asked, in the chosen order', () => {
  const chosen = tracks.map((track) => (['one', 'three'].includes(track.slug) ? { ...track, favourite: true } : track));
  assert.deepEqual(slugs(arrange(chosen, { order: 'newest', favourites: true })), ['three', 'one']);
  assert.deepEqual(slugs(arrange(tracks, { order: 'newest', favourites: true })), []);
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
  const playing = { slug: 'two' };
  assert.equal(neighbour(vocal('oldest'), playing.slug, 1, tracks).slug, 'four');
  assert.equal(neighbour(vocal('oldest'), playing.slug, -1, tracks).slug, 'one');
  assert.equal(neighbour(vocal('newest'), playing.slug, 1, arrange(tracks, { order: 'newest' })).slug, 'one');
});

test('labels shared by two or more tracks become filters, most used first', () => {
  assert.deepEqual(sharedLabels(tracks), [{ label: 'dnb', count: 3 }, { label: 'vocal', count: 2 }]);
});

test('finds the label that every one of some items has, whatever it is called', () => {
  const sets = [{ labels: ['hardware', 'gig'] }, { labels: ['gig'] }];
  assert.equal(labelOfAll(sets), 'gig');
  assert.equal(labelOfAll([...sets, { labels: ['hardware'] }]), null);
  assert.equal(labelOfAll([]), null);
});

const placeOf = (slug, chosen) => {
  const { previous, next, ...place } = findPlace(tracks, slug, chosen);
  return { ...place, previous: previous?.slug, next: next?.slug };
};

test('a track page leads to its neighbours in the list it was chosen from', () => {
  assert.deepEqual(placeOf('three', { order: 'oldest' }), { position: 3, count: 4, previous: 'two', next: 'four' });
  assert.deepEqual(placeOf('three', { order: 'oldest', label: 'dnb' }), { position: 2, count: 3, previous: 'one', next: 'four' });
  assert.deepEqual(placeOf('four', { order: 'newest', label: 'vocal' }), { position: 1, count: 2, previous: undefined, next: 'one' });
});

test('a track that is not in the filter has no place in it, but still leads into it', () => {
  assert.deepEqual(placeOf('two', { order: 'oldest', label: 'dnb' }), { position: null, count: 3, previous: 'one', next: 'three' });
});
