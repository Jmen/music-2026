// Melodic: the tune as a range of peaks. The front line is what is sounding now, from the bass on the left up to the high
// notes on the right, and each line travels away into the distance, so the last few bars can be seen as a landscape.
// A kick leaves a yellow line behind and a snare a white one.
import { clamp, gently, mix, wipe } from './shapes.js';

const LINES = 28;
const APART = 0.13; // seconds between one line and the next
const CALM_APART = 0.4;
const POINTS = 96;
const BASS = 0.15; // how much of the left side is for the bass

const near = (distance, wide) => Math.exp(-((distance / wide) ** 2));

export const createRidges = () => (context, moment) => {
  const { width, height, song, time, colours } = moment;
  wipe(context, moment);
  const apart = song.isCalm ? CALM_APART : APART;
  const unit = Math.min(width, height) / 200;
  const tall = Math.min(height, width * 0.8);
  const base = height / 2 + tall * 0.4;
  const newest = Math.floor(time / apart);

  // Furthest first, so that nearer peaks stand in front of the ones behind.
  for (let line = LINES; line >= 0; line -= 1) {
    const when = (newest - line) * apart;
    const age = (time - when) / apart;
    const depth = clamp(age / LINES);
    const { swells, levels, energy } = song.at(when);
    const notes = song.notes?.at(when) ?? levels; // without its notes, a track is drawn from how loud each band is
    const sounding = notes.flatMap((level, index) => (level > 0.02 ? [{
      level: level * mix(0.45, 1, energy),
      place: mix(BASS + 0.05, 0.96, index / (notes.length - 1)),
      wide: song.notes ? 0.02 : 0.05,
    }] : []));
    const bass = ((swells[0] + swells[1]) / 2) * 0.95;

    const down = mix(base, base - tall * 0.7, 1 - (1 - depth) ** 1.7);
    const half = width * mix(0.48, 0.24, depth);
    const rise = tall * mix(0.32, 0.13, depth) * gently(age / 3.2);
    const line2d = Array.from({ length: POINTS + 1 }, (_, point) => {
      const x = point / POINTS;
      const peak = sounding.reduce((sum, note) => sum + note.level * near(x - note.place, note.wide), bass * near(x - BASS / 2 - 0.02, 0.055));
      const ends = clamp(Math.min(x, 1 - x) * 25);
      return [width / 2 + (x * 2 - 1) * half, down - Math.min(1.25, peak) * ends * rise];
    });
    const trace = () => {
      context.beginPath();
      line2d.forEach(([x, y], point) => (point ? context.lineTo(x, y) : context.moveTo(x, y)));
    };

    trace();
    context.lineTo(width / 2 + half, down + tall * 0.08);
    context.lineTo(width / 2 - half, down + tall * 0.08);
    context.closePath();
    context.globalAlpha = 1;
    context.fillStyle = colours.page;
    context.fill();

    const fade = gently(age / 2) * (1 - gently((depth - 0.7) / 0.3));
    const draw = (colour, opacity, thick) => {
      context.globalAlpha = clamp(opacity * fade);
      context.strokeStyle = colour;
      context.lineWidth = unit * thick * mix(1, 0.5, depth);
      context.stroke();
    };
    context.lineJoin = 'round';
    trace();
    draw(colours.deep, 0.62, 1.1);
    song.hits(when - apart / 2, when + apart / 2).forEach(({ kind, strength, time: hitTime }) => {
      const shown = gently((time - hitTime + 0.06) / 0.08) * mix(0.6, 1, strength);
      if (kind === 'kick') draw(colours.hot, shown, 2.5);
      else draw(colours.ink, shown, 1.8);
    });
  }
  context.globalAlpha = 1;
};
