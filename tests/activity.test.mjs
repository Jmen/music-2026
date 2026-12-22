import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildYear, lengthLevel, longestStreak, monthLabels, weekStatus } from '../src/activity.js';

const track = (week, postedAt) => ({ slug: `week-${week}`, week, postedAt });

test('the year is 52 weeks, each running Monday to Sunday', () => {
  const year = buildYear([]);
  assert.equal(year.length, 52);
  assert.ok(year.every(({ days }) => days.length === 7));
  assert.equal(year[0].days[0].date, '2025-12-29');
  assert.equal(year[51].days[6].date, '2026-12-27');
});

test('a track appears in its week, on the day it was posted', () => {
  const goFast = track(51, '2026-12-20T23:35:00Z');
  const week = buildYear([goFast])[50];
  assert.equal(week.track, goFast);
  assert.deepEqual(week.days.map(({ track: posted }) => posted), [null, null, null, null, null, null, goFast]);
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

test('each month is labelled at the first week that starts in it', () => {
  const labels = monthLabels(buildYear([]));
  assert.equal(labels.length, 12);
  assert.deepEqual(labels.slice(0, 3), [{ week: 1, month: 'Jan' }, { week: 6, month: 'Feb' }, { week: 10, month: 'Mar' }]);
});
