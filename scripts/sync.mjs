// Pulls the year's tracks from WeeklyBeats into data/ and audio/.
// Safe to re-run: it keeps your edits, and skips audio that has not changed.
import { readFile, rename, stat, writeFile } from 'node:fs/promises';
import { decode, measureLoudness } from './audio.mjs';
import { mergeSynced, toFile } from './catalogue.mjs';
import { SAMPLE_RATE, saveMovement } from './movement.mjs';
import { saveNotes } from './notes.mjs';
import { FINE_RATE, LOW_RATE, saveSound } from './sound.mjs';
import { parseProfile, parseTrackPage } from './weeklybeats.mjs';

const ARTIST = 'j_men';
const YEAR = 2026;
const WAVEFORM_BARS = 160;
const AT_ONCE = 5;

const root = new URL('../', import.meta.url);

const get = async (url, options) => {
  const response = await fetch(url, options);
  if (!response.ok) throw new Error(`${url} answered ${response.status}`);
  return response;
};

const readJson = async (path, ifMissing) => {
  const text = await readFile(new URL(path, root), 'utf8').catch((error) => {
    if (error.code === 'ENOENT') return null;
    throw error;
  });
  return text === null ? ifMissing : JSON.parse(text);
};

const downloadIfChanged = async (url, file) => {
  const remote = await get(url, { method: 'HEAD' });
  const localSize = await stat(file).then(({ size }) => size, () => null);
  if (localSize === Number(remote.headers.get('content-length'))) return false;

  const partial = new URL(`${file.href}.part`);
  await writeFile(partial, Buffer.from(await (await get(url)).arrayBuffer()));
  await rename(partial, file);
  return true;
};

// Decodes to low quality audio once, giving both the length and the waveform bars.
const measure = async (file) => {
  const rate = 8000;
  const samples = await decode(file, rate);
  const perBar = Math.ceil(samples.length / WAVEFORM_BARS);
  const loudness = Array.from({ length: WAVEFORM_BARS }, (_, bar) => {
    const slice = samples.subarray(bar * perBar, (bar + 1) * perBar);
    return Math.sqrt(slice.reduce((sum, sample) => sum + sample * sample, 0) / (slice.length || 1));
  });
  const loudest = Math.max(...loudness) || 1;
  return {
    seconds: Math.round(samples.length / rate),
    waveform: loudness.map((value) => Math.round((value / loudest) * 100)),
  };
};

const syncTrack = async (slug) => {
  const page = await (await get(`https://weeklybeats.com/${ARTIST}/music/${slug}`)).text();
  const { audioUrl, labels, description, ...track } = parseTrackPage(page, slug);
  const audio = `audio/${String(track.week).padStart(2, '0')}-${slug}.mp3`;
  const file = new URL(audio, root);
  if (await downloadIfChanged(audioUrl, file)) console.log(`  downloaded week ${track.week}: ${track.title}`);
  const { seconds, waveform } = await measure(file);
  const samples = await decode(file, SAMPLE_RATE);
  await saveMovement(samples, new URL(`data/movement/${slug}.bin`, root));
  await saveNotes(samples, SAMPLE_RATE, new URL(`data/notes/${slug}.bin`, root));
  const [loudness, low, fine] = await Promise.all([measureLoudness(file), ...[LOW_RATE, FINE_RATE].map((rate) => decode(file, rate, 2))]);
  const sound = { loudness, ...await saveSound(low, fine, new URL(`data/sound/${slug}.bin`, root)) };
  return { track: { ...track, seconds, audio, labels, description }, waveform, sound };
};

const syncAll = async (slugs) => {
  const waiting = [...slugs];
  const synced = [];
  const worker = async () => {
    while (waiting.length) synced.push(await syncTrack(waiting.shift()));
  };
  await Promise.all(Array.from({ length: AT_ONCE }, worker));
  return synced;
};

const profile = await (await get(`https://weeklybeats.com/${ARTIST}?y=${YEAR}&d=1&o=date`)).text();
const slugs = parseProfile(profile, ARTIST);
if (!slugs.length) throw new Error('No tracks found on the profile. Has the WeeklyBeats page layout changed?');
console.log(`Found ${slugs.length} tracks on WeeklyBeats`);

const synced = await syncAll(slugs);
const existing = await readJson('data/tracks.json', []);
const tracks = mergeSynced(existing, synced.map(({ track }) => track));
const waveforms = {
  ...await readJson('data/waveforms.json', {}),
  ...Object.fromEntries(synced.map(({ track, waveform }) => [track.slug, waveform])),
};

const sounds = {
  ...await readJson('data/sounds.json', {}),
  ...Object.fromEntries(synced.map(({ track, sound }) => [track.slug, sound])),
};

await writeFile(new URL('data/waveforms.json', root), `${JSON.stringify(waveforms)}\n`);
await writeFile(new URL('data/sounds.json', root), `${JSON.stringify(sounds)}\n`);
await writeFile(new URL('data/tracks.json', root), toFile(tracks));
console.log(`Saved ${tracks.length} tracks, ${tracks.length - existing.length} of them new`);
