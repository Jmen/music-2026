import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildYear, lengthLevel, longestStreak, weekStatus } from '../src/activity.js';

const track = (week, postedAt) => ({ slug: `week-${week}`, week, postedAt });

test('the year is 52 weeks, ending on Sunday 27 December', () => {
  const year = buildYear([]);
  assert.equal(year.length, 52);
  assert.deepEqual(year[0], { week: 1, track: null, lastDay: '2026-01-04' });
  assert.equal(year[51].lastDay, '2026-12-27');
});

test('a track appears in its week', () => {
  const goFast = track(51, '2026-12-20T23:35:00Z');
  const year = buildYear([goFast]);
  assert.equal(year[50].track, goFast);
  assert.equal(year.filter((week) => week.track).length, 1);
});

test('weeks without a track are missed, open now, or still to come', () => {
  const now = new Date('2026-12-22T21:00:00Z');
  assert.equal(weekStatus({ week: 50, track: track(50) }, now), 'done');
  assert.equal(weekStatus({ week: 43, track: null }, now), 'missed');
  assert.equal(weekStatus({ week: 52, track: null }, now), 'open');
  assert.equal(weekStatus({ week: 52, track: null }, new Date('2026-12-15T12:00:00Z')), 'ahead');
  assert.equal(weekStatus({ week: 52, track: null }, new Date('2026-12-28T00:00:00Z')), 'missed');
});

test('the longest streak counts weeks in a row', () => {
  const streak = longestStreak([1, 2, 4, 5, 6, 9].map((week) => track(week)));
  assert.deepEqual(streak, { weeks: 3, from: 4, to: 6 });
  assert.equal(longestStreak([]), null);
});

test('longer tracks get a stronger shade', () => {
  assert.deepEqual([50, 119, 120, 180, 239, 240, 400].map(lengthLevel), [1, 1, 2, 3, 3, 4, 4]);
});
