import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { measureLoudness } from '../scripts/audio.mjs';

const RATE = 48000;
// ffmpeg is only needed for adding tracks, so these are skipped on a machine without it.
const skip = spawnSync('ffmpeg', ['-version']).error ? 'ffmpeg is not installed' : false;

// Saves ten seconds of the same tone in both channels as a WAV file, at a level given in decibels below full.
const measureTone = async (decibels, pitch = 997) => {
  const folder = await mkdtemp(join(tmpdir(), 'loudness-'));
  const samples = Int16Array.from({ length: 10 * RATE * 2 }, (_, index) => (
    32767 * 10 ** (decibels / 20) * Math.sin((2 * Math.PI * pitch * Math.floor(index / 2)) / RATE)));
  const head = Buffer.alloc(44);
  head.write('RIFF', 0); head.writeUInt32LE(36 + samples.byteLength, 4); head.write('WAVEfmt ', 8);
  head.writeUInt32LE(16, 16); head.writeUInt16LE(1, 20); head.writeUInt16LE(2, 22); head.writeUInt32LE(RATE, 24);
  head.writeUInt32LE(RATE * 4, 28); head.writeUInt16LE(4, 32); head.writeUInt16LE(16, 34);
  head.write('data', 36); head.writeUInt32LE(samples.byteLength, 40);
  const file = join(folder, 'tone.wav');
  await writeFile(file, Buffer.concat([head, Buffer.from(samples.buffer)]));
  try {
    return await measureLoudness(pathToFileURL(file));
  } finally {
    await rm(folder, { recursive: true });
  }
};

test('the reference tone of the standard measures what the standard says', { skip }, async () => {
  assert.ok(Math.abs(await measureTone(-23) - -23) <= 0.1);
  assert.ok(Math.abs(await measureTone(-8) - -8) <= 0.1);
});

test('deep bass counts for less than the same level higher up, as it does to the ear', { skip }, async () => {
  assert.ok(await measureTone(-20, 40) < await measureTone(-20, 2500) - 3);
});

test('silence has no loudness', { skip }, async () => {
  assert.equal(await measureTone(-200), null);
});
