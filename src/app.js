import { activeWeeks, lengthLevel, longestStreak, WEEKS } from './activity.js';
import { clock, el, formatDate, icon, longClock } from './dom.js';
import { canEdit } from './editor.js';
import { leavesPageBehind, needsBar } from './follow.js';
import { createGraphs } from './graphs.js';
import { renderGrid, setUpTips } from './grid.js';
import { createPlayer, createScrubber, createVolumeControls } from './player.js';
import { arrange, findPlace, isIn, labelOfAll, neighbour, sharedLabels } from './playlist.js';
import { createScreen } from './screen.js';
import { createSetting } from './setting.js';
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
  sounds: {},
  references: [],
  visuals: [],
  order: 'oldest',
  label: null,
  favourites: false,
  editing: false,
};
let homeScroll = 0;
let scrubbers = [];
let video = null;
let stage = null;
let startVideo = false;
let lastPlayed;
let deck = null; // the player on an open track page
let graphs = null; // of the sound of the track on an open page
let preview = null; // the small visual in the bar
let focusOn = null;

const plural = (count, noun) => `${count} ${noun}${count === 1 ? '' : 's'}`;
const everything = () => [...state.tracks, ...state.live];
// Only tracks can play one after another. Live sets are videos, each on its own page.
const queue = () => arrange(state.tracks, state);
const runningOrder = () => arrange(state.tracks, { order: state.order });
const getNeighbour = (track, step) => neighbour(queue(), track.slug, step, runningOrder());

const player = createPlayer({
  getNeighbour,
  playsOn: () => !deck || autoPlay.on, // the switch is on track pages, so elsewhere the playlist always plays on
  onChange: () => {
    if (player.playing) video?.stop();
    followMusic();
    showPlayer();
    showPlaying();
    stage?.update();
    preview?.refresh();
    graphs?.refresh();
  },
  onTime: () => showTime(),
  onProblem: (track) => showProblem(`“${track.title}” could not be played. Check your connection and try again.`),
});

const settings = {
  getItem: (key) => window.localStorage.getItem(key),
  setItem: (key, value) => window.localStorage.setItem(key, value),
};
const volumeControl = createVolumeControls(createVolume(settings), player.setVolume);
const autoPlay = createSetting(settings, 'auto-play');
const showsGraphs = createSetting(settings, 'graphs');

const showProblem = (message) => {
  $('#problem').textContent = message ?? '';
  $('#problem').hidden = !message;
};

/* The parts of a player, for the bar and for track pages */

const playButton = (track) => el('button', {
  type: 'button', class: 'pad play-toggle', 'data-slug': track.slug, 'data-play': true, onclick: () => player.toggle(track),
}, icon('play'), icon('pause'));

const controls = (track) => {
  const step = (by, label, name) => el('button', {
    type: 'button', 'aria-label': label, 'data-step': by, 'data-slug': track.slug, onclick: () => moveFrom(track, by),
  }, icon(name));
  return el('div', { class: 'controls' }, step(-1, 'Previous track', 'previous'), playButton(track), step(1, 'Next track', 'next'));
};

const moveFrom = (track, by) => {
  if (track.slug === player.track?.slug) return player.move(by);
  // Nothing has played yet, so start with the neighbour of the track on this page.
  const chosen = getNeighbour(track, by);
  if (!chosen) return undefined;
  goTo(chosen.slug);
  return player.play(chosen);
};

const timeline = (track) => {
  const elapsed = el('span', { class: 'elapsed' });
  const scrubber = createScrubber(track, state.waveforms[track.slug] ?? [100], player.seek);
  const update = (seconds) => {
    elapsed.textContent = clock(seconds);
    scrubber.update(seconds);
  };
  update(track.slug === player.track?.slug ? player.seconds : 0);
  scrubbers = [...scrubbers.filter(({ node }) => node.isConnected), { node: scrubber.node, slug: track.slug, update }];
  return [elapsed, scrubber.node, el('span', { class: 'total' }, clock(track.seconds))];
};

/* Home */

const showActivity = () => {
  $('#activity-title').textContent = `Active in ${activeWeeks(everything()).length} of ${WEEKS} weeks`;
  const streak = longestStreak(everything());
  const length = longClock(state.tracks.reduce((sum, { seconds }) => sum + seconds, 0));
  $('#summary').textContent = `${length} of music. Longest streak: ${streak.weeks} weeks, from week ${streak.from} to ${streak.to}.`;
};

const titleLink = (item) => el('a', { class: 'title', href: `#/${item.slug}` }, item.title,
  ...(item.favourite ? [icon('crown'), el('span', { class: 'unseen' }, ', one of my favourites')] : []));

const trackRow = (track) => el('li', { 'data-row': track.slug },
  el('button', {
    type: 'button', class: `pad play-toggle level-${lengthLevel(track.seconds)}`,
    'data-slug': track.slug, 'data-play': true, onclick: () => player.toggle(track),
  }, icon('play'), icon('pause')),
  el('span', { class: 'week' }, el('span', { class: 'unseen' }, 'Week '), String(track.week)),
  titleLink(track),
  el('span', { class: 'row-labels' }, track.labels.join(', ')),
  el('time', { datetime: track.postedAt }, formatDate(track.postedAt, { day: 'numeric', month: 'short' })),
  el('span', { class: 'length' }, clock(track.seconds)));

const liveRow = (set) => el('li', { 'data-row': set.slug },
  el('button', { type: 'button', class: 'pad play-toggle outlined', 'aria-label': `Watch ${set.title}`, onclick: () => watch(set) }, icon('play')),
  el('span', { class: 'week live' }, 'Live'),
  titleLink(set),
  el('span', { class: 'row-labels' }, set.labels.join(', ')),
  el('time', { datetime: set.date }, formatDate(set.date, { day: 'numeric', month: 'short' })),
  el('span', { class: 'length' }, clock(set.seconds)));

const describe = (list, { label, favourites }) => {
  if (favourites) return plural(list.length, 'favourite');
  const live = list.filter((item) => item.live).length;
  const tracks = list.length - live;
  const contents = [tracks && plural(tracks, 'track'), live && plural(live, 'live set')].filter(Boolean).join(' and ');
  return label && tracks ? `${contents} labelled ${label}` : contents;
};

const showTracks = () => {
  const { label, favourites, order } = state;
  const list = arrange(everything(), state);
  const playable = queue().length;
  $('#tracks-title').textContent = describe(list, state);
  $('#play-all').hidden = !playable;
  const what = favourites ? 'favourite' : [label, 'track'].filter(Boolean).join(' ');
  $('#play-all').replaceChildren(icon('play'), `Play ${label || favourites ? '' : 'all '}${plural(playable, what)}`);
  $('#track-list').replaceChildren(...list.map((item) => (item.live ? liveRow(item) : trackRow(item))));
  $$('[data-order]').forEach((button) => button.setAttribute('aria-pressed', button.dataset.order === order));

  const shared = sharedLabels(everything());
  // A one-off label can still be chosen from a track page, so show it while it is active.
  const filters = label && !shared.some((filter) => filter.label === label)
    ? [...shared, { label, count: list.length }] : shared;
  const favouriteCount = everything().filter(isIn({ favourites: true })).length;
  $('#filters').replaceChildren(...[
    { name: 'All', count: everything().length },
    ...(favouriteCount ? [{ name: 'Favourites', favourites: true, count: favouriteCount }] : []),
    ...filters.map((filter) => ({ name: filter.label, ...filter })),
  ].map((filter) => {
    const isChosen = (filter.label ?? null) === label && Boolean(filter.favourites) === favourites;
    return el('button', { type: 'button', class: 'label', 'aria-pressed': String(isChosen), onclick: () => choose(filter) },
      ...(filter.favourites ? [icon('crown')] : []), filter.name, el('span', {}, String(filter.count)));
  }));

  renderGrid($('#grid'), {
    tracks: state.tracks,
    live: state.live,
    isShown: isIn(state),
    now: new Date(),
    onPlay: player.toggle,
    onWatch: watch,
  });
  showPlaying();
};

// The filter as it is shown, or nothing while everything is.
const nameFilter = ({ label, favourites }) => {
  if (favourites) return [icon('crown'), 'Favourites'];
  return label ? [label] : null;
};

const setChosen = ({ label = null, favourites = false }) => Object.assign(state, { label, favourites });
const choose = (filter) => {
  setChosen(filter);
  showTracks();
  showPlayer();
  $('#filters [aria-pressed="true"]')?.focus({ preventScroll: true });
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
  $$('[data-step]').forEach((button) => {
    const by = Number(button.dataset.step);
    // Previous also goes back to the start of the track that is playing, so that one is always useful.
    button.disabled = !(by < 0 && button.dataset.slug === track?.slug) && !getNeighbour(button.dataset, by);
  });
  $$('[data-row]').forEach((row) => row.classList.toggle('current', row.dataset.row === track?.slug));
};

const showTime = () => {
  const { track, seconds } = player;
  if (!track) return;
  scrubbers.filter(({ slug }) => slug === track.slug).forEach(({ update }) => update(seconds));
  scrubbers.filter(({ slug }) => slug !== track.slug).forEach(({ update }) => update(0));
  stage?.update();
  graphs?.refresh();
};

// A link to a track's page. When that page is already open and only scrolled away, it goes back to the top.
const pageLink = (track, attributes, ...children) => el('a', {
  ...attributes,
  href: `#/${track.slug}`,
  onclick: (event) => {
    const isForAnotherTab = event.metaKey || event.ctrlKey || event.shiftKey;
    if (isForAnotherTab || openSlug() !== track.slug) return;
    event.preventDefault();
    window.scrollTo(0, 0);
  },
}, ...children);

const visualFor = () => ({
  player,
  rules: state.visuals,
  only: canEdit && new URLSearchParams(window.location.search).get('try'),
});

// The visual from the track's page, small, as a hint of what is there.
const previewLink = (track) => {
  preview ??= createScreen(visualFor());
  const link = pageLink(track, { class: 'preview', 'aria-label': `Open the page and visual for ${track.title}` }, preview.canvas);
  preview.show(track).catch((error) => {
    console.error(error);
    link.remove();
  });
  return link;
};

const showPlayer = () => {
  const { track, playing } = player;
  const bar = $('#player');
  const isElsewhere = Boolean(track) && track.slug !== deck?.track.slug;
  deck?.node.classList.toggle('elsewhere', isElsewhere);
  bar.hidden = !needsBar({ page: deck?.track.slug, now: track?.slug, isInView: deck?.isInView });
  document.body.classList.toggle('has-player', !bar.hidden);
  if (!track) return;
  if (bar.dataset.track !== track.slug) {
    showProblem(null);
    bar.dataset.track = track.slug;
    bar.replaceChildren(...[
      controls(track),
      previewLink(track),
      el('div', { class: 'now' }, pageLink(track, {}, track.title), el('span', {}, `Week ${track.week}`)),
      ...timeline(track),
      volumeControl(),
    ].filter(Boolean));
  }
  if ('mediaSession' in navigator) navigator.mediaSession.playbackState = playing ? 'playing' : 'paused';
};

/* Pages */

const openSlug = () => window.location.hash.replace(/^#\/?/, '');

// Swaps the page there and then, in time with the player. It takes the place of the page before in the browser's
// history, so that Back returns to the list and not to every track heard since.
const goTo = (slug) => {
  const { activeElement: used } = document;
  focusOn = used?.matches('.deck :focus-visible') ? used.dataset.step : null;
  window.history.replaceState(null, '', `#/${slug}`);
  showPage();
};

// Takes an open track page along when the music moves on. In full screen the stage does this itself.
const followMusic = () => {
  const [before, now] = [lastPlayed, player.track?.slug];
  lastPlayed = now;
  const isBusy = document.body.classList.contains('stage-filled') || $('#track-page .editor');
  if (isBusy || !leavesPageBehind({ page: openSlug(), before, now })) return;
  goTo(now);
};

const autoPlaySwitch = () => el('label', { class: 'auto-play' },
  el('input', { type: 'checkbox', role: 'switch', checked: autoPlay.on, onchange: ({ target }) => autoPlay.set(target.checked) }),
  'Auto play next track');

const openDeck = (track) => {
  const node = el('div', { class: 'deck', role: 'group', 'aria-label': 'Player' },
    controls(track), ...timeline(track), volumeControl());
  const sight = new IntersectionObserver(([{ intersectionRatio }]) => {
    opened.isInView = intersectionRatio >= 0.5;
    showPlayer();
  }, { threshold: 0.5 });
  sight.observe(node.querySelector('.pad'));
  const opened = { track, node, isInView: true, close: () => sight.disconnect() };
  return opened;
};
const closeDeck = () => {
  deck?.close();
  deck = null;
};

const openStage = (track) => {
  const opened = createStage(track, {
    ...visualFor(),
    onMovedOn: ({ slug }) => goTo(slug),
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

const openGraphs = (track) => {
  const opened = createGraphs(track, { tracks: state.tracks, sounds: state.sounds, references: state.references, player });
  // Like the visual, these are an extra.
  opened.ready.catch((error) => {
    console.error(error);
    opened.node.remove();
  });
  return opened;
};
const closeGraphs = () => {
  graphs?.remove();
  graphs?.node.remove();
  graphs = null;
};

// The place for the graphs on a track page, with two buttons that hide or show them. On a wide screen the graphs are a
// panel, and the button is in the line at the top of the page. Otherwise it is where the graphs are.
const createSide = (track) => {
  const buttons = [0, 1].map(() => el('button', { type: 'button', class: 'graphs-toggle', onclick: () => {
    showsGraphs.set(!showsGraphs.on);
    show();
  } }, icon('graphs'), el('span')));
  const node = el('div', { class: 'side' }, buttons[0]);
  const show = () => {
    closeGraphs();
    if (showsGraphs.on) {
      graphs = openGraphs(track);
      node.append(graphs.node);
    }
    buttons.forEach((button) => {
      button.setAttribute('aria-expanded', showsGraphs.on);
      button.lastChild.textContent = showsGraphs.on ? 'Hide graphs' : 'Show graphs';
    });
  };
  show();
  return { node, button: buttons[1] };
};

const showTrackPage = (item) => {
  closeStage();
  closeDeck();
  closeGraphs();
  video = item.live ? createVideo(item, { onStart: player.pause }) : null;
  stage = item.live ? null : openStage(item);
  deck = item.live ? null : openDeck(item);
  const side = !item.live && state.sounds[item.slug] ? createSide(item) : null;
  renderTrackPage($('#track-page'), {
    item,
    items: everything(),
    getPlace: () => ({ ...findPlace(everything(), item.slug, state), filter: nameFilter(state) }),
    media: video?.node ?? el('div', {}, stage.node, deck.node),
    settings: item.live ? [] : [side?.button, autoPlaySwitch()],
    side: side?.node,
    editing: state.editing,
    onChoose: (filter) => {
      setChosen(filter);
      homeScroll = null;
      window.location.hash = '#/';
    },
    onClear: () => {
      setChosen({});
      showPlaying(); // the player's own buttons can go further now
    },
    onSaved: (saved, next) => {
      const replace = (list) => list.map((other) => (other.slug === saved.slug ? saved : other));
      state.tracks = replace(state.tracks);
      state.live = replace(state.live);
      if (!everything().some(isIn(state))) setChosen({});
      // New labels can mean a new visual.
      stage?.show(saved).catch(() => {});
      if (saved.slug === player.track?.slug) preview?.show(saved).catch(() => {});
      showPlaying();
      state.editing = Boolean(next);
      if (next) window.location.hash = `#/${next.slug}`;
    },
  });
  state.editing = false;
  showPlaying();
  showPlayer();
  showTime();
};

const watch = (set) => {
  startVideo = true;
  window.location.hash = `#/${set.slug}`;
};

const showPage = () => {
  const slug = openSlug();
  const track = everything().find((other) => other.slug === slug);
  const wasHome = !$('#home').hidden;
  if (track && wasHome) homeScroll = window.scrollY;

  $('#home').hidden = Boolean(track);
  $('#track-page').hidden = !track;
  document.title = track ? `${track.title} by J_men` : 'J_men: Weekly Beats 2026';

  if (track) {
    showTrackPage(track);
    window.scrollTo(0, 0);
    // Someone using the keyboard to go through the tracks stays on the button they pressed.
    const stepped = focusOn && $(`.deck [data-step="${focusOn}"]:enabled`);
    (stepped || $('#track-page h1')).focus({ preventScroll: true });
    focusOn = null;
    if (startVideo) video?.start();
    startVideo = false;
    return;
  }
  $('#track-page').replaceChildren();
  closeStage();
  closeDeck();
  closeGraphs();
  showPlayer();
  video = null;
  if (!everything().some(isIn(state))) setChosen({});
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
  $('[data-live]').addEventListener('click', (event) => {
    event.preventDefault();
    choose({ label: labelOfAll(state.live) });
    $('#tracks').scrollIntoView();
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
    if (event.key !== ' ' || !player.track || event.target.closest('button, a, input, select, textarea')) return;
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
  const [tracks, live, waveforms, visuals, sounds, references] = await Promise.all(
    ['data/tracks.json', 'data/live.json', 'data/waveforms.json', 'data/visuals.json', 'data/sounds.json', 'data/references.json'].map(load),
  );
  Object.assign(state, { tracks, waveforms, visuals, sounds, references, live: live.map((set) => ({ ...set, live: true })) });
  setUp();
  showPage();
} catch (error) {
  console.error(error);
  showProblem('The tracks could not be loaded. Refresh the page to try again.');
}
