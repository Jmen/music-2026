import { test } from 'node:test';
import assert from 'node:assert/strict';
import { leavesPageBehind, needsBar } from '../src/follow.js';

test('the page goes with the music when the track it shows gives way to another', () => {
  assert.equal(leavesPageBehind({ page: 'jump', before: 'jump', now: 'go-fast' }), true);
});

test('the page stays while its own track plays, starts or stops', () => {
  assert.equal(leavesPageBehind({ page: 'jump', before: 'jump', now: 'jump' }), false);
  assert.equal(leavesPageBehind({ page: 'jump', before: undefined, now: 'jump' }), false);
  assert.equal(leavesPageBehind({ page: 'jump', before: 'empty', now: 'jump' }), false);
});

test('the page stays when it is about something other than the track that was playing', () => {
  assert.equal(leavesPageBehind({ page: 'jump', before: 'empty', now: 'go-fast' }), false);
  assert.equal(leavesPageBehind({ page: '', before: 'empty', now: 'go-fast' }), false);
  assert.equal(leavesPageBehind({ page: '', before: undefined, now: 'go-fast' }), false);
});

test('the bar is there on other pages whenever a track is loaded', () => {
  assert.equal(needsBar({ page: '', now: 'jump', isInView: false }), true);
  assert.equal(needsBar({ page: 'bpm-13', now: 'jump', isInView: false }), true);
  assert.equal(needsBar({ page: '', now: undefined, isInView: false }), false);
});

test('the bar steps aside for the player on the page of the track it would show', () => {
  assert.equal(needsBar({ page: 'jump', now: 'jump', isInView: true }), false);
  assert.equal(needsBar({ page: 'jump', now: undefined, isInView: true }), false);
});

test('the bar comes back when the page is about another track, or its player is scrolled away', () => {
  assert.equal(needsBar({ page: 'jump', now: 'go-fast', isInView: true }), true);
  assert.equal(needsBar({ page: 'jump', now: 'jump', isInView: false }), true);
});
