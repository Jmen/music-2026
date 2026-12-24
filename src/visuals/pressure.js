// Dancefloor: a field of dots under pressure. A breakdown empties it, the build squeezes it tight, and the drop throws it
// open with a shockwave. At peak time kicks ripple out from the middle, snares roll in from the edges, and bass rolls through.
import { readArrangement } from '../arrangement.js';
import { clamp, gently, mix, passing, TURN, wipe } from './shapes.js';

const DOTS = 330;
const EARLY = 0.08;
const LASTS = { kick: 1.15, snare: 1 };
const SHOCK = 1.2; // seconds for the shockwave of a drop to pass

const near = (distance, wide) => Math.exp(-((distance / wide) ** 2));

export const createPressure = () => (context, moment) => {
  const { width, height, song, time, colours } = moment;
  wipe(context, moment);
  const { swells, travel } = song.at(time);
  const { full, tension, sinceDrop } = readArrangement(song).at(time);
  const bass = ((swells[0] + swells[1]) / 2) * full;

  const unit = Math.sqrt((width * height) / 80000); // everything is sized for a 400 by 200 stage, then scaled to fit
  const spacing = Math.sqrt((width * height) / DOTS);
  const reach = Math.hypot(width, height) / 2;
  const [columns, rows] = [Math.ceil(width / 2 / spacing), Math.ceil(height / 2 / spacing)];
  const squeeze = 1 - 0.36 * tension;
  const loud = mix(0.45, 1, full); // drums in a breakdown only stir the field
  const hits = song.hits(time - LASTS.kick, time + EARLY).map(({ kind, strength, time: hitTime }) => {
    const age = time - hitTime;
    const run = Math.max(0, age) * unit;
    return {
      kind,
      felt: passing(age, EARLY, LASTS[kind]) * mix(0.75, 1, strength) * loud,
      ring: kind === 'kick' ? run * 250 : reach * 0.94 - run * 200,
    };
  });
  const shocked = song.isCalm || sinceDrop > SHOCK ? 0 : gently(sinceDrop / 0.07) * (1 - gently(sinceDrop / SHOCK));

  const dot = (x, y, radius, colour, opacity) => {
    context.globalAlpha = clamp(opacity);
    context.fillStyle = colour;
    context.beginPath();
    context.arc(x, y, radius, 0, TURN);
    context.fill();
  };

  for (let row = -rows; row <= rows; row += 1) {
    for (let column = -columns; column <= columns; column += 1) {
      const [x, y] = [column * spacing, row * spacing];
      const distance = Math.hypot(x, y) || 0.01;
      let [push, kick, snare] = [0, 0, 0];
      hits.forEach(({ kind, felt, ring }) => {
        const wave = felt * near(distance - ring, mix(26, 38, bass) * unit);
        if (kind === 'kick') [kick, push] = [kick + wave, push + wave * mix(8, 18, bass) * unit];
        else [snare, push] = [snare + wave, push - wave * mix(4, 9, bass) * unit];
      });
      const shock = shocked * near(distance - sinceDrop * 310 * unit, 48 * unit);
      push += shock * 28 * unit + bass * 8 * unit * Math.sin((distance / unit) * 0.05 - travel * 2.4);
      kick += shock;

      const breath = 0.5 + 0.5 * Math.sin((distance / unit) * 0.05 - time * 1.3);
      const size = (mix(0.8 + 0.5 * breath, 1.3, full) + 1.9 * bass * (0.5 + 0.5 * breath) + 1.1 * tension) * unit;
      const [placeX, placeY] = [x, y].map((home) => home * squeeze + (home / distance) * push);
      const [left, top] = [width / 2 + placeX, height / 2 + placeY];
      dot(left, top, size, colours.deep, mix(0.35 + 0.25 * breath, 0.8, Math.max(full, tension)));
      if (bass > 0.05) dot(left, top, size, colours.hot, bass * 0.75 * breath); // the field itself glows at peak time
      if (kick > 0.03) dot(left, top, size + mix(1.8, 2.8, bass) * unit * clamp(kick), colours.hot, kick);
      if (snare > 0.03) dot(left, top, size + mix(1.3, 2.1, bass) * unit * clamp(snare), colours.ink, snare);
    }
  }
  context.globalAlpha = 1;
};
