// Everything else: the year's 52 pads as a Launchpad. Low notes light the left and high notes the right,
// drum hits ripple out from a pad, and the track's own week is outlined.
import { BANDS } from '../movement.js';
import { along, clamp, mix, scatter, wipe } from './shapes.js';

const LONG = 13;
const SHORT = 4;
const RIPPLE = 0.9; // seconds
const FADE = 0.9; // seconds for a pad to go out. Any quicker and fast drums would make it flash.

export const createPads = () => (context, moment) => {
  const { width, height, song, time, week, colours } = moment;
  wipe(context, moment);
  const { hitCount } = song.at(time);
  // Next to the recent average, so that a loud, steady track still leaves dark pads for the drums to light.
  const moving = Array(BANDS).fill(0);
  for (let ago = 0; ago < FADE; ago += 1 / 30) {
    const { levels, swells } = song.at(time - ago);
    const left = 1 - (ago / FADE) ** 2;
    levels.forEach((level, band) => { moving[band] = Math.max(moving[band], (level * 1.5 - swells[band] * 0.95 - 0.12) * left); });
  }
  const wide = width >= height;
  const [across, down] = wide ? [LONG, SHORT] : [SHORT, LONG];

  const margin = Math.min(width, height) * 0.06;
  const cellWidth = Math.min((width - margin * 2) / across, ((height - margin * 2) / down) * 1.6);
  const cellHeight = Math.min((height - margin * 2) / down, cellWidth * 1.6);
  const left = (width - cellWidth * across) / 2;
  const top = (height - cellHeight * down) / 2;
  const gap = Math.min(cellWidth, cellHeight) * 0.1;

  const recent = song.hits(time - RIPPLE, time + 1e-6);
  const ripples = recent.map(({ time: start, strength, kind }, index) => {
    const number = hitCount - recent.length + index;
    return {
      column: scatter(number, 1) * (LONG - 1), row: scatter(number, 2) * (SHORT - 1),
      reach: (time - start) * 10, brightness: strength * clamp(1 - (time - start) / RIPPLE) ** 1.5 * (kind === 'kick' ? 0.55 : 0.22),
    };
  });

  for (let pad = 0; pad < LONG * SHORT; pad += 1) {
    const column = pad % LONG;
    const row = Math.floor(pad / LONG);
    const level = along(moving, (column / (LONG - 1)) * (moving.length - 1));
    const meter = clamp(clamp(level) * SHORT - (SHORT - 1 - row));
    const rippled = ripples.reduce((most, ripple) => {
      const distance = Math.hypot(column - ripple.column, row - ripple.row) - ripple.reach;
      return Math.max(most, ripple.brightness * Math.exp(-distance * distance * 1.2));
    }, 0);
    const lit = Math.max(meter * 0.85, rippled);

    const x = left + (wide ? column : row) * cellWidth + gap / 2;
    const y = top + (wide ? row : column) * cellHeight + gap / 2;
    const box = [x, y, cellWidth - gap, cellHeight - gap, gap * 0.9];
    context.beginPath();
    context.roundRect(...box);
    context.globalAlpha = 1;
    context.fillStyle = colours.pad;
    context.fill();
    context.globalAlpha = lit;
    context.fillStyle = lit > 0.75 ? colours.bright : colours.hot;
    context.fill();
    if (pad === week - 1) {
      context.globalAlpha = 1;
      context.strokeStyle = colours.ink;
      context.lineWidth = mix(gap * 0.3, gap * 0.5, lit);
      context.stroke();
    }
  }
  context.globalAlpha = 1;
};
