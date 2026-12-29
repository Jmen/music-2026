import { test } from 'node:test';
import assert from 'node:assert/strict';
import { applyEdit, homeOf, mergeSynced, needsDownload } from '../scripts/catalogue.mjs';

const track = (overrides) => ({
  slug: 'go-fast', title: 'Go Fast', week: 51, seconds: 149, audio: 'audio/51-go-fast.mp3',
  labels: ['dnb'], description: ['Original words'], ...overrides,
});

test('editing changes only the description and labels of that track', () => {
  const other = track({ slug: 'jump', week: 16 });
  const edited = applyEdit([other, track()], 'go-fast', { description: 'New words', labels: ['dnb', 'vocal'] });
  assert.deepEqual(edited, [other, track({ description: ['New words'], labels: ['dnb', 'vocal'] })]);
});

test('each line of an edited description becomes a paragraph', () => {
  const [edited] = applyEdit([track()], 'go-fast', { description: ' First \n\n\nSecond\r\n', labels: [] });
  assert.deepEqual(edited.description, ['First', 'Second']);
});

test('edited labels are tidied so the same label is never saved twice', () => {
  const [edited] = applyEdit([track()], 'go-fast', { description: '', labels: [' Vocal', 'vocal', 'Drum and Bass', ''] });
  assert.deepEqual(edited.labels, ['dnb', 'vocal']);
});

test('refuses an edit to an unknown track or with the wrong shape', () => {
  assert.throws(() => applyEdit([track()], 'nope', { description: '', labels: [] }), /nope/);
  assert.throws(() => applyEdit([track()], 'go-fast', { description: 'x' }), /labels/);
  assert.throws(() => applyEdit([track()], 'go-fast', { labels: ['x'] }), /description/);
});

test('syncing keeps your edits but picks up a replaced audio file', () => {
  const mine = track({ title: 'Go Faster', description: ['My words'], labels: ['mine'] });
  const [merged] = mergeSynced([mine], [track({ seconds: 200 })]);
  assert.deepEqual(merged, { ...mine, seconds: 200 });
});

test('syncing adds new tracks in week order', () => {
  const final = track({ slug: 'finale', week: 52 });
  const early = track({ slug: 'jump', week: 16 });
  assert.deepEqual(mergeSynced([track()], [final, early, track()]).map(({ week }) => week), [16, 51, 52]);
});

test('syncing never drops a track that has gone from WeeklyBeats', () => {
  assert.equal(mergeSynced([track()], []).length, 1);
});

test('audio is only downloaded when WeeklyBeats has a file not seen before, so your own export stays', () => {
  assert.equal(needsDownload({ hasFile: true, seen: 'first', there: 'first' }), false);
  assert.equal(needsDownload({ hasFile: true, seen: 'first', there: 'second' }), true);
  assert.equal(needsDownload({ hasFile: false, seen: 'first', there: 'first' }), true);
  assert.equal(needsDownload({ hasFile: false, seen: undefined, there: 'first' }), true);
});

test('a new track is kept under its WeeklyBeats name and week', () => {
  assert.deepEqual(homeOf([track()], { slug: 'good-time', week: 1 }), { slug: 'good-time', audio: 'audio/01-good-time.mp3' });
});

test('a track you have renamed is found by its old name or its new one', () => {
  const renamed = track({ slug: 'slow-down', title: 'Slow Down', audio: 'audio/51-slow-down.mp3', weeklybeats: 'go-fast' });
  ['go-fast', 'slow-down'].forEach((slug) => {
    assert.deepEqual(homeOf([track({ slug: 'jump' }), renamed], { slug, week: 51 }), { slug: 'slow-down', audio: 'audio/51-slow-down.mp3' });
  });
});

test('syncing a renamed track keeps its new name, and what it is called on WeeklyBeats', () => {
  const renamed = track({ slug: 'slow-down', title: 'Slow Down', audio: 'audio/51-slow-down.mp3', weeklybeats: 'go-fast' });
  const synced = track({ ...homeOf([renamed], { slug: 'go-fast', week: 51 }), seconds: 200 });
  assert.deepEqual(mergeSynced([renamed], [synced]), [{ ...renamed, seconds: 200 }]);
});

test('a track can be made a favourite and stop being one, without changing anything else', () => {
  const edit = { description: 'Original words', labels: ['dnb'] };
  const [favourite] = applyEdit([track()], 'go-fast', { ...edit, favourite: true });
  assert.deepEqual(favourite, track({ favourite: true }));
  assert.deepEqual(applyEdit([favourite], 'go-fast', { ...edit, favourite: false }), [track()]);
  assert.deepEqual(applyEdit([favourite], 'go-fast', edit), [favourite]);
  assert.throws(() => applyEdit([track()], 'go-fast', { ...edit, favourite: 'yes' }), /favourite/);
});

test('syncing keeps your favourites', () => {
  assert.deepEqual(mergeSynced([track({ favourite: true })], [track({ seconds: 200 })]), [track({ favourite: true, seconds: 200 })]);
});
