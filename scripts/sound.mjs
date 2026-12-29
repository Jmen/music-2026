// Measures the sound of a track for the graphs on its page: 20 times a second, how loud each narrow band of pitches is and
// how far the sound spreads to the sides. Saved as one byte each. Also gives the average of the fullest parts, which is
// what makes one track comparable with another.
import { mkdir, writeFile } from 'node:fs/promises';
import { LOOK_SIZE, LOOKS_PER_SECOND, PITCHES, pitchAt, RANGE, WIDTHS } from '../src/sound.js';
import { decode, measureLoudness } from './audio.mjs';
import { createFourier } from './fourier.mjs';

// Bass needs a long look to tell its pitches apart, and hi-hats a short one to catch them, so the sound is read twice.
export const LOW_RATE = 6000;
export const FINE_RATE = 44100;
// `detail` is how many places between its natural steps a look is worked out at, so that sub bass is a curve and not a staircase.
const LOW = { rate: LOW_RATE, window: 1024, detail: 4 };
const FINE = { rate: FINE_RATE, window: 2048, detail: 1 };
const CROSSING = 500; // Hz
const FULLEST = 0.3; // the share of a track that its average is taken from
const SILENCE = 1e-7;
const TOO_QUIET = 10 ** (-RANGE / 10); // a part of the sound that is off the bottom of the graph has no width worth showing
const STEADY = 4; // looks either side that a width is taken over, because it means little for a single moment

const createEar = ({ rate, window, detail }) => {
  const size = window * detail;
  const fade = Float64Array.from({ length: window }, (_, index) => 0.5 - 0.5 * Math.cos((2 * Math.PI * index) / window));
  const scale = 2 / (size * fade.reduce((sum, value) => sum + value ** 2, 0));
  const transform = createFourier(size);
  const [real, imaginary] = [new Float64Array(size), new Float64Array(size)];
  const [middle, sides] = [new Float64Array(size / 2), new Float64Array(size / 2)];
  const step = rate / size;

  // How much power lies between two pitches. Narrow bands take their share of the steps they fall between.
  const between = (power, from, to) => {
    let sum = 0;
    for (let index = Math.floor(from / step + 0.5); index <= Math.floor(to / step + 0.5); index += 1) {
      sum += (power[index] ?? 0) * Math.max(0, Math.min(to / step, index + 0.5) - Math.max(from / step, index - 0.5));
    }
    return sum;
  };

  return (samples, time) => {
    const start = Math.round(time * rate) - window / 2;
    real.fill(0);
    imaginary.fill(0);
    for (let index = 0; index < window; index += 1) {
      real[index] = ((samples[(start + index) * 2] ?? 0) / 32768) * fade[index];
      imaginary[index] = ((samples[(start + index) * 2 + 1] ?? 0) / 32768) * fade[index];
    }
    transform(real, imaginary);
    // Left and right went through together as one. This takes them apart again, into what they share and how they differ.
    for (let index = 1; index < size / 2; index += 1) {
      const back = size - index;
      const [leftX, leftY] = [(real[index] + real[back]) / 2, (imaginary[index] - imaginary[back]) / 2];
      const [rightX, rightY] = [(imaginary[index] + imaginary[back]) / 2, (real[back] - real[index]) / 2];
      middle[index] = (((leftX + rightX) / 2) ** 2 + ((leftY + rightY) / 2) ** 2) * scale;
      sides[index] = (((leftX - rightX) / 2) ** 2 + ((leftY - rightY) / 2) ** 2) * scale;
    }
    return (from, to) => [between(middle, from, to), between(sides, from, to)];
  };
};
const [listenLow, listenFine] = [createEar(LOW), createEar(FINE)];
const edges = Array.from({ length: PITCHES + 1 }, (_, index) => pitchAt(index / PITCHES));

export const measureSound = (low, fine) => {
  const looks = Math.ceil((fine.length / 2 / FINE_RATE) * LOOKS_PER_SECOND);
  const power = Array.from({ length: looks }, (_, look) => {
    const time = look / LOOKS_PER_SECOND;
    const [heardLow, heardFine] = [listenLow(low, time), listenFine(fine, time)];
    const hear = (from, to) => {
      const parts = [heardLow(Math.min(from, CROSSING), Math.min(to, CROSSING)), heardFine(Math.max(from, CROSSING), Math.max(to, CROSSING))];
      return [parts[0][0] + parts[1][0], parts[0][1] + parts[1][1]];
    };
    const pitches = Array.from({ length: PITCHES }, (__, index) => hear(edges[index], edges[index + 1]).reduce((a, b) => a + b));
    return { pitches, widths: WIDTHS.map(({ from, to }) => hear(from, to)), all: pitches.reduce((a, b) => a + b, 0) };
  });

  const fullest = power.toSorted((a, b) => b.all - a.all).slice(0, Math.max(1, Math.round(looks * FULLEST)));
  const whole = fullest.reduce((sum, { all }) => sum + all, 0) / fullest.length;
  if (whole < SILENCE) {
    return { bytes: new Uint8Array(looks * LOOK_SIZE), average: { pitches: Array(PITCHES).fill(0), widths: WIDTHS.map(() => 0) } };
  }
  const toLevel = (value) => Math.min(1, Math.max(0, 1 + (10 * Math.log10(value / whole + 1e-12)) / RANGE));
  const toWidth = (group, index) => {
    const [middle, sides] = group.reduce(([a, b], { widths }) => [a + widths[index][0], b + widths[index][1]], [0, 0]);
    return middle + sides < whole * TOO_QUIET ? 0 : Math.min(1, Math.sqrt(sides / (middle || 1e-12)));
  };
  const bytes = Uint8Array.from(power.flatMap(({ pitches }, look) => {
    const nearby = power.slice(Math.max(0, look - STEADY), look + STEADY + 1);
    return [...pitches.map(toLevel), ...WIDTHS.map((_, index) => toWidth(nearby, index))].map((value) => Math.round(value * 255));
  }));
  const round = (value) => Math.round(value * 1000) / 1000;
  return {
    bytes,
    average: {
      pitches: Array.from({ length: PITCHES }, (_, index) => round(toLevel(fullest.reduce((sum, { pitches }) => sum + pitches[index], 0) / fullest.length))),
      widths: WIDTHS.map((_, index) => round(toWidth(fullest, index))),
    },
  };
};

// Everything about the sound of an audio file, along with its loudness.
export const measureFile = async (source) => {
  const [loudness, low, fine] = await Promise.all([measureLoudness(source), ...[LOW_RATE, FINE_RATE].map((rate) => decode(source, rate, 2))]);
  const { bytes, average } = measureSound(low, fine);
  return { bytes, average: { loudness, ...average } };
};

export const saveSound = async (source, file) => {
  const { bytes, average } = await measureFile(source);
  await mkdir(new URL('.', file), { recursive: true });
  await writeFile(file, bytes);
  return average;
};
