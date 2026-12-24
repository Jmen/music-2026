// Measures how a track moves, so that the visuals can follow it: 30 times a second, how loud each band of the sound is
// and whether a drum is hit. Saved as one byte each, where 0 is nothing and 255 is the loudest moment or hardest hit.
import { mkdir, writeFile } from 'node:fs/promises';
import { BAND_EDGES, BANDS, DRUMS, FRAME_SIZE, FRAMES_PER_SECOND } from '../src/movement.js';
import { findDrums } from './drums.mjs';
import { createFourier } from './fourier.mjs';

export const SAMPLE_RATE = 22050;
const WINDOW = 2048;
const QUIETEST = 70; // decibels below the loudest moment
const SILENCE = 1e-3;

const fade = Float64Array.from({ length: WINDOW }, (_, index) => 0.5 - 0.5 * Math.cos((2 * Math.PI * index) / WINDOW));
const toPitches = createFourier(WINDOW);

export const measureMovement = (samples) => {
  const frames = Math.ceil((samples.length / SAMPLE_RATE) * FRAMES_PER_SECOND);
  const edges = BAND_EDGES.map((pitch) => Math.round((pitch * WINDOW) / SAMPLE_RATE));
  const power = new Float64Array(frames * BANDS);
  const real = new Float64Array(WINDOW);
  const imaginary = new Float64Array(WINDOW);

  for (let frame = 0; frame < frames; frame += 1) {
    const start = Math.round((frame / FRAMES_PER_SECOND) * SAMPLE_RATE) - WINDOW / 2;
    for (let index = 0; index < WINDOW; index += 1) real[index] = ((samples[start + index] ?? 0) / 32768) * fade[index];
    imaginary.fill(0);
    toPitches(real, imaginary);
    for (let band = 0; band < BANDS; band += 1) {
      for (let pitch = edges[band]; pitch < edges[band + 1]; pitch += 1) {
        power[frame * BANDS + band] += real[pitch] ** 2 + imaginary[pitch] ** 2;
      }
    }
  }

  const bytes = new Uint8Array(frames * FRAME_SIZE);
  const loudest = power.reduce((most, value) => Math.max(most, value), 0);
  if (loudest < SILENCE) return bytes;
  power.forEach((value, index) => {
    const decibels = 10 * Math.log10(value / loudest + 1e-12);
    bytes[Math.floor(index / BANDS) * FRAME_SIZE + (index % BANDS)] = Math.round(255 * Math.max(0, 1 + decibels / QUIETEST));
  });
  const drums = findDrums(samples, SAMPLE_RATE);
  DRUMS.forEach((kind, index) => drums[kind].forEach(({ time, strength }) => {
    const frame = Math.min(frames - 1, Math.round(time * FRAMES_PER_SECOND));
    bytes[frame * FRAME_SIZE + BANDS + index] = Math.max(1, Math.round(strength * 255));
  }));
  return bytes;
};

export const saveMovement = async (samples, file) => {
  await mkdir(new URL('.', file), { recursive: true });
  await writeFile(file, measureMovement(samples));
};
