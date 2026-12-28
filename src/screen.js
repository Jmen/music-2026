// Draws the visual that suits a track on a canvas, in time with the player.
import { el } from './dom.js';
import { calm, readMovement } from './movement.js';
import { readNotes } from './notes.js';
import { chooseVisual, FOLLOWS_NOTES, VISUALS } from './visuals/index.js';

const MOST_PIXELS = 2200000; // enough for a sharp picture without tiring a phone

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

// `only` names a visual to use for every track, whatever its labels.
export const createScreen = ({ player, rules, only }) => {
  const canvas = el('canvas', { 'aria-hidden': 'true' });
  const context = canvas.getContext('2d');
  const colours = readColours();
  const clock = createClock(player);

  let shown = {};
  let onScreen = true;
  let waiting = 0;

  const isPlaying = () => player.playing && player.track.slug === shown.track?.slug;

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
    if (!canvas.isConnected) return;
    draw();
    if (isPlaying() && onScreen) waiting = requestAnimationFrame(run);
  };
  // Called whenever something starts, stops, skips or changes track.
  const refresh = () => {
    if (!waiting) waiting = requestAnimationFrame(run);
  };

  // Gives the name of the visual, or null if another track was asked for before this one was ready.
  const show = async (track) => {
    shown = { track };
    const visual = VISUALS[only] ? only : chooseVisual(track.labels, rules);
    const song = await getSong(track.slug, visual);
    if (shown.track !== track) return null;
    shown = { track, song, calmer: calm(song), highlight: findHighlight(song), draw: VISUALS[visual]() };
    refresh();
    return visual;
  };

  const fit = () => {
    const { clientWidth, clientHeight } = canvas;
    const scale = Math.min(window.devicePixelRatio || 1, 2, Math.sqrt(MOST_PIXELS / (clientWidth * clientHeight || 1)));
    canvas.width = Math.round(clientWidth * scale);
    canvas.height = Math.round(clientHeight * scale);
    draw();
  };

  const sizes = new ResizeObserver(fit);
  sizes.observe(canvas);
  const sight = new IntersectionObserver(([entry]) => {
    onScreen = entry.isIntersecting;
    refresh();
  });
  sight.observe(canvas);
  lessMotion.addEventListener('change', refresh);

  return {
    canvas,
    show,
    refresh,
    get track() { return shown.track; },
    remove() {
      cancelAnimationFrame(waiting);
      sizes.disconnect();
      sight.disconnect();
      lessMotion.removeEventListener('change', refresh);
    },
  };
};
