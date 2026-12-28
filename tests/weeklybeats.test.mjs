import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseProfile, parseTrackPage } from '../scripts/weeklybeats.mjs';

const trackPage = ({
  title = 'Go Fast',
  posted = 'December 20, 2026 11:35 pm',
  notes = '<p>Started with a vocal</p>',
  tags = ['dnb', 'week 51 2026'],
  file = 'j_men_weeklybeats-2026_51_go-fast.mp3',
} = {}) => `
  <div id="item_content_block"><h3>${title}</h3>
    <span id="item_user"><a href="https://weeklybeats.com/j_men">By J_men</a> on ${posted}</span></div>
  <p id="item_description">
  ${notes}
  </p>
  <div id="item_license">Copyright All rights reserved</div>
  <a id="item_download" href="https://weeklybeats.s3.amazonaws.com/music/2026/${file}?AWSAccessKeyId=X&amp;Expires=1">Download</a>
  <div id="item_tags"><b>Tags</b>: ${tags.map((t) => `<a href="/music?s=tag:x" class="form_popular_tags">${t}</a>`).join(', ')},
    <a href="https://weeklybeats.com/j_men" class="form_popular_tags artist">View by:J_men</a></div>
  <div id="item_comments"><div class="post-entry"><p>Love the energy!</p></div></div>`;

test('lists each track linked from the profile once', () => {
  const html = `
    <a href="https://weeklybeats.com/j_men/music/go-fast">Go Fast</a>
    <a href="https://weeklybeats.com/j_men/music/good-time">Good Time</a>
    <a href="https://weeklybeats.com/j_men/music/go-fast">Play</a>
    <a href="https://weeklybeats.com/someone_else/music/other">Other</a>`;
  assert.deepEqual(parseProfile(html, 'j_men'), ['go-fast', 'good-time']);
});

test('reads the details of a track', () => {
  const track = parseTrackPage(trackPage(), 'go-fast');
  assert.equal(track.slug, 'go-fast');
  assert.equal(track.title, 'Go Fast');
  assert.equal(track.week, 51);
  assert.equal(track.postedAt, '2026-12-20T23:35:00Z');
  assert.equal(track.audioUrl, 'https://weeklybeats.s3.amazonaws.com/music/2026/j_men_weeklybeats-2026_51_go-fast.mp3');
  assert.deepEqual(track.description, ['Started with a vocal']);
});

test('converts midday and midnight posting times correctly', () => {
  const postedAt = (posted) => parseTrackPage(trackPage({ posted }), 'x').postedAt;
  assert.equal(postedAt('May 2, 2026 12:08 pm'), '2026-05-02T12:08:00Z');
  assert.equal(postedAt('May 2, 2026 12:08 am'), '2026-05-02T00:08:00Z');
});

test('reads the posting date of a track posted today or yesterday', () => {
  const postedAt = (posted, now) => parseTrackPage(trackPage({ posted }), 'x', new Date(now)).postedAt;
  assert.equal(postedAt('Yesterday 11:08 pm', '2026-12-28T00:02:00Z'), '2026-12-27T23:08:00Z');
  assert.equal(postedAt('Yesterday 11:08 pm', '2027-01-01T09:00:00Z'), '2026-12-31T23:08:00Z');
  assert.equal(postedAt('Today 12:08 am', '2026-12-28T09:00:00Z'), '2026-12-28T00:08:00Z');
});

test('says which track has a posting date it cannot read, rather than saving it without one', () => {
  assert.throws(() => parseTrackPage(trackPage({ posted: 'a while ago' }), 'go-fast'), /go-fast.*a while ago/);
});

test('drops the automatic week label and merges drum and bass into dnb', () => {
  const { labels } = parseTrackPage(trackPage({ tags: ['drum and bass', 'dnb', 'Melodic', 'week 10 2026'] }), 'x');
  assert.deepEqual(labels, ['dnb', 'melodic']);
});

test('keeps paragraphs, line breaks and links in the description as plain text', () => {
  const { description } = parseTrackPage(trackPage({
    notes: '<p>I&#039;m learning<br />\n<a href="https://youtu.be/abc?a=1&amp;b=2">https://youtu.be/abc?a=1&amp;b=2</a></p><p>Second &amp; last</p>',
  }), 'x');
  assert.deepEqual(description, ["I'm learning", 'https://youtu.be/abc?a=1&b=2', 'Second & last']);
});

test('never picks up comments', () => {
  assert.doesNotMatch(JSON.stringify(parseTrackPage(trackPage(), 'x')), /Love the energy/);
});

test('says which track is broken when the page layout changes', () => {
  assert.throws(() => parseTrackPage('<html>maintenance</html>', 'go-fast'), /go-fast.*title/);
});
