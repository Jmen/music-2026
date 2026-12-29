// The graphs of a track's sound on its page: a spectrogram of the whole track, its spectrum, and how wide it is. The last
// two show the average of the track beside the rest of the year, or beside a reference by someone else, and move while
// it plays. A reference has its own spectrogram.
import { createClock } from './clock.js';
import { el } from './dom.js';
import { createHeat } from './heat.js';
import { findUsual, inHertz, inLufs, PITCHES, placeOf, readSound, WIDTHS } from './sound.js';

// The main markers come first, because a small graph only has room for some of them.
const PITCH_NAMES = [[100, '100'], [1000, '1k'], [10000, '10k'], [20000, '20k'], [20, '20'], [50, '50'], [200, '200'], [500, '500'], [2000, '2k'], [5000, '5k']];
const MAIN_LINES = [100, 1000, 10000];
const FINE_LINES = [10, 100, 1000, 10000].flatMap((start) => [2, 3, 4, 5, 6, 7, 8, 9].map((times) => start * times)).filter((pitch) => pitch < 20000);
// The most useful come first, because a small spectrogram only has room for some of them.
const SPECTROGRAM_LINES = [[100, '100'], [1000, '1k'], [10000, '10k'], [5000, '5k'], [500, '500'], [50, '50'], [200, '200'], [2000, '2k']];
const SPECTROGRAM_BOTTOM = Math.floor(placeOf(20) * PITCHES); // music has next to nothing below 20 Hz, so it starts there
const MARGIN = 36; // pixels to the left of a spectrogram, for its markers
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
  const down = PITCHES - SPECTROGRAM_BOTTOM;
  Object.assign(picture, { width: across, height: down });
  const context = picture.getContext('2d');
  const image = context.createImageData(across, down);
  for (let x = 0; x < across; x += 1) {
    const from = Math.floor((x / across) * sound.looks);
    const to = Math.max(from + 1, Math.floor(((x + 1) / across) * sound.looks));
    for (let pitch = SPECTROGRAM_BOTTOM; pitch < PITCHES; pitch += 1) {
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

export const createGraphs = (track, { tracks, sounds, references, player }) => {
  const colours = readColours();
  const heat = createHeat(toChannels(colours.page));
  const clock = createClock(player);
  const own = sounds[track.slug];
  const others = tracks.filter(({ slug }) => slug !== track.slug && sounds[slug]);
  const usual = findUsual(others.map(({ slug }) => sounds[slug]));

  let sound = null;
  let compared = null; // a reference, or nothing for the rest of the year
  let onScreen = true;
  let waiting = 0;

  const isLoaded = () => player.track?.slug === track.slug;
  const now = () => (sound && isLoaded() ? sound[lessMotion.matches ? 'calmly' : 'at'](clock()) : null);

  // `getSound` gives nothing until it has loaded. `getPlace` gives how far through it is playing, from 0 to 1, if it is.
  const createSpectrogram = (label, getSound, getPlace = () => null) => {
    let painted = {};
    const graph = createCanvas(label, (context, width, height) => {
      const shown = getSound();
      if (!shown) return;
      const across = Math.min(shown.looks, graph.canvas.width);
      if (painted.sound !== shown || painted.across !== across) painted = { sound: shown, across, picture: paint(shown, across, heat) };
      const room = width - MARGIN;
      context.save();
      context.beginPath();
      context.roundRect(MARGIN, 0, room, height, 5);
      context.clip();
      context.imageSmoothingQuality = 'high';
      context.drawImage(painted.picture, MARGIN, 0, room, height);
      const place = getPlace();
      if (place !== null) {
        const at = MARGIN + place * room;
        context.fillStyle = colours.page; // an edge, so that the line shows on any colour
        context.fillRect(at - 3, 0, 6, height);
        context.fillStyle = colours.ink;
        context.fillRect(at - 1, 0, 2, height);
      }
      context.restore();
      context.textBaseline = 'middle';
      const taken = [];
      SPECTROGRAM_LINES.forEach(([pitch, name]) => {
        const y = height * (1 - (placeOf(pitch) * PITCHES - SPECTROGRAM_BOTTOM) / (PITCHES - SPECTROGRAM_BOTTOM));
        if (taken.some((other) => Math.abs(other - y) < SMALL * 1.1)) return;
        taken.push(y);
        context.fillStyle = colours.soft;
        context.fillRect(MARGIN - 8, y - 0.5, 5, 1);
        context.fillText(name, MARGIN - 12 - context.measureText(name).width, Math.min(height - SMALL / 2, Math.max(SMALL / 2, y + 1)));
      });
    });
    return graph;
  };
  const describe = (title) => `Spectrogram of ${title}: time across, pitch up, from dark where it is quiet through red to yellow where it is loud`;
  const spectrogram = createSpectrogram(describe(track.title), () => sound, () => (isLoaded() ? clock() / track.seconds : null));
  spectrogram.canvas.addEventListener('click', ({ offsetX }) => {
    const share = (offsetX - MARGIN) / (spectrogram.canvas.clientWidth - MARGIN);
    if (share >= 0 && share <= 1) player.seek(track, share * track.seconds);
  });

  const spectrum = createCanvas(`Average spectrum of ${track.title}, compared with the rest of the year or a reference`, (context, width, height) => {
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

    const mark = (pitch, opacity) => {
      Object.assign(context, { fillStyle: colours.soft, globalAlpha: opacity });
      context.fillRect(Math.round(placeOf(pitch) * width), 0, 1, floor);
      context.globalAlpha = 1;
    };
    FINE_LINES.forEach((pitch) => mark(pitch, 0.13));
    MAIN_LINES.forEach((pitch) => mark(pitch, 0.45));
    context.textBaseline = 'alphabetic';
    context.fillStyle = colours.soft;
    const taken = [];
    PITCH_NAMES.forEach(([pitch, name]) => {
      const words = context.measureText(name).width;
      const from = Math.min(width - words, placeOf(pitch) * width - words / 2);
      if (taken.some(([start, end]) => from < end + 8 && from + words > start - 8)) return;
      taken.push([from, from + words]);
      context.fillText(name, from, height - 2);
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

  const width = createCanvas(`Stereo width of ${track.title} in four bands, compared with the rest of the year or a reference`, (context, across, height) => {
    const foot = SMALL + 10;
    const step = (height - foot) / WIDTHS.length;
    // Each band's frequencies go under its name if there is room, or else beside it.
    const isTall = step >= SMALL * 2.5;
    const widest = (words) => Math.max(...words.map((word) => context.measureText(word).width));
    const beside = widest(WIDTHS.map(({ name }) => name)) + 10;
    const names = isTall ? widest(WIDTHS.map(inHertz)) + 14 : beside + widest(WIDTHS.map(inHertz)) + 14;
    const room = across - names;
    const centre = names + room / 2;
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
    WIDTHS.forEach((band, index) => {
      const y = step * (WIDTHS.length - 1 - index + 0.5); // bass at the bottom
      context.textBaseline = 'middle';
      context.fillStyle = colours.ink;
      context.fillText(band.name, 0, isTall ? y - SMALL * 0.6 : y);
      context.fillStyle = colours.soft;
      context.fillText(inHertz(band), isTall ? 0 : beside, isTall ? y + SMALL * 0.6 : y);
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
    write('100%', names, 0);
    write('mono', centre, 0.5);
    write('100%', across, 1);
    const hasRoom = room / 4 > widest(['100%']) + widest(['50%']) / 2 + 8;
    if (hasRoom) [-1, 1].forEach((side) => write('50%', centre + (side * room) / 4, 0.5));
  });

  // The same for a reference, which is only fetched when it is chosen.
  let otherSound = null;
  const otherSpectrogram = createSpectrogram('', () => otherSound);

  const graphs = [spectrogram, otherSpectrogram, spectrum, width];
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
  const loadSound = async (title, file) => {
    const response = await fetch(file);
    if (!response.ok) throw new Error(`The sound of ${title} answered ${response.status}`);
    return readSound(new Uint8Array(await response.arrayBuffer()));
  };
  const showOther = async (reference) => {
    otherSound = null;
    otherFigure.hidden = !reference;
    node.classList.toggle('comparing', Boolean(reference));
    if (!reference) return;
    otherFigure.firstChild.textContent = reference.title;
    otherSpectrogram.canvas.setAttribute('aria-label', describe(reference.title));
    const loaded = await loadSound(reference.title, `data/references/${reference.slug}.bin`);
    if (compared !== reference) return; // another was chosen in the meantime
    otherSound = loaded;
    refresh();
  };
  const choose = el('select', {
    onchange: () => {
      const reference = references.find(({ slug }) => slug === choose.value) ?? null;
      compared = reference;
      showKey();
      // The other graphs still compare without it.
      showOther(reference).catch((error) => {
        console.error(error);
        if (compared === reference) showOther(null);
      });
      refresh();
    },
  },
  el('option', { value: '' }, 'the rest of the year'),
  references.map(({ slug, artist, title }) => el('option', { value: slug }, `${artist}: ${title}`)));
  const showKey = () => {
    key.classList.toggle('one-track', Boolean(compared));
    const other = compared?.title ?? 'Most of the year';
    key.textContent = other;
    otherLoudness.textContent = `${other}: ${compared ? inLufs(compared.loudness)
      : `${inLufs(usual.loudness.low)} to ${inLufs(usual.loudness.high)}`}`;
  };
  showKey();

  const figure = (title, { canvas }, name) => el('figure', { class: name }, el('figcaption', {}, title), canvas);
  const otherFigure = figure('', otherSpectrogram, 'spectrogram other');
  otherFigure.hidden = true;
  const node = el('section', { class: 'graphs', 'aria-label': 'Sound' },
    figure('Spectrogram', spectrogram, 'spectrogram'),
    el('div', { class: 'bar' },
      el('p', { class: 'key' }, el('span', { class: 'key-own' }, track.title), key, el('span', { class: 'key-now' }, 'Right now')),
      el('label', {}, 'Compare with ', choose)),
    otherFigure,
    el('p', { class: 'loudness' }, el('b', {}, 'Loudness'), el('span', { class: 'own' }, `${inLufs(own.loudness)} LUFS`), otherLoudness),
    el('div', { class: 'pair' }, figure('Spectrum', spectrum), figure(['Stereo width', el('span', {}, 'sides as % of mid')], width)));

  const sizes = new ResizeObserver(refresh);
  graphs.forEach(({ canvas }) => sizes.observe(canvas));
  const sight = new IntersectionObserver(([entry]) => {
    onScreen = entry.isIntersecting;
    refresh();
  });
  sight.observe(node);

  const load = async () => {
    sound = await loadSound(track.title, `data/sound/${track.slug}.bin`);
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
