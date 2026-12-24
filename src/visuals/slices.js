// Jungle: a record cut into slices, which come apart as far as there is something going on. With little to hear it is whole.
// As more joins in, the slices slip past each other, then break up and fly outwards. Each piece always goes its own way,
// so that the picture shows how busy the track is, and drums nudge the pieces further along it.
import { clamp, gently, mix, passing, scatter, TURN, wipe } from './shapes.js';

const ROWS = 12;
const COLUMNS = 4;
const GROOVES = 15;
const CENTRE = 0.27; // the label in the middle, as a share of the record

const NEARBY = 1.5; // seconds either side that count towards how many drums there are
const MANY = 3; // drums a second in a full jungle break
const EARLY = 0.17; // seconds before a drum is heard that it starts to push
const LASTS = 0.5; // seconds for the push to fade

// How much is going on, from 0 to 1: how full the sound is, and how many drums there are.
const howBusyAt = (song, time) => {
  const full = clamp((song.at(time).energy - 0.5) / 0.48);
  const drums = song.hits(time - NEARBY, time + NEARBY)
    .reduce((sum, hit) => sum + Math.cos(((hit.time - time) / NEARBY) * (Math.PI / 2)) ** 2, 0) / NEARBY;
  return clamp((0.55 * full + 0.45 * clamp(drums / MANY) - 0.06) / 0.94);
};
// Taken over a moment either side, so that a sudden drop throws the pieces out quickly but never in one jump.
const howBusy = (song, time) => [-0.35, 0, 0.35].reduce((sum, offset) => sum + howBusyAt(song, time + offset), 0) / 3;
// Opens more evenly than "gently" does, which would rush the pieces through the middle of their way out.
const open = (share) => clamp(share) ** 2 * (3 - 2 * clamp(share));
const push = (song, kind, time) => clamp(song.hits(time - LASTS, time + EARLY)
  .filter((hit) => hit.kind === kind)
  .reduce((sum, hit) => sum + mix(0.6, 1, hit.strength) * passing(time - hit.time, EARLY, LASTS), 0));

const drawRecord = (context, { colours }, { levels, travel }, radius, [nearest, furthest]) => {
  context.fillStyle = colours.panel;
  context.beginPath();
  context.arc(0, 0, radius, 0, TURN);
  context.fill();
  for (let groove = 0; groove < GROOVES; groove += 1) {
    const share = groove / (GROOVES - 1);
    const place = radius * mix(0.38, 0.97, share);
    const level = levels[Math.min(levels.length - 1, Math.floor(share * levels.length))];
    const thick = radius * (0.004 + 0.034 * level);
    if (place + thick < nearest || place - thick > furthest) continue; // this piece has none of it
    context.strokeStyle = groove % 3 ? colours.deep : colours.hot;
    context.lineWidth = thick;
    // Grooves with a gap in them, so that the record can be seen to turn.
    const start = travel * mix(1.7, 1.1, share) + groove * 0.9;
    context.beginPath();
    context.arc(0, 0, place, start, start + TURN * mix(0.6, 0.86, level));
    context.stroke();
  }
  if (nearest > radius * CENTRE) return;
  context.fillStyle = colours.hot;
  context.beginPath();
  context.arc(0, 0, radius * CENTRE, 0, TURN);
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
  const busy = howBusy(song, time);
  // First the slices slip sideways, then they break up. Drums do little to a record that is nearly whole.
  const slip = gently(busy / 0.75) + 0.3 * busy * push(song, 'snare', time);
  const burst = open((busy - 0.25) / 0.75) + 0.2 * busy * push(song, 'kick', time);

  const radius = Math.min(height * 0.46, width * 0.44) * mix(1, 0.8, clamp(burst));
  if (slip < 0.001) {
    context.save();
    context.translate(width / 2, height / 2);
    drawRecord(context, moment, now, radius, [0, radius]);
    context.restore();
    return;
  }
  const [wide, tall] = [(radius * 2) / COLUMNS, (radius * 2) / ROWS];
  // How far out the outermost pieces go: nearly to the edges.
  const room = {
    x: Math.max(0.1, (width * 0.38) / (radius * 0.8) - 1),
    y: Math.max(0.1, (height * 0.42) / (radius * 0.92) - 1),
  };
  // Pieces that still touch overlap by a hair, so that no seams show before the record starts to open.
  const trim = mix(-1, 1.2, gently(slip * 4));

  for (let row = 0; row < ROWS; row += 1) {
    // Every other row is cut half a piece along, like brickwork, so that the gaps never line up.
    for (let column = 0; column < COLUMNS + (row % 2); column += 1) {
      const home = { x: (column + (row % 2 ? 0 : 0.5)) * wide - radius, y: (row + 0.5) * tall - radius };
      const nearest = Math.hypot(Math.max(0, Math.abs(home.x) - wide / 2), Math.max(0, Math.abs(home.y) - tall / 2));
      if (nearest > radius) continue;
      const furthest = Math.hypot(Math.abs(home.x) + wide / 2, Math.abs(home.y) + tall / 2);
      const own = (which) => scatter(row * (COLUMNS + 1) + column, which) * 2 - 1;
      const far = burst * mix(0.6, 1.15, scatter(row, column + 20));
      const aside = (row % 2 ? 1 : -1) * mix(0.35, 1, scatter(row, 7));

      context.save();
      context.translate(
        width / 2 + home.x + aside * slip * radius * 0.26 + far * (home.x * room.x + own(1) * radius * 0.3),
        height / 2 + home.y + far * (home.y * room.y + own(2) * radius * 0.14),
      );
      context.rotate(own(3) * far * 0.45);
      context.beginPath();
      context.rect(trim - wide / 2, trim - tall / 2, wide - trim * 2, tall - trim * 2);
      context.clip();
      context.translate(-home.x, -home.y);
      drawRecord(context, moment, now, radius, [nearest, furthest]);
      context.restore();
    }
  }
};
