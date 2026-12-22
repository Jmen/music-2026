import { lengthLevel, longestStreak, WEEKS } from './activity.js';
import { clock, el, formatDate, icon, longClock } from './dom.js';
import { renderGrid, setUpTips } from './grid.js';
import { createPlayer, createScrubber } from './player.js';
import { arrange, neighbour, sharedLabels } from './playlist.js';
import { renderTrackPage } from './track-page.js';

const $ = (selector) => document.querySelector(selector);
const $$ = (selector) => [...document.querySelectorAll(selector)];

const state = {
  tracks: [],
  waveforms: {},
  order: 'oldest',
  label: null,
  view: window.matchMedia('(max-width: 700px)').matches ? 'weeks' : 'days',
  editing: false,
};
let homeScroll = 0;
let scrubbers = [];

const countTracks = (count, label) => [count, label, count === 1 ? 'track' : 'tracks'].filter(Boolean).join(' ');
const queue = () => arrange(state.tracks, state);
const runningOrder = () => arrange(state.tracks, { order: state.order });
const getNeighbour = (track, step) => neighbour(queue(), track.slug, step, runningOrder());

const player = createPlayer({
  getNeighbour,
  onChange: () => { showPlayer(); showPlaying(); },
  onTime: () => showTime(),
  onProblem: (track) => showProblem(`“${track.title}” could not be played. Check your connection and try again.`),
});

const showProblem = (message) => {
  $('#problem').textContent = message ?? '';
  $('#problem').hidden = !message;
};

const addScrubber = (track) => {
  const scrubber = createScrubber(track, state.waveforms[track.slug] ?? [100], player.seek);
  scrubbers = [...scrubbers.filter(({ node }) => node.isConnected), { ...scrubber, slug: track.slug }];
  return scrubber.node;
};

/* Home */

const showActivity = () => {
  const { tracks, view } = state;
  const days = new Set(tracks.map(({ postedAt }) => postedAt.slice(0, 10))).size;
  $('#activity-title').textContent = view === 'days'
    ? `${tracks.length} tracks on ${days} days`
    : `Active in ${tracks.length} of ${WEEKS} weeks`;
  const streak = longestStreak(tracks);
  const length = longClock(tracks.reduce((sum, { seconds }) => sum + seconds, 0));
  $('#summary').textContent = `${length} of music. Longest streak: ${streak.weeks} weeks, from week ${streak.from} to ${streak.to}.`;
  renderGrid($('#grid'), { tracks, view, now: new Date(), onPlay: player.toggle });
  $$('[data-view]').forEach((button) => button.setAttribute('aria-pressed', button.dataset.view === view));
};

const trackRow = (track) => el('li', { 'data-row': track.slug },
  el('button', {
    type: 'button', class: `pad play-toggle level-${lengthLevel(track.seconds)}`,
    'data-slug': track.slug, 'data-play': true, onclick: () => player.toggle(track),
  }, icon('play'), icon('pause')),
  el('span', { class: 'week' }, el('span', { class: 'unseen' }, 'Week '), String(track.week)),
  el('a', { class: 'title', href: `#/${track.slug}` }, track.title),
  el('span', { class: 'row-labels' }, track.labels.join(', ')),
  el('time', { datetime: track.postedAt }, formatDate(track.postedAt, { day: 'numeric', month: 'short' })),
  el('span', { class: 'length' }, clock(track.seconds)));

const showTracks = () => {
  const { label, order, tracks } = state;
  const list = queue();
  $('#tracks-title').textContent = label ? `${countTracks(list.length)} labelled ${label}` : 'All tracks';
  $('#play-all').replaceChildren(icon('play'), label ? `Play ${countTracks(list.length, label)}` : `Play all ${countTracks(list.length)}`);
  $('#track-list').replaceChildren(...list.map(trackRow));
  $$('[data-order]').forEach((button) => button.setAttribute('aria-pressed', button.dataset.order === order));

  const shared = sharedLabels(tracks);
  // A one-off label can still be chosen from a track page, so show it while it is active.
  const filters = label && !shared.some((filter) => filter.label === label)
    ? [...shared, { label, count: list.length }] : shared;
  $('#filters').replaceChildren(...[{ label: null, count: tracks.length }, ...filters].map((filter) => el('button', {
    type: 'button', class: 'label', 'data-label': filter.label ?? '', 'aria-pressed': String(filter.label === label),
    onclick: () => chooseLabel(filter.label),
  }, filter.label ?? 'All', el('span', {}, String(filter.count)))));

  const slugs = new Set(list.map(({ slug }) => slug));
  $$('#grid [data-slug]').forEach((pad) => pad.classList.toggle('dimmed', !slugs.has(pad.dataset.slug)));
  showPlaying();
};

const chooseLabel = (label) => {
  state.label = label;
  showTracks();
  showPlayer();
  $(`#filters [data-label="${CSS.escape(label ?? '')}"]`)?.focus({ preventScroll: true });
};

/* Playing */

const showPlaying = () => {
  const { track, playing } = player;
  $$('[data-play]').forEach((button) => {
    const isCurrent = button.dataset.slug === track?.slug;
    const { title } = state.tracks.find(({ slug }) => slug === button.dataset.slug);
    button.classList.toggle('current', isCurrent);
    button.classList.toggle('playing', isCurrent && playing);
    button.setAttribute('aria-label', `${isCurrent && playing ? 'Pause' : 'Play'} ${title}`);
  });
  $$('[data-row]').forEach((row) => row.classList.toggle('current', row.dataset.row === track?.slug));
};

const showTime = () => {
  const { track, seconds } = player;
  if (!track) return;
  scrubbers.filter(({ slug }) => slug === track.slug).forEach(({ update }) => update(seconds));
  scrubbers.filter(({ slug }) => slug !== track.slug).forEach(({ update }) => update(0));
  $('#player .elapsed').textContent = clock(seconds);
};

const showPlayer = () => {
  const { track, playing } = player;
  const bar = $('#player');
  if (!track) return;
  if (bar.dataset.track !== track.slug) {
    showProblem(null);
    bar.dataset.track = track.slug;
    bar.hidden = false;
    document.body.classList.add('has-player');
    bar.replaceChildren(
      el('div', { class: 'controls' },
        el('button', { type: 'button', 'aria-label': 'Previous track', 'data-step': -1, onclick: () => player.move(-1) }, icon('previous')),
        el('button', {
          type: 'button', class: 'pad play-toggle', 'data-slug': track.slug, 'data-play': true, onclick: () => player.toggle(),
        }, icon('play'), icon('pause')),
        el('button', { type: 'button', 'aria-label': 'Next track', 'data-step': 1, onclick: () => player.move(1) }, icon('next'))),
      el('div', { class: 'now' }, el('a', { href: `#/${track.slug}` }, track.title), el('span', {}, `Week ${track.week}`)),
      el('span', { class: 'elapsed' }, clock(player.seconds)),
      addScrubber(track),
      el('span', { class: 'total' }, clock(track.seconds)),
    );
  }
  $('#player [data-step="1"]').disabled = !getNeighbour(track, 1);
  if ('mediaSession' in navigator) navigator.mediaSession.playbackState = playing ? 'playing' : 'paused';
};

/* Pages */

const showTrackPage = (track) => {
  renderTrackPage($('#track-page'), {
    track,
    tracks: state.tracks,
    editing: state.editing,
    scrubber: addScrubber(track),
    onToggle: player.toggle,
    onLabel: (label) => {
      state.label = label;
      homeScroll = null;
      window.location.hash = '#/';
    },
    onEdit: () => { state.editing = true; showTrackPage(track); $('#edit-description').focus(); },
    onCancel: () => { state.editing = false; showTrackPage(track); },
    onSaved: (saved, next) => {
      const updated = { ...track, ...saved };
      state.tracks = state.tracks.map((other) => (other.slug === saved.slug ? updated : other));
      state.editing = Boolean(next);
      if (next) window.location.hash = `#/${next.slug}`;
      else showTrackPage(updated);
    },
  });
  showPlaying();
  showTime();
};

const showPage = () => {
  const slug = window.location.hash.replace(/^#\/?/, '');
  const track = state.tracks.find((other) => other.slug === slug);
  const wasHome = !$('#home').hidden;
  if (track && wasHome) homeScroll = window.scrollY;

  $('#home').hidden = Boolean(track);
  $('#track-page').hidden = !track;
  document.title = track ? `${track.title} by J_men` : 'J_men: Weekly Beats 2026';

  if (track) {
    showTrackPage(track);
    window.scrollTo(0, 0);
    $('#track-page h1').focus({ preventScroll: true });
    return;
  }
  state.editing = false;
  $('#track-page').replaceChildren();
  if (state.label && !state.tracks.some(({ labels }) => labels.includes(state.label))) state.label = null;
  showActivity();
  showTracks();
  if (homeScroll === null) $('#tracks').scrollIntoView();
  else window.scrollTo(0, homeScroll);
};

const setUp = () => {
  $('#play-all').addEventListener('click', () => {
    const [first] = queue();
    player.seek(first, 0);
    player.play(first);
  });
  $$('[data-view]').forEach((button) => button.addEventListener('click', () => {
    state.view = button.dataset.view;
    showActivity();
    showTracks();
  }));
  $$('[data-order]').forEach((button) => button.addEventListener('click', () => {
    state.order = button.dataset.order;
    showTracks();
    showPlayer();
  }));
  $('[data-skip]').addEventListener('click', (event) => {
    event.preventDefault();
    ($('#home').hidden ? $('#track-page h1') : $('#tracks')).focus();
  });
  document.addEventListener('keydown', (event) => {
    if (event.key !== ' ' || !player.track || event.target.closest('button, a, input, textarea')) return;
    event.preventDefault();
    player.toggle();
  });
  setUpTips($('#grid'), $('#tip'));
  window.addEventListener('hashchange', showPage);
};

const load = async (path) => {
  const response = await fetch(path);
  if (!response.ok) throw new Error(`${path} answered ${response.status}`);
  return response.json();
};

try {
  [state.tracks, state.waveforms] = await Promise.all([load('data/tracks.json'), load('data/waveforms.json')]);
  setUp();
  showPage();
} catch (error) {
  console.error(error);
  showProblem('The tracks could not be loaded. Refresh the page to try again.');
}
