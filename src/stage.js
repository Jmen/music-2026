// The screen on a track page: draws the visual that suits the track, in time with the player.
import { el, icon } from './dom.js';
import { calm, readMovement } from './movement.js';
import { readNotes } from './notes.js';
import { chooseVisual, FOLLOWS_NOTES, VISUALS } from './visuals/index.js';

const MOST_PIXELS = 2200000; // enough for a sharp picture without tiring a phone
const CONTROLS_STAY = 2500; // milliseconds

const lessMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

const load = async (path) => {
  const response = await fetch(path);
  if (!response.ok) throw new Error(`${path} answered ${response.status}`);
  return new Uint8Array(await response.arrayBuffer());
};
const loaded = new Map();
const getOnce = (path, read) => {
  if (!loaded.has(path)) {
    loaded.set(path, load(path).then(read).catch((error) => {
      loaded.delete(path);
      throw error;
    }));
  }
  return loaded.get(path);
};
const getSong = async (slug, visual) => {
  const song = await getOnce(`data/movement/${slug}.bin`, readMovement);
  if (!FOLLOWS_NOTES.has(visual)) return song;
  // These visuals still work without the notes, only less closely.
  const notes = await getOnce(`data/notes/${slug}.bin`, readNotes).catch(console.error);
  return { ...song, notes };
};

const readColours = () => {
  const style = getComputedStyle(document.documentElement);
  const names = { page: '--page', panel: '--panel', pad: '--pad', ink: '--ink', hot: '--hot', deep: '--level-1', bright: '--level-4' };
  return Object.fromEntries(Object.entries(names).map(([name, property]) => [name, style.getPropertyValue(property).trim()]));
};

// A still for a track that has not been played yet: its fullest moment, just after a drum.
const findHighlight = (song) => {
  let best = { time: 0, energy: -1 };
  for (let time = 0; time < song.seconds; time += 1) {
    const { energy } = song.at(time);
    if (energy > best.energy) best = { time, energy };
  }
  return (song.hits(best.time, best.time + 2)[0]?.time ?? best.time) + 0.04;
};

// Players only report their position now and then, so this fills in the moments between.
const createClock = (player) => {
  let reported = 0;
  let at = 0;
  return () => {
    const { seconds, playing } = player;
    if (seconds !== reported || !playing) {
      reported = seconds;
      at = performance.now();
    }
    return reported + Math.min(0.3, (performance.now() - at) / 1000);
  };
};

// `track` is the one the page is about. In full screen the stage follows the playlist instead.
// `only` names a visual to use for every track, whatever its labels.
export const createStage = (track, { player, rules, only, onMovedOn }) => {
  const canvas = el('canvas', { 'aria-hidden': 'true', onclick: () => player.toggle(shown.track) });
  const caption = el('p', { class: 'stage-title' });
  const sizeButton = el('button', { type: 'button', onclick: () => (node.classList.contains('filled') ? leave() : fill()) });
  const node = el('div', { class: 'stage', tabindex: '-1' }, canvas, caption, sizeButton);
  const context = canvas.getContext('2d');
  const colours = readColours();
  const clock = createClock(player);

  let shown = { track };
  let onScreen = true;
  let waiting = 0;
  let awake = null;
  let hideControls = 0;

  const isPlaying = () => player.playing && player.track.slug === shown.track.slug;

  const draw = () => {
    if (!shown.song || !canvas.width) return;
    const scale = canvas.width / canvas.clientWidth;
    context.setTransform(scale, 0, 0, scale, 0, 0);
    shown.draw(context, {
      width: canvas.clientWidth,
      height: canvas.clientHeight,
      song: lessMotion.matches ? shown.calmer : shown.song,
      time: player.track?.slug === shown.track.slug ? clock() : shown.highlight,
      week: shown.track.week,
      colours,
    });
  };

  const run = () => {
    waiting = 0;
    if (!node.isConnected) return;
    draw();
    if (isPlaying() && onScreen) waiting = requestAnimationFrame(run);
  };
  const refresh = () => {
    if (!waiting) waiting = requestAnimationFrame(run);
  };

  const show = async (next) => {
    shown = { track: next };
    caption.replaceChildren(next.title, el('span', {}, `Week ${next.week}`));
    const visual = VISUALS[only] ? only : chooseVisual(next.labels, rules);
    const song = await getSong(next.slug, visual);
    if (shown.track !== next) return;
    node.dataset.visual = visual;
    shown = { track: next, song, calmer: calm(song), highlight: findHighlight(song), draw: VISUALS[visual]() };
    node.classList.add('ready');
    refresh();
  };

  const fit = () => {
    const { clientWidth, clientHeight } = canvas;
    const scale = Math.min(window.devicePixelRatio || 1, 2, Math.sqrt(MOST_PIXELS / (clientWidth * clientHeight || 1)));
    canvas.width = Math.round(clientWidth * scale);
    canvas.height = Math.round(clientHeight * scale);
    draw();
  };

  /* Full screen */

  const showSize = (filled) => {
    node.classList.toggle('filled', filled);
    document.body.classList.toggle('stage-filled', filled);
    sizeButton.replaceChildren(icon(filled ? 'shrink' : 'expand'));
    sizeButton.setAttribute('aria-label', filled ? 'Leave full screen' : 'Full screen');
  };
  const wake = () => {
    node.classList.remove('idle');
    clearTimeout(hideControls);
    if (node.classList.contains('filled')) hideControls = setTimeout(() => node.classList.add('idle'), CONTROLS_STAY);
  };
  const fill = () => {
    showSize(true);
    wake();
    node.focus({ preventScroll: true }); // so that the space bar plays and pauses, rather than pressing the button again
    // iPhones only allow videos in full screen, so there the stage just covers the page.
    node.requestFullscreen?.().catch(() => {});
    navigator.wakeLock?.request('screen').then((lock) => {
      if (node.classList.contains('filled')) awake = lock;
      else lock.release();
    }).catch(() => {});
  };
  const leave = () => {
    if (!node.classList.contains('filled')) return;
    showSize(false);
    wake();
    sizeButton.focus({ preventScroll: true });
    awake?.release().catch(() => {});
    awake = null;
    if (document.fullscreenElement === node) document.exitFullscreen().catch(() => {});
    if (shown.track.slug !== track.slug) onMovedOn(shown.track);
  };

  const onFullscreenChange = () => { if (document.fullscreenElement !== node) leave(); };
  const onKey = (event) => { if (event.key === 'Escape') leave(); };
  node.addEventListener('pointermove', wake);
  node.addEventListener('pointerdown', wake);
  node.addEventListener('focusin', wake);
  node.addEventListener('fullscreenchange', onFullscreenChange);
  document.addEventListener('keydown', onKey);

  const sizes = new ResizeObserver(fit);
  sizes.observe(canvas);
  const sight = new IntersectionObserver(([entry]) => {
    onScreen = entry.isIntersecting;
    refresh();
  });
  sight.observe(node);
  lessMotion.addEventListener('change', refresh);

  showSize(false);
  const ready = show(track);

  return {
    node,
    ready,
    show,
    // Called whenever something starts, stops, skips or changes track.
    update() {
      const movedOn = player.track && player.track.slug !== shown.track.slug;
      if (movedOn && node.classList.contains('filled')) show(player.track).catch(leave);
      else refresh();
    },
    remove() {
      cancelAnimationFrame(waiting);
      clearTimeout(hideControls);
      awake?.release().catch(() => {});
      document.body.classList.remove('stage-filled');
      sizes.disconnect();
      sight.disconnect();
      lessMotion.removeEventListener('change', refresh);
      document.removeEventListener('keydown', onKey);
    },
  };
};
