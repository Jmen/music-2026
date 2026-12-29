// Turns the saved sound of a track into something the graphs can follow: how loud each narrow band of pitches is, and how
// far four broad ones spread to the sides.

// Narrow bands, the same musical distance apart. Starting at 10 Hz gives 10 to 100, 100 to 1k and 1k to 10k equal room.
export const PITCHES = 80;
export const LOWEST = 10; // Hz
export const HIGHEST = 20000;
export const RANGE = 48; // decibels from the bottom of the graph to the top
export const WIDTHS = [
  { name: 'Bass', from: 30, to: 120 },
  { name: 'Low mids', from: 120, to: 500 },
  { name: 'Mids', from: 500, to: 4000 },
  { name: 'Highs', from: 4000, to: 16000 },
];
export const LOOKS_PER_SECOND = 20;
export const LOOK_SIZE = PITCHES + WIDTHS.length;

// Where a pitch sits along the graph, from 0 to 1, and back again.
export const placeOf = (pitch) => Math.log(pitch / LOWEST) / Math.log(HIGHEST / LOWEST);
export const pitchAt = (place) => LOWEST * (HIGHEST / LOWEST) ** place;

const REST = 0.5; // seconds either side, for people who have asked for less motion

export const readSound = (bytes) => {
  const looks = Math.max(1, Math.floor(bytes.length / LOOK_SIZE));
  const seconds = looks / LOOKS_PER_SECOND;
  // Every value at a moment, from 0 to 1: the narrow bands from low to high, then the widths.
  const at = (time) => {
    const position = Math.min(looks - 1, Math.max(0, time * LOOKS_PER_SECOND));
    const look = Math.floor(position);
    const next = Math.min(looks - 1, look + 1);
    const values = Float32Array.from({ length: LOOK_SIZE }, (_, index) => {
      const [now, then] = [bytes[look * LOOK_SIZE + index] ?? 0, bytes[next * LOOK_SIZE + index] ?? 0];
      return (now + (then - now) * (position - look)) / 255;
    });
    return { pitches: values.subarray(0, PITCHES), widths: values.subarray(PITCHES) };
  };
  const calmly = (time) => {
    const moments = [-1, -0.5, 0, 0.5, 1].map((offset) => at(time + offset * REST));
    const average = (kind) => moments[0][kind].map((_, index) => moments.reduce((sum, moment) => sum + moment[kind][index], 0) / moments.length);
    return { pitches: average('pitches'), widths: average('widths') };
  };
  return { looks, seconds, at, calmly, levelAt: (look, pitch) => bytes[look * LOOK_SIZE + pitch] / 255 };
};

// The middle and the usual spread of some values: 1 in 5 are below `low` and 1 in 5 above `high`.
const findSpread = (values) => {
  const sorted = values.toSorted((a, b) => a - b);
  const share = (part) => {
    const position = part * (sorted.length - 1);
    const below = Math.floor(position);
    return sorted[below] + ((sorted[below + 1] ?? sorted[below]) - sorted[below]) * (position - below);
  };
  return { low: share(0.2), middle: share(0.5), high: share(0.8) };
};

// What is usual across a set of tracks, for every part of their average sound.
export const findUsual = (tracks) => {
  const across = (kind) => tracks[0][kind].map((_, index) => findSpread(tracks.map((track) => track[kind][index])));
  return { loudness: findSpread(tracks.map(({ loudness }) => loudness)), pitches: across('pitches'), widths: across('widths') };
};

// Loudness as people write it, with a proper minus sign.
export const inLufs = (loudness) => loudness.toFixed(1).replace('-', '−');

// The frequencies a band covers, such as 30–120 Hz or 0.5–4 kHz.
export const inHertz = ({ from, to }) => (to < 1000 ? `${from}–${to} Hz` : `${from / 1000}–${to / 1000} kHz`);
