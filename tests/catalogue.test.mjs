import { test } from 'node:test';
import assert from 'node:assert/strict';
import { applyEdit, mergeSynced } from '../scripts/catalogue.mjs';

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
