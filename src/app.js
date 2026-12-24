import { activeWeeks, lengthLevel, longestStreak, WEEKS } from './activity.js';
import { clock, el, formatDate, icon, longClock } from './dom.js';
import { canEdit } from './editor.js';
import { renderGrid, setUpTips } from './grid.js';
import { createPlayer, createScrubber, createVolumeControl } from './player.js';
import { arrange, neighbour, sharedLabels } from './playlist.js';
import { createStage } from './stage.js';
import { renderTrackPage } from './track-page.js';
import { createVideo } from './video.js';
import { createVolume } from './volume.js';

const $ = (selector) => document.querySelector(selector);
const $$ = (selector) => [...document.querySelectorAll(selector)];

const state = {
  tracks: [],
  live: [],
  waveforms: {},
  visuals: [],
  order: 'oldest',
  label: null,
  editing: false,
};
let homeScroll = 0;
let scrubbers = [];
let video = null;
let stage = null;
let startVideo = false;

const plural = (count, noun) => `${count} ${noun}${count === 1 ? '' : 's'}`;
const everything = () => [...state.tracks, ...state.live];
// Only tracks can play one after another. Live sets are videos, each on its own page.
const queue = () => arrange(state.tracks, state);
const runningOrder = () => arrange(state.tracks, { order: state.order });
const getNeighbour = (track, step) => neighbour(queue(), track.slug, step, runningOrder());

const player = createPlayer({
  getNeighbour,
  onChange: () => {
    if (player.playing) video?.stop();
    showPlayer();
    showPlaying();
    stage?.update();
  },
  onTime: () => showTime(),
  onProblem: (track) => showProblem(`“${track.title}” could not be played. Check your connection and try again.`),
});

const volumeControl = createVolumeControl(createVolume({
  getItem: (key) => window.localStorage.getItem(key),
  setItem: (key, value) => window.localStorage.setItem(key, value),
}), player.setVolume);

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
  $('#activity-title').textContent = `Active in ${activeWeeks(everything()).length} of ${WEEKS} weeks`;
  const streak = longestStreak(everything());
  const length = longClock(state.tracks.reduce((sum, { seconds }) => sum + seconds, 0));
  $('#summary').textContent = `${length} of music. Longest streak: ${streak.weeks} weeks, from week ${streak.from} to ${streak.to}.`;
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

const liveRow = (set) => el('li', { 'data-row': set.slug },
  el('button', { type: 'button', class: 'pad play-toggle outlined', 'aria-label': `Watch ${set.title}`, onclick: () => watch(set) }, icon('play')),
  el('span', { class: 'week live' }, 'Live'),
  el('a', { class: 'title', href: `#/${set.slug}` }, set.title),
  el('span', { class: 'row-labels' }, set.labels.join(', ')),
  el('time', { datetime: set.date }, formatDate(set.date, { day: 'numeric', month: 'short' })),
  el('span', { class: 'length' }, clock(set.seconds)));

const describe = (list, label) => {
  const live = list.filter((item) => item.live).length;
  const tracks = list.length - live;
  const contents = [tracks && plural(tracks, 'track'), live && plural(live, 'live set')].filter(Boolean).join(' and ');
  return label && tracks ? `${contents} labelled ${label}` : contents;
};

const showTracks = () => {
  const { label, order } = state;
  const list = arrange(everything(), state);
  const playable = queue().length;
  $('#tracks-title').textContent = describe(list, label);
  $('#play-all').hidden = !playable;
  $('#play-all').replaceChildren(icon('play'), label ? `Play ${plural(playable, `${label} track`)}` : `Play all ${plural(playable, 'track')}`);
  $('#track-list').replaceChildren(...list.map((item) => (item.live ? liveRow(item) : trackRow(item))));
  $$('[data-order]').forEach((button) => button.setAttribute('aria-pressed', button.dataset.order === order));

  const shared = sharedLabels(everything());
  // A one-off label can still be chosen from a track page, so show it while it is active.
  const filters = label && !shared.some((filter) => filter.label === label)
    ? [...shared, { label, count: list.length }] : shared;
  $('#filters').replaceChildren(...[{ label: null, count: everything().length }, ...filters].map((filter) => el('button', {
    type: 'button', class: 'label', 'data-label': filter.label ?? '', 'aria-pressed': String(filter.label === label),
    onclick: () => chooseLabel(filter.label),
  }, filter.label ?? 'All', el('span', {}, String(filter.count)))));

  renderGrid($('#grid'), {
    tracks: state.tracks,
    live: state.live,
    isShown: ({ labels }) => !label || labels.includes(label),
    now: new Date(),
    onPlay: player.toggle,
    onWatch: watch,
  });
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
  stage?.update();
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
      ...(volumeControl ? [volumeControl] : []),
    );
  }
  $('#player [data-step="1"]').disabled = !getNeighbour(track, 1);
  if ('mediaSession' in navigator) navigator.mediaSession.playbackState = playing ? 'playing' : 'paused';
};

/* Pages */

const waveformDeck = (track) => el('div', { class: 'deck' },
  el('button', {
    type: 'button', class: 'pad play-toggle', 'data-slug': track.slug, 'data-play': true, onclick: () => player.toggle(track),
  }, icon('play'), icon('pause')),
  addScrubber(track));

const openStage = (track) => {
  const opened = createStage(track, {
    player,
    rules: state.visuals,
    only: canEdit && new URLSearchParams(window.location.search).get('try'),
    onMovedOn: ({ slug }) => { window.location.hash = `#/${slug}`; },
  });
  // The visual is an extra: without it, the page still has everything needed to play the track.
  opened.ready.catch((error) => {
    console.error(error);
    opened.node.remove();
  });
  return opened;
};
const closeStage = () => {
  stage?.remove();
  stage = null;
};

const showTrackPage = (item) => {
  closeStage();
  video = item.live ? createVideo(item, { onStart: player.pause }) : null;
  stage = item.live ? null : openStage(item);
  renderTrackPage($('#track-page'), {
    item,
    items: arrange(everything(), { order: 'oldest' }),
    media: video?.node ?? el('div', {}, stage.node, waveformDeck(item)),
    editing: state.editing,
    onLabel: (label) => {
      state.label = label;
      homeScroll = null;
      window.location.hash = '#/';
    },
    onSaved: (saved, next) => {
      const replace = (list) => list.map((other) => (other.slug === saved.slug ? saved : other));
      state.tracks = replace(state.tracks);
      state.live = replace(state.live);
      stage?.show(saved).catch(() => {}); // new labels can mean a new visual
      state.editing = Boolean(next);
      if (next) window.location.hash = `#/${next.slug}`;
    },
  });
  state.editing = false;
  showPlaying();
  showTime();
};

const watch = (set) => {
  startVideo = true;
  window.location.hash = `#/${set.slug}`;
};

const showPage = () => {
  const slug = window.location.hash.replace(/^#\/?/, '');
  const track = everything().find((other) => other.slug === slug);
  const wasHome = !$('#home').hidden;
  if (track && wasHome) homeScroll = window.scrollY;

  $('#home').hidden = Boolean(track);
  $('#track-page').hidden = !track;
  document.title = track ? `${track.title} by J_men` : 'J_men: Weekly Beats 2026';

  if (track) {
    showTrackPage(track);
    window.scrollTo(0, 0);
    $('#track-page h1').focus({ preventScroll: true });
    if (startVideo) video?.start();
    startVideo = false;
    return;
  }
  $('#track-page').replaceChildren();
  closeStage();
  video = null;
  if (state.label && !everything().some(({ labels }) => labels.includes(state.label))) state.label = null;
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
  const [tracks, live, waveforms, visuals] = await Promise.all(
    ['data/tracks.json', 'data/live.json', 'data/waveforms.json', 'data/visuals.json'].map(load),
  );
  Object.assign(state, { tracks, waveforms, visuals, live: live.map((set) => ({ ...set, live: true })) });
  setUp();
  showPage();
} catch (error) {
  console.error(error);
  showProblem('The tracks could not be loaded. Refresh the page to try again.');
}
