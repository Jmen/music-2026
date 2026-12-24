// Listens for the notes in a track, so that a visual can follow its tune: 10 times a second, how strongly each of three
// octaves of notes sounds. Saved as one byte per note, where 0 is not heard and 255 is the strongest in the track.
import { mkdir, writeFile } from 'node:fs/promises';
import { LOWEST_NOTE, NOTES, NOTES_PER_SECOND } from '../src/notes.js';
import { createFourier } from './fourier.mjs';

const WINDOW = 8192; // a third of a second: long enough to tell neighbouring notes apart
const SILENCE = 0.5;
const OVERTONES = [1, 0.5, 0.33, 0.25]; // how much the first, second, third and fourth multiples of a pitch count
const ECHOES = [[12, 0.55], [19, 0.36], [24, 0.28], [28, 0.2]]; // semitones above a note that its own overtones land on, and how loudly
const FAINTEST = 0.16;
const LIFT = 0.9; // how much more each octave up counts, because high notes are mixed more quietly than low ones
const AROUND = 3; // seconds either side that a note is compared with, so that a quiet part shows its tune too

const pitchOf = (note) => 440 * 2 ** ((note - 69) / 12);
const fade = Float64Array.from({ length: WINDOW }, (_, index) => 0.5 - 0.5 * Math.cos((2 * Math.PI * index) / WINDOW));
const toPitches = createFourier(WINDOW);

// Keeps what stands out from the pitches around it. Notes are sharp peaks; drums and hiss are spread out.
const findPeaks = (loud) => {
  const around = 36;
  let sum = 0;
  for (let index = 0; index < around; index += 1) sum += loud[index];
  return loud.map((value, index) => {
    sum += (loud[index + around] ?? 0) - (loud[index - around - 1] ?? 0);
    return Math.max(0, value - (2.4 * sum) / (2 * around + 1));
  });
};

const middleOf = (a, b, c) => Math.max(Math.min(a, b), Math.min(Math.max(a, b), c));

export const measureNotes = (samples, rate) => {
  const frames = Math.ceil((samples.length / rate) * NOTES_PER_SECOND);
  const highest = Math.ceil((pitchOf(LOWEST_NOTE + NOTES) * OVERTONES.length * WINDOW) / rate) + 40;
  // Where each overtone of each note is found, half a semitone either way.
  const places = Array.from({ length: NOTES }, (_, note) => OVERTONES.map((__, index) => {
    const pitch = (pitchOf(LOWEST_NOTE + note) * (index + 1) * WINDOW) / rate;
    return [Math.floor(pitch * 0.975), Math.ceil(pitch * 1.025)];
  }));

  const real = new Float64Array(WINDOW);
  const imaginary = new Float64Array(WINDOW);
  const strengths = Array.from({ length: frames }, (_, frame) => {
    const start = Math.round((frame / NOTES_PER_SECOND) * rate) - WINDOW / 2;
    for (let index = 0; index < WINDOW; index += 1) real[index] = ((samples[start + index] ?? 0) / 32768) * fade[index];
    imaginary.fill(0);
    toPitches(real, imaginary);
    const peaks = findPeaks(Float64Array.from({ length: highest }, (__, index) => Math.hypot(real[index], imaginary[index])));

    const heard = places.map((overtones, note) => {
      const found = overtones.map(([from, to]) => {
        let most = 0;
        for (let index = from; index <= to; index += 1) most = Math.max(most, peaks[index]);
        return most;
      });
      const total = found.reduce((sum, value, index) => sum + value * OVERTONES[index], 0) * 2 ** ((LIFT * note) / 12);
      // A note has to be there itself, not only its overtones.
      return total * Math.min(1, found[0] / (0.4 * Math.max(...found) || 1));
    });
    const own = heard.map((value, note) => Math.max(0, value - ECHOES.reduce((sum, [above, loud]) => (
      sum + loud * 2 ** ((LIFT * above) / 12) * (heard[note - above] ?? 0)), 0)));
    return own.map((value, note) => (value >= (own[note - 1] ?? 0) && value > (own[note + 1] ?? 0) ? value : 0));
  });

  // Notes last. Anything heard for only a tenth of a second was something else.
  const steady = strengths.map((now, frame) => now.map((value, note) => (
    middleOf(strengths[frame - 1]?.[note] ?? 0, value, strengths[frame + 1]?.[note] ?? 0))));
  const strongest = Float64Array.from(steady, (notes) => Math.max(...notes));
  const loudest = strongest.toSorted()[Math.floor((frames - 1) * 0.95)] ?? 0;
  if (loudest < SILENCE) return new Uint8Array(frames * NOTES);
  const reach = AROUND * NOTES_PER_SECOND;
  return Uint8Array.from(steady.flatMap((notes, frame) => {
    const nearby = Math.max(...strongest.subarray(Math.max(0, frame - reach), frame + reach + 1));
    const compared = Math.max(0.12 * loudest, 0.3 * loudest + 0.6 * Math.min(nearby, loudest));
    return notes.map((value) => {
      const level = Math.min(1, value / compared) ** 0.75;
      return level < FAINTEST ? 0 : Math.round(level * 255);
    });
  }));
};

export const saveNotes = async (samples, rate, file) => {
  await mkdir(new URL('.', file), { recursive: true });
  await writeFile(file, measureNotes(samples, rate));
};
