import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FINE_RATE, LOW_RATE, measureSound } from '../scripts/sound.mjs';
import { findUsual, HIGHEST, inHertz, inLufs, LOOK_SIZE, LOWEST, PITCHES, pitchAt, placeOf, RANGE, readSound, WIDTHS } from '../src/sound.js';

// Records two channels of made-up sound the way a track is decoded: once slowly for the bass, and once finely.
const record = (seconds, left, right = left) => [LOW_RATE, FINE_RATE].map((rate) => Int16Array.from({ length: seconds * rate * 2 }, (_, index) => (
  12000 * (index % 2 ? right : left)(Math.floor(index / 2) / rate))));
const tone = (pitch, loud = 1) => (time) => loud * Math.sin(2 * Math.PI * pitch * time);
const measure = (...sound) => measureSound(...record(3, ...sound));
const loudestPitch = ({ pitches }) => pitchAt((pitches.indexOf(Math.max(...pitches)) + 0.5) / PITCHES);
const [BASS, , MIDS, HIGHS] = [0, 1, 2, 3];

test('a single tone shows up at its own pitch, from sub bass to hi-hats', () => {
  [30, 45, 100, 440, 700, 3000, 12000, 18000].forEach((pitch) => {
    const { bytes, average } = measure(tone(pitch));
    [readSound(bytes).at(1.5), average].forEach((heard) => {
      const semitones = 12 * Math.abs(Math.log2(loudestPitch(heard) / pitch));
      assert.ok(semitones < 1.5, `${pitch} Hz was drawn at ${Math.round(loudestPitch(heard))} Hz`);
    });
  });
});

test('two equally loud tones count equally, whichever way they are measured', () => {
  const { average } = measure((time) => 0.4 * (tone(80)(time) + tone(5000)(time)));
  // A tone spreads over a few narrow bands, so add those up.
  const around = (pitch) => 10 * Math.log10(average.pitches
    .filter((_, index) => Math.abs(placeOf(pitch) * PITCHES - index - 0.5) < 4)
    .reduce((sum, level) => sum + 10 ** ((level * RANGE - RANGE) / 10), 0));
  assert.ok(Math.abs(around(80) - around(5000)) < 0.5, `${around(80)} and ${around(5000)} dB`);
});

test('the same sound in both sides has no width, and a different sound in each is wide', () => {
  const { average: middle } = measure(tone(1000));
  assert.ok(middle.widths[MIDS] < 0.02);
  const { average: apart } = measure(tone(900), tone(1100));
  assert.ok(apart.widths[MIDS] > 0.95);
});

test('width is measured separately for bass and highs', () => {
  const bass = tone(60);
  const { average } = measure((time) => 0.5 * (bass(time) + tone(8000)(time)), (time) => 0.5 * (bass(time) + tone(9000)(time)));
  assert.ok(average.widths[BASS] < 0.05 && average.widths[HIGHS] > 0.95, `${average.widths}`);
});

// Not every track is pushed for loudness, and the quiet ones should compare fairly with the rest.
test('turning a track up or down does not change its tone or width', () => {
  const mix = (...pitches) => (time) => pitches.reduce((sum, pitch) => sum + tone(pitch, 0.4)(time), 0);
  const [left, right] = [mix(60, 250, 900, 7000), mix(60, 250, 1500, 9000)];
  const sound = (loud) => measure((time) => loud * left(time), (time) => loud * right(time)).average;
  const [quiet, loud] = [sound(0.15), sound(0.6)];
  quiet.pitches.forEach((value, index) => assert.ok(Math.abs(value - loud.pitches[index]) < 0.03));
  quiet.widths.forEach((value, index) => assert.ok(Math.abs(value - loud.widths[index]) < 0.03));
});

test('silence is empty, and any moment can be asked for', () => {
  const { bytes, average } = measure(() => 0);
  assert.ok(bytes.length >= 59 * LOOK_SIZE && bytes.every((value) => value === 0) && average.pitches.every((value) => value === 0));
  const sound = readSound(measure(tone(440)).bytes);
  [-5, 0, 3, 99].forEach((time) => [sound.at(time), sound.calmly(time)].forEach(({ pitches, widths }) => {
    assert.equal(pitches.length + widths.length, LOOK_SIZE);
    assert.ok([...pitches, ...widths].every((value) => value >= 0 && value <= 1));
  }));
});

test('each ten times higher takes the same room on the graph, with a shorter part at the end up to 20k', () => {
  const [first, second, third, last] = [[10, 100], [100, 1000], [1000, 10000], [10000, 20000]].map(([from, to]) => placeOf(to) - placeOf(from));
  assert.ok(Math.abs(first - second) < 1e-9 && Math.abs(second - third) < 1e-9);
  assert.ok(last > 0 && last < third / 2);
  assert.deepEqual([placeOf(10), Math.round(placeOf(20000) * 1e9) / 1e9], [0, 1]);
});

test('places on the graph and pitches match each other', () => {
  assert.equal(placeOf(LOWEST), 0);
  assert.ok(Math.abs(placeOf(HIGHEST) - 1) < 1e-9);
  assert.ok(Math.abs(pitchAt(placeOf(440)) - 440) < 1e-6);
});

test('what is usual ignores the odd one out', () => {
  const track = (value) => ({ loudness: -10 * value, pitches: [value], widths: [value] });
  const { pitches: [usual], loudness } = findUsual([0.4, 0.5, 0.5, 0.5, 0.6, 1].map(track));
  assert.equal(loudness.middle, -5);
  assert.equal(usual.middle, 0.5);
  assert.ok(usual.low >= 0.4 && usual.high <= 0.6);
});

test('loudness is written to one decimal place, with a minus sign', () => {
  assert.deepEqual([-6.8, -14, -20.06].map(inLufs), ['−6.8', '−14.0', '−20.1']);
});

test('each band of the stereo width says which frequencies it covers, as people write them', () => {
  assert.deepEqual(WIDTHS.map(inHertz), ['30–120 Hz', '120–500 Hz', '0.5–4 kHz', '4–16 kHz']);
});
