// Jungle: a record chopped up like a break. Every drum hit cuts it into a new order, and quiet parts put it back together.
import { clamp, ease, mix, scatter, TURN, wipe } from './shapes.js';

const PIECES = 12;
const GROOVES = 15;
const MOVE = 0.1; // seconds to slide into a new order

// The order the pieces are in after a number of hits.
const shuffle = (hit) => {
  const order = Array.from({ length: PIECES }, (_, index) => index);
  for (let index = PIECES - 1; index > 0; index -= 1) {
    const other = Math.floor(scatter(hit, index) * (index + 1));
    [order[index], order[other]] = [order[other], order[index]];
  }
  return order;
};

const drawRecord = (context, { width, height, colours }, { levels, travel, kick }) => {
  const radius = Math.min(height * 0.46, width * 0.44);
  context.fillStyle = colours.panel;
  context.beginPath();
  context.arc(0, 0, radius, 0, TURN);
  context.fill();
  for (let groove = 0; groove < GROOVES; groove += 1) {
    const share = groove / (GROOVES - 1);
    const level = levels[Math.min(levels.length - 1, Math.floor(share * levels.length))];
    context.strokeStyle = groove % 3 ? colours.deep : colours.hot;
    context.lineWidth = radius * (0.004 + 0.034 * level);
    // Grooves with a gap in them, so that the record can be seen to turn.
    const start = travel * mix(1.7, 1.1, share) + groove * 0.9;
    context.beginPath();
    context.arc(0, 0, radius * mix(0.38, 0.97, share), start, start + TURN * mix(0.6, 0.86, level));
    context.stroke();
  }
  context.fillStyle = colours.hot;
  context.beginPath();
  context.arc(0, 0, radius * (0.27 + 0.03 * kick), 0, TURN);
  context.fill();
  context.fillStyle = colours.page;
  context.beginPath();
  context.arc(0, 0, radius * 0.045, 0, TURN);
  context.fill();
};

export const createSlices = () => (context, moment) => {
  const { width, height, song, time } = moment;
  wipe(context, moment);
  const now = song.at(time);
  const chopped = clamp((now.energy - 0.45) / 0.2);
  const moved = ease(now.sinceHit / MOVE);
  const [before, after] = [shuffle(now.hitCount - 1), shuffle(now.hitCount)];
  // Sixteen hits cut one way, then sixteen the other.
  const upright = Math.floor(now.hitCount / 16) % 2 === 0;
  const thick = (upright ? width : height) / PIECES;
  const long = upright ? height : width;

  for (let piece = 0; piece < PIECES; piece += 1) {
    const slot = mix(piece, mix(before.indexOf(piece), after.indexOf(piece), moved), chopped);
    const slide = (hit) => (scatter(hit, piece + 50) - 0.5) * long * (upright ? 0.24 : 0.42);
    const offset = mix(slide(now.hitCount - 1), slide(now.hitCount), moved) * chopped;
    const gap = 1 + 2 * chopped;
    context.save();
    context.beginPath();
    if (upright) context.rect(slot * thick, 0, thick - gap, height);
    else context.rect(0, slot * thick, width, thick - gap);
    context.clip();
    const shift = (slot - piece) * thick;
    context.translate(width / 2 + (upright ? shift : offset), height / 2 + (upright ? offset : shift));
    drawRecord(context, moment, now);
    context.restore();
  }
};
