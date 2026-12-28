// The graphs of a track's sound on its page: a spectrogram of the whole track, its spectrum, and how wide it is. The last
// two show the average of the track beside the rest of the year, or beside one other track, and move while it plays.
import { createClock } from './clock.js';
import { el } from './dom.js';
import { createHeat } from './heat.js';
import { findUsual, inLufs, PITCHES, placeOf, readSound, WIDTHS } from './sound.js';

const PITCH_LINES = [[50, '50'], [100, '100'], [200, '200'], [500, '500'], [1000, '1k'], [2000, '2k'], [5000, '5k'], [10000, '10k Hz']];
// The most useful come first, because a small spectrogram only has room for some of them.
const SPECTROGRAM_LINES = [[100, '100 Hz'], [1000, '1k'], [10000, '10k'], [5000, '5k'], [500, '500'], [50, '50'], [200, '200'], [2000, '2k']];
const MARGIN = 50; // pixels beside a spectrogram, for its markers
const SMALL = 12; // pixels, for the words on a graph
const [FAINT, BRIGHT] = [0.22, 0.88]; // the levels a spectrogram goes from dark to light between
const lessMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

const readColours = () => {
  const style = getComputedStyle(document.documentElement);
  const names = { page: '--page', line: '--line', soft: '--soft', ink: '--ink', hot: '--hot', deep: '--level-1' };
  return Object.fromEntries(Object.entries(names).map(([name, property]) => [name, style.getPropertyValue(property).trim()]));
};
const toChannels = (hex) => [1, 3, 5].map((start) => parseInt(hex.slice(start, start + 2), 16));

// A canvas that keeps its drawing sharp, and is drawn again whenever its size changes.
const createCanvas = (label, draw) => {
  const canvas = el('canvas', { role: 'img', 'aria-label': label });
  const context = canvas.getContext('2d');
  const redraw = () => {
    const { clientWidth: width, clientHeight: height } = canvas;
    if (!width || !height) return;
    const scale = Math.min(window.devicePixelRatio || 1, 2);
    const [across, down] = [Math.round(width * scale), Math.round(height * scale)];
    if (canvas.width !== across || canvas.height !== down) Object.assign(canvas, { width: across, height: down });
    context.setTransform(scale, 0, 0, scale, 0, 0);
    context.clearRect(0, 0, width, height);
    context.font = `${SMALL}px ${getComputedStyle(canvas).fontFamily}`;
    draw(context, width, height);
  };
  return { canvas, redraw };
};

// The whole track as a picture, time across and pitch up, once for a given width.
const paint = (sound, across, heat) => {
  const picture = document.createElement('canvas');
  Object.assign(picture, { width: across, height: PITCHES });
  const context = picture.getContext('2d');
  const image = context.createImageData(across, PITCHES);
  for (let x = 0; x < across; x += 1) {
    const from = Math.floor((x / across) * sound.looks);
    const to = Math.max(from + 1, Math.floor(((x + 1) / across) * sound.looks));
    for (let pitch = 0; pitch < PITCHES; pitch += 1) {
      let sum = 0;
      for (let look = from; look < to; look += 1) sum += sound.levelAt(look, pitch);
      const level = (sum / (to - from) - FAINT) / (BRIGHT - FAINT);
      const place = ((PITCHES - 1 - pitch) * across + x) * 4;
      image.data.set([...heat(level), 255], place);
    }
  }
  context.putImageData(image, 0, 0);
  return picture;
};

export const createGraphs = (track, { tracks, sounds, player }) => {
  const colours = readColours();
  const heat = createHeat(toChannels(colours.page));
  const clock = createClock(player);
  const own = sounds[track.slug];
  const others = tracks.filter(({ slug }) => slug !== track.slug && sounds[slug]);
  const usual = findUsual(others.map(({ slug }) => sounds[slug]));

  let sound = null;
  let picture = null;
  let compared = null; // another track's average, or nothing for the rest of the year
  let onScreen = true;
  let waiting = 0;

  const isLoaded = () => player.track?.slug === track.slug;
  const now = () => (sound && isLoaded() ? sound[lessMotion.matches ? 'calmly' : 'at'](clock()) : null);

  const spectrogram = createCanvas(`Spectrogram of ${track.title}: time across, pitch up, from dark where it is quiet through red to yellow where it is loud`, (context, width, height) => {
    if (!sound) return;
    const across = Math.min(sound.looks, spectrogram.canvas.width);
    if (picture?.width !== across) picture = paint(sound, across, heat);
    const room = width - MARGIN;
    context.save();
    context.beginPath();
    context.roundRect(0, 0, room, height, 5);
    context.clip();
    context.imageSmoothingQuality = 'high';
    context.drawImage(picture, 0, 0, room, height);
    if (isLoaded()) {
      const at = (clock() / track.seconds) * room;
      context.fillStyle = colours.page; // an edge, so that the line shows on any colour
      context.fillRect(at - 3, 0, 6, height);
      context.fillStyle = colours.ink;
      context.fillRect(at - 1, 0, 2, height);
    }
    context.restore();
    context.textBaseline = 'middle';
    const taken = [];
    SPECTROGRAM_LINES.forEach(([pitch, name]) => {
      const y = height * (1 - placeOf(pitch));
      if (taken.some((other) => Math.abs(other - y) < SMALL * 1.6)) return;
      taken.push(y);
      context.fillStyle = colours.soft;
      context.fillRect(room + 3, y - 0.5, 5, 1);
      context.fillText(name, room + 12, Math.min(height - SMALL / 2, Math.max(SMALL / 2, y + 1)));
    });
  });
  spectrogram.canvas.addEventListener('click', ({ offsetX }) => {
    const share = offsetX / (spectrogram.canvas.clientWidth - MARGIN);
    if (share <= 1) player.seek(track, share * track.seconds);
  });

  const spectrum = createCanvas(`Average spectrum of ${track.title}, compared with the rest of the year or another track`, (context, width, height) => {
    const floor = height - SMALL - 10;
    const x = (index) => ((index + 0.5) / PITCHES) * width;
    const y = (level) => floor * (1 - level);
    const trace = (levels) => levels.forEach((level, index) => context.lineTo(x(index), y(level)));
    const line = (levels, colour) => {
      context.beginPath();
      trace(levels);
      Object.assign(context, { strokeStyle: colour, lineWidth: 2, lineJoin: 'round' });
      context.stroke();
    };
    const fill = (colour, opacity, ...edges) => {
      context.beginPath();
      edges.forEach((edge) => edge());
      Object.assign(context, { fillStyle: colour, globalAlpha: opacity });
      context.fill();
      context.globalAlpha = 1;
    };

    context.textBaseline = 'alphabetic';
    PITCH_LINES.forEach(([pitch, name]) => {
      const at = placeOf(pitch) * width;
      context.fillStyle = colours.line;
      context.fillRect(at, 0, 1, floor);
      const words = context.measureText(name).width;
      context.fillStyle = colours.soft;
      if (width > 340 || ['100', '1k', '10k Hz'].includes(name)) context.fillText(name, Math.min(width - words, at - words / 2), height - 2);
    });
    const live = now();
    if (live) {
      fill(colours.deep, 0.45, () => {
        context.moveTo(x(0), floor);
        trace([...live.pitches]);
        context.lineTo(x(PITCHES - 1), floor);
      });
    }
    if (compared) line(compared.pitches, colours.ink);
    else {
      fill(colours.soft, 0.3, () => {
        trace(usual.pitches.map(({ high }) => high));
        usual.pitches.toReversed().forEach(({ low }, index) => context.lineTo(x(PITCHES - 1 - index), y(low)));
      });
    }
    line(own.pitches, colours.hot);
  });

  const width = createCanvas(`Stereo width of ${track.title} in four bands, compared with the rest of the year or another track`, (context, across, height) => {
    const foot = SMALL + 10;
    const names = 68;
    const room = across - names;
    const centre = names + room / 2;
    const step = (height - foot) / WIDTHS.length;
    const live = now();
    const bar = (value, y, thick, colour, opacity = 1) => {
      const reach = Math.max(1.5, (value * room) / 2);
      Object.assign(context, { fillStyle: colour, globalAlpha: opacity });
      context.beginPath();
      context.roundRect(centre - reach, y - thick / 2, reach * 2, thick, 3);
      context.fill();
      context.globalAlpha = 1;
    };
    const ticks = (value, y, colour) => [-1, 1].forEach((side) => {
      context.fillStyle = colour;
      context.fillRect(centre + (side * value * room) / 2 - 1, y - 11, 2, 22);
    });
    WIDTHS.forEach(({ name }, index) => {
      const y = step * (WIDTHS.length - 1 - index + 0.5); // bass at the bottom
      context.textBaseline = 'middle';
      context.fillStyle = colours.soft;
      context.fillText(name, 0, y);
      bar(1, y, 14, colours.line, 0.6);
      if (live) bar(live.widths[index], y, 14, colours.deep, 0.6);
      if (compared) ticks(compared.widths[index], y, colours.ink);
      else {
        const { low, high } = usual.widths[index];
        [-1, 1].forEach((side) => {
          const [from, to] = [low, high].map((value) => centre + (side * value * room) / 2);
          Object.assign(context, { fillStyle: colours.soft, globalAlpha: 0.45 });
          context.fillRect(Math.min(from, to), y - 7, Math.max(2, Math.abs(to - from)), 14);
          context.globalAlpha = 1;
        });
      }
      ticks(own.widths[index], y, colours.hot);
    });
    context.textBaseline = 'alphabetic';
    context.fillStyle = colours.soft;
    const write = (words, at, share) => context.fillText(words, at - context.measureText(words).width * share, height - 2);
    write('wide', names, 0);
    write('mono', centre, 0.5);
    write('wide', across, 1);
  });

  const graphs = [spectrogram, spectrum, width];
  const run = () => {
    waiting = 0;
    if (!node.isConnected) return;
    graphs.forEach(({ redraw }) => redraw());
    if (player.playing && isLoaded() && onScreen) waiting = requestAnimationFrame(run);
  };
  const refresh = () => {
    if (!waiting) waiting = requestAnimationFrame(run);
  };

  const key = el('span', { class: 'key-other' });
  const otherLoudness = el('span', { class: 'other' });
  const choose = el('select', {
    onchange: () => {
      compared = sounds[choose.value] ?? null;
      showKey();
      refresh();
    },
  },
  el('option', { value: '' }, 'the rest of the year'),
  others.map(({ slug, title, week }) => el('option', { value: slug }, `Week ${week}: ${title}`)));
  const showKey = () => {
    key.classList.toggle('one-track', Boolean(compared));
    const other = compared ? tracks.find(({ slug }) => slug === choose.value).title : 'Most of the year';
    key.textContent = other;
    otherLoudness.textContent = `${other}: ${compared ? inLufs(compared.loudness)
      : `${inLufs(usual.loudness.low)} to ${inLufs(usual.loudness.high)}`}`;
  };
  showKey();

  const figure = (title, { canvas }, name) => el('figure', { class: name }, el('figcaption', {}, title), canvas);
  const node = el('section', { class: 'graphs', 'aria-label': 'Sound' },
    figure('Spectrogram', spectrogram, 'spectrogram'),
    el('div', { class: 'bar' },
      el('p', { class: 'key' }, el('span', { class: 'key-own' }, track.title), key, el('span', { class: 'key-now' }, 'Right now')),
      el('label', {}, 'Compare with ', choose)),
    el('p', { class: 'loudness' }, el('b', {}, 'Loudness'), el('span', { class: 'own' }, `${inLufs(own.loudness)} LUFS`), otherLoudness),
    el('div', { class: 'pair' }, figure('Spectrum', spectrum), figure('Stereo width', width)));

  const sizes = new ResizeObserver(refresh);
  graphs.forEach(({ canvas }) => sizes.observe(canvas));
  const sight = new IntersectionObserver(([entry]) => {
    onScreen = entry.isIntersecting;
    refresh();
  });
  sight.observe(node);

  const load = async () => {
    const response = await fetch(`data/sound/${track.slug}.bin`);
    if (!response.ok) throw new Error(`The sound of ${track.title} answered ${response.status}`);
    sound = readSound(new Uint8Array(await response.arrayBuffer()));
    refresh();
  };

  return {
    node,
    refresh,
    ready: load(),
    remove() {
      cancelAnimationFrame(waiting);
      sizes.disconnect();
      sight.disconnect();
    },
  };
};
